package tessera.tile.backend.editor;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Rules for the dialog of a message event, stored as {@code dialog} in its properties. The preview checks the same rules
 * in {@code model/dialog.ts} before it plays a dialog.
 */
final class DialogValidation {

    static final String PROPERTY = "dialog";
    private static final int MAX_NODES = 100;
    private static final int MAX_CHOICES = 20;
    private static final int MAX_ID = 120;
    private static final int MAX_TEXT = 5000;
    private static final int MAX_LABEL = 200;
    /** The player cannot carry more rupees. */
    private static final int MAX_RUPEES = 9999;

    private DialogValidation() {
    }

    /**
     * What a dialog refers to outside of it: items of the project, events that are checkpoints, and the story phases from
     * which an answer advances.
     */
    record References(Map<String, String> items, Map<Long, String> checkpoints, Map<String, String> storySources) {
    }

    /** One way to leave a node. It is an exit only if every target leads to an end. Null ends the dialog. */
    private record Way(List<String> targets) {
    }

    /** Returns the references, each with the place that uses it first. */
    static References validate(Map<String, Object> properties) {
        References references = new References(new HashMap<>(), new HashMap<>(), new HashMap<>());
        Object value = properties.get(PROPERTY);
        if (value == null) return references;
        Map<?, ?> dialog = object(value, "The dialog");
        List<?> nodes = list(dialog.get("nodes"), "The dialog", "steps", MAX_NODES);
        if (nodes.isEmpty()) throw new IllegalArgumentException("The dialog needs at least one step.");

        Map<String, String> places = new HashMap<>();
        for (int index = 0; index < nodes.size(); index++) {
            String place = "Dialog step %d".formatted(index + 1);
            String id = text(object(nodes.get(index), place).get("id"), place, "ID", MAX_ID);
            String other = places.putIfAbsent(id, place);
            if (other != null) throw new IllegalArgumentException("%s has the same ID as %s.".formatted(place, other.toLowerCase()));
        }
        String entryId = target(dialog.get("entryId"), "The start of the dialog", places.keySet());
        if (entryId == null) throw new IllegalArgumentException("The dialog needs a first step.");

        Map<String, List<Way>> ways = new HashMap<>();
        for (Object entry : nodes) {
            Map<?, ?> node = (Map<?, ?>) entry;
            String id = (String) node.get("id");
            ways.put(id, waysOut(node, places.get(id), places.keySet(), references));
        }
        requireExits(ways, places);
        return references;
    }

    /**
     * A step and its answers either check something or give a reward, and a reward is only given where the dialog ends.
     * Only for a valid dialog. Older dialogs can break these rules, and are still played.
     */
    static void requireSeparateRewards(Map<String, Object> properties) {
        if (!(properties.get(PROPERTY) instanceof Map<?, ?> dialog)) return;
        List<?> nodes = (List<?>) dialog.get("nodes");
        for (int index = 0; index < nodes.size(); index++) {
            Map<?, ?> node = (Map<?, ?>) nodes.get(index);
            String place = "Dialog step %d".formatted(index + 1);
            boolean checks = hasChecks(node);
            boolean rewards = requireEndingForRewards(node, place);
            List<?> choices = entries(node, "choices");
            for (int choice = 0; choice < choices.size(); choice++) {
                Map<?, ?> answer = (Map<?, ?>) choices.get(choice);
                checks |= hasChecks(answer);
                rewards |= requireEndingForRewards(answer, "%s, answer %d".formatted(place, choice + 1));
            }
            if (checks && rewards) {
                throw new IllegalArgumentException(
                        place + ": A step and its answers can check something or give a reward, but not both.");
            }
        }
    }

    /** Returns whether there are rewards. */
    private static boolean requireEndingForRewards(Map<?, ?> owner, String place) {
        if (entries(owner, "rewards").isEmpty()) return false;
        if (owner.get("nextId") != null) throw new IllegalArgumentException(place + ": A reward can only be given where the dialog ends.");
        return true;
    }

    /** Whether it checks something that stays with the player. A payment is none, because a trade takes and gives at once. */
    private static boolean hasChecks(Map<?, ?> owner) {
        if (owner.get("requires") instanceof Map<?, ?> requires && (requires.get("itemId") != null || requires.get("checkpointId") != null
                || requires.get("minRupees") instanceof Number minimum && minimum.longValue() > 0)) return true;
        return entries(owner, "requests").stream().anyMatch(request -> "check".equals(((Map<?, ?>) request).get("action")));
    }

    private static List<?> entries(Map<?, ?> owner, String field) {
        return owner.get(field) instanceof List<?> list ? list : List.of();
    }

    /** The references of a stored dialog, which can be of any form. */
    static References stored(Map<String, Object> properties) {
        try {
            return validate(properties == null ? Map.of() : properties);
        } catch (IllegalArgumentException exception) {
            return new References(Map.of(), Map.of(), Map.of());
        }
    }

    private static List<Way> waysOut(Map<?, ?> node, String place, Set<String> nodeIds, References references) {
        text(node.get("text"), place, "text", MAX_TEXT);
        List<?> choices = list(node.get("choices"), place, "answers", MAX_CHOICES);
        String nextId = target(node.get("nextId"), place, nodeIds);
        String failureId = target(node.get("failureId"), place, nodeIds);
        boolean hasConditions = checkConditions(node, place, references);
        boolean hasRewards = items(node, "rewards", place, references, 0);
        if (!choices.isEmpty() && (hasConditions || hasRewards)) {
            throw new IllegalArgumentException(place + ": Put conditions and rewards on the answers of this step.");
        }
        if (choices.isEmpty()) return List.of(hasConditions ? way(nextId, failureId) : way(nextId));
        if (nextId != null) throw new IllegalArgumentException("%s can have answers or a next step, but not both.".formatted(place));

        Set<String> choiceIds = new HashSet<>();
        List<Way> ways = new ArrayList<>();
        for (int index = 0; index < choices.size(); index++) {
            String choicePlace = "%s, answer %d".formatted(place, index + 1);
            Map<?, ?> choice = object(choices.get(index), choicePlace);
            String id = text(choice.get("id"), choicePlace, "ID", MAX_ID);
            if (!choiceIds.add(id)) throw new IllegalArgumentException("%s has the same ID as another answer.".formatted(choicePlace));
            text(choice.get("label"), choicePlace, "text", MAX_LABEL);
            Object source = choice.get(StoryValidation.SOURCE_PROPERTY);
            if (source != null) references.storySources().putIfAbsent(text(source, choicePlace, "phase", MAX_ID), choicePlace);
            String success = target(choice.get("nextId"), choicePlace, nodeIds);
            String failure = target(choice.get("failureId"), choicePlace, nodeIds);
            boolean hasChecks = checkConditions(choice, choicePlace, references);
            // A reward of an answer has to fit completely.
            boolean canFail = items(choice, "rewards", choicePlace, references, 0) || hasChecks;
            ways.add(canFail ? way(success, failure) : way(success));
        }
        return ways;
    }

    private static boolean items(Map<?, ?> owner, String field, String place, References references, long cost) {
        List<?> entries = list(owner.get(field), place, field, 20);
        for (int i = 0; i < entries.size(); i++) {
            String at = "%s, %s entry %d".formatted(place, field, i + 1);
            Map<?, ?> item = object(entries.get(i), at);
            String kind = text(item.get("itemType"), at, "item type", MAX_ID);
            boolean counted = switch (kind) {
                case "heart", "heart_container", "rupee", "small_key", "custom" -> true;
                case "equipment", "boss_key", "map", "compass" -> false;
                default -> throw new IllegalArgumentException(at + ": Unknown item type.");
            };
            Object amount = item.get("amount");
            if (!isWhole(amount) || ((Number) amount).longValue() < 1 || ((Number) amount).longValue() > (counted ? MAX_RUPEES : 1)) {
                throw new IllegalArgumentException(at + ": Invalid item amount.");
            }
            if (kind.equals("equipment") || kind.equals("custom")) {
                String id = text(item.get("itemId"), at, "item ID", MAX_ID);
                if (kind.equals("equipment")) references.items().putIfAbsent(id, at);
            } else if (item.containsKey("itemId")) {
                throw new IllegalArgumentException(at + ": Unexpected item ID.");
            }
            if (field.equals("requests")) {
                Object action = item.get("action");
                if (kind.equals("heart") || kind.equals("heart_container") || !("check".equals(action) || "handover".equals(action))) {
                    throw new IllegalArgumentException(at + ": Invalid item request.");
                }
                if (cost > 0 && kind.equals("rupee") && "handover".equals(action)) {
                    throw new IllegalArgumentException(at + ": Use only one way to charge rupees.");
                }
            } else if (item.containsKey("action")) {
                throw new IllegalArgumentException(at + ": Unexpected reward action.");
            }
        }
        return !entries.isEmpty();
    }

    /** What a choice, or a node without choices, checks and takes. Returns whether there is anything. */
    private static boolean checkConditions(Map<?, ?> owner, String place, References references) {
        long cost = rupees(owner.get("cost"), place, "cost");
        boolean requests = items(owner, "requests", place, references, cost);
        boolean hasConditions = cost > 0 || requests;
        if (owner.get("requires") == null) return hasConditions;
        Map<?, ?> requires = object(owner.get("requires"), place + ": The requirements");
        long minimum = rupees(requires.get("minRupees"), place, "minimum of rupees");
        Object itemId = requires.get("itemId");
        if (itemId != null) references.items().putIfAbsent(text(itemId, place, "item", MAX_ID), place);
        Object checkpointId = requires.get("checkpointId");
        if (checkpointId != null) {
            if (!isWhole(checkpointId)) throw new IllegalArgumentException("%s: The checkpoint must be the ID of an event.".formatted(place));
            references.checkpoints().putIfAbsent(((Number) checkpointId).longValue(), place);
        }
        return hasConditions || minimum > 0 || itemId != null || checkpointId != null;
    }

    /** Whatever the checks answer, the player must be able to finish. Otherwise the game would never go on. */
    private static void requireExits(Map<String, List<Way>> ways, Map<String, String> places) {
        Set<String> leaving = new HashSet<>();
        boolean changed = true;
        while (changed) {
            changed = false;
            for (var node : ways.entrySet()) {
                boolean leaves = node.getValue().stream()
                        .anyMatch(way -> way.targets().stream().allMatch(id -> id == null || leaving.contains(id)));
                if (leaves) changed |= leaving.add(node.getKey());
            }
        }
        places.entrySet().stream().filter(place -> !leaving.contains(place.getKey())).map(Map.Entry::getValue)
                .min((first, second) -> first.length() != second.length() ? first.length() - second.length() : first.compareTo(second))
                .ifPresent(place -> {
                    throw new IllegalArgumentException(
                            "%s never reaches an end. Add an answer or a next step that ends the dialog, also if a requirement is not met."
                                    .formatted(place));
                });
    }

    /** List.of does not accept null. */
    private static Way way(String... targets) {
        return new Way(Arrays.asList(targets));
    }

    private static String target(Object value, String place, Set<String> nodeIds) {
        if (value == null) return null;
        if (!(value instanceof String id) || !nodeIds.contains(id)) {
            throw new IllegalArgumentException("%s leads to a step that does not exist.".formatted(place));
        }
        return id;
    }

    private static Map<?, ?> object(Object value, String place) {
        if (value instanceof Map<?, ?> map) return map;
        throw new IllegalArgumentException("%s must be an object.".formatted(place));
    }

    private static List<?> list(Object value, String place, String label, int max) {
        if (value == null) return List.of();
        if (!(value instanceof List<?> list)) throw new IllegalArgumentException("%s: The %s must be a list.".formatted(place, label));
        if (list.size() > max) throw new IllegalArgumentException("%s can have at most %d %s.".formatted(place, max, label));
        return list;
    }

    private static String text(Object value, String place, String label, int max) {
        if (!(value instanceof String text) || text.isBlank()) {
            throw new IllegalArgumentException("%s: The %s is required.".formatted(place, label));
        }
        if (text.length() > max) {
            throw new IllegalArgumentException("%s: The %s must be at most %d characters.".formatted(place, label, max));
        }
        return text;
    }

    private static long rupees(Object value, String place, String label) {
        if (value == null) return 0;
        if (!isWhole(value) || ((Number) value).longValue() < 0 || ((Number) value).longValue() > MAX_RUPEES) {
            throw new IllegalArgumentException("%s: The %s must be a whole number from 0 to %d.".formatted(place, label, MAX_RUPEES));
        }
        return ((Number) value).longValue();
    }

    private static boolean isWhole(Object value) {
        return value instanceof Integer || value instanceof Long;
    }
}
