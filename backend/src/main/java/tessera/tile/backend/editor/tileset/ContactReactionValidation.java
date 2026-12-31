package tessera.tile.backend.editor.tileset;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import tessera.tile.backend.editor.ResetBehaviorValidation;

/**
 * Checks how objects of a tile react to the contact tags of item actions. The reactions are stored next to the states of
 * the tile in {@code metadata.tileOverrides}, under the key {@code contactReactions}.
 */
public final class ContactReactionValidation {
    private static final int MAX_RESPONSES = 50;
    private static final int MAX_TAG = 120;
    private static final int MAX_HIT_POINTS = 999;
    private static final int MAX_EFFECT_OFFSET = 512;

    private ContactReactionValidation() {
    }

    public static void requireValid(List<Map<String, Object>> groups) {
        if (groups == null) return;
        for (Map<String, Object> group : groups) {
            if (group.get("metadata") instanceof Map<?, ?> metadata && metadata.get("tileOverrides") instanceof Map<?, ?> tiles) {
                for (Object tile : tiles.values()) {
                    if (tile instanceof Map<?, ?> settings && settings.get("contactReactions") != null) requireValid(settings);
                }
            }
        }
    }

    private static void requireValid(Map<?, ?> settings) {
        if (!(settings.get("contactReactions") instanceof Map<?, ?> reactions)
                || !(reactions.get("responses") instanceof List<?> responses)) {
            throw new IllegalArgumentException("The reactions of a tile need a list of responses.");
        }
        require(responses.size() <= MAX_RESPONSES, "A tile can have at most %d reactions.".formatted(MAX_RESPONSES));
        require(reactions.get("hitPoints") instanceof Integer points && points >= 1 && points <= MAX_HIT_POINTS,
                "Hit points must be a whole number from 1 to %d.".formatted(MAX_HIT_POINTS));

        Set<Object> states = settings.get("stateDefs") instanceof List<?> stateDefs
                ? stateDefs.stream().filter(Map.class::isInstance).map(state -> ((Map<?, ?>) state).get("id")).collect(Collectors.toSet())
                : Set.of();
        Object destructible = reactions.get("destructible");
        require(destructible == null || destructible instanceof Boolean, "Destructible must be true or false.");
        // Empty is stored as null, so a missing outcome is not the same.
        require(!Boolean.TRUE.equals(destructible) || reactions.containsKey("defeatStateId"),
                "A destructible tile needs an outcome.");
        Object defeatState = reactions.get("defeatStateId");
        require(defeatState == null || states.contains(defeatState), "The state after the destruction does not exist.");

        ResetBehaviorValidation.requireValid(reactions.get("resetBehavior"), "a tile");
        requireValidEffect(reactions.get("destructionEffect"));

        Set<String> tags = new HashSet<>();
        for (Object value : responses) {
            if (!(value instanceof Map<?, ?> response) || !(response.get("contactTag") instanceof String tag) || tag.isBlank()) {
                throw new IllegalArgumentException("A reaction needs a contact tag.");
            }
            require(tag.length() <= MAX_TAG, "A contact tag must be at most %d characters.".formatted(MAX_TAG));
            require(tags.add(tag), "Contact tag '%s' is used twice.".formatted(tag));
            switch (String.valueOf(response.get("type"))) {
                case "ignore", "damage", "destroy" -> { }
                case "switch_state" -> require(response.get("stateId") != null && states.contains(response.get("stateId")),
                        "The state for contact tag '%s' does not exist.".formatted(tag));
                default -> throw new IllegalArgumentException("The reaction to contact tag '%s' is unknown.".formatted(tag));
            }
        }
    }

    /** Only the form. {@link DestructionEffects} checks that the sprite and its state exist. */
    private static void requireValidEffect(Object value) {
        if (value == null) return;
        require(value instanceof Map<?, ?> effect
                        && (effect.get("spriteId") instanceof Integer || effect.get("spriteId") instanceof Long)
                        && effect.get("stateId") instanceof String stateId && !stateId.isBlank(),
                "A destruction effect needs a sprite and a state.");
        for (String key : List.of("offsetX", "offsetY")) {
            require(((Map<?, ?>) value).get(key) instanceof Integer offset && Math.abs((long) offset) <= MAX_EFFECT_OFFSET,
                    "The offset of a destruction effect must be a whole number from -%1$d to %1$d.".formatted(MAX_EFFECT_OFFSET));
        }
    }

    private static void require(boolean isValid, String message) {
        if (!isValid) throw new IllegalArgumentException(message);
    }
}
