package tessera.tile.backend.editor;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import tessera.tile.backend.editor.model.EquipmentData;
import tessera.tile.backend.editor.model.EquipmentData.ActionSet;
import tessera.tile.backend.editor.model.EquipmentData.Area;
import tessera.tile.backend.editor.model.EquipmentData.Behavior;
import tessera.tile.backend.editor.model.EquipmentData.Icon;
import tessera.tile.backend.editor.model.EquipmentData.Item;
import tessera.tile.backend.editor.model.LoadoutData;
import tessera.tile.backend.editor.model.LoadoutData.Binding;

/** Rules for items, action sets and the loadout that need no database. */
public final class EquipmentValidation {

    static final int SLOTS = 2;
    private static final int MAX_ENTRIES = 200;
    private static final int MAX_ID = 120;
    private static final int MAX_NAME = 120;
    private static final int MAX_DAMAGE = 999;
    private static final int MAX_PIXELS = 512;

    private EquipmentValidation() {
    }

    /** Returns the equipment without missing lists. */
    static EquipmentData normalize(EquipmentData equipment) {
        List<Item> items = requireList(equipment.items(), "Items");
        List<ActionSet> actionSets = requireList(equipment.actionSets(), "Action sets");

        Set<String> setIds = new HashSet<>();
        for (ActionSet actionSet : actionSets) {
            requireId(actionSet.id(), "Action set", setIds);
            requireName(actionSet.name(), "Action set");
            validateBehavior(actionSet);
        }
        Set<String> itemIds = new HashSet<>();
        for (Item item : items) {
            requireId(item.id(), "Item", itemIds);
            requireName(item.name(), "Item");
            if (item.actionSetId() != null && !setIds.contains(item.actionSetId())) {
                throw new IllegalArgumentException("Item '%s' uses an action set that does not exist.".formatted(item.name()));
            }
            if (item.icon() != null) requireIcon(item.icon(), "The icon of item '%s'".formatted(item.name()));
        }
        return new EquipmentData(equipment.revision(), items, actionSets);
    }

    static void requireIcon(Icon icon, String name) {
        if (icon.spriteId() == null || icon.frame() == null) {
            throw new IllegalArgumentException("%s needs a sprite and a frame.".formatted(name));
        }
    }

    static Set<Long> iconSpriteIds(EquipmentData equipment) {
        return equipment.items().stream().map(Item::icon).filter(Objects::nonNull).map(Icon::spriteId).collect(Collectors.toSet());
    }

    /** The own sounds of all items and action sets by cue. */
    static List<Map<String, String>> sounds(EquipmentData equipment) {
        return Stream.concat(equipment.items().stream().map(Item::sounds), equipment.actionSets().stream().map(ActionSet::sounds))
                .filter(Objects::nonNull).toList();
    }

    /** Checks everything but the sprite actions. */
    static void validateLoadout(LoadoutData loadout, EquipmentData equipment) {
        Set<String> setIds = equipment.actionSets().stream().map(ActionSet::id).collect(Collectors.toSet());
        Set<String> itemIds = equipment.items().stream().map(Item::id).collect(Collectors.toSet());

        Set<String> bound = new HashSet<>();
        for (Binding binding : requireList(loadout.actionBindings(), "Action bindings")) {
            if (!setIds.contains(binding.actionSetId())) {
                throw new IllegalArgumentException("The player uses an action set that does not exist.");
            }
            requireId(binding.spriteActionId(), "Sprite action", new HashSet<>());
            if (!bound.add(binding.actionSetId())) {
                throw new IllegalArgumentException("An action set can have only one animation.");
            }
        }
        Set<String> owned = new HashSet<>();
        for (String itemId : requireList(loadout.ownedItemIds(), "Owned items")) {
            if (!itemIds.contains(itemId)) throw new IllegalArgumentException("The player owns an item that does not exist.");
            if (!owned.add(itemId)) throw new IllegalArgumentException("The player owns an item twice.");
        }
        List<String> slots = loadout.startingSlots();
        if (slots == null || slots.size() != SLOTS) {
            throw new IllegalArgumentException("The player needs %d starting slots.".formatted(SLOTS));
        }
        Set<String> equipped = new HashSet<>();
        for (String itemId : slots) {
            if (itemId == null) continue;
            if (!owned.contains(itemId)) throw new IllegalArgumentException("A starting slot has an item that the player does not own.");
            if (!equipped.add(itemId)) throw new IllegalArgumentException("An item can be in only one slot.");
        }
    }

    private static void validateBehavior(ActionSet actionSet) {
        Behavior behavior = actionSet.behavior();
        if (behavior == null || !"directional_contact".equals(behavior.type())) {
            throw new IllegalArgumentException("Action set '%s' has an unknown behavior.".formatted(actionSet.name()));
        }
        requireText(behavior.contactTag(), MAX_NAME, "The contact tag of action set '%s'".formatted(actionSet.name()));
        requireRange(behavior.damage(), 0, MAX_DAMAGE, "Damage");
        validateContactAreas(behavior.contactAreas(), "Action set '%s'".formatted(actionSet.name()));
    }

    static void validateContactAreas(Map<String, Area> contactAreas, String owner) {
        if (contactAreas == null) throw new IllegalArgumentException("%s has no contact areas.".formatted(owner));
        for (Map.Entry<String, Area> entry : contactAreas.entrySet()) {
            Area area = entry.getValue();
            if (entry.getKey().isBlank() || area == null) {
                throw new IllegalArgumentException("%s has an invalid contact area.".formatted(owner));
            }
            requireRange(area.x(), -MAX_PIXELS, MAX_PIXELS, "Contact area x");
            requireRange(area.y(), -MAX_PIXELS, MAX_PIXELS, "Contact area y");
            requireRange(area.width(), 1, MAX_PIXELS, "Contact area width");
            requireRange(area.height(), 1, MAX_PIXELS, "Contact area height");
        }
    }

    public static void requireId(String id, String label, Set<String> used) {
        requireText(id, MAX_ID, label + " ID");
        if (!used.add(id)) throw new IllegalArgumentException("%s ID '%s' is used twice.".formatted(label, id));
    }

    public static void requireName(String name, String label) {
        requireText(name, MAX_NAME, label + " name");
    }

    public static void requireRange(int value, int min, int max, String label) {
        if (value < min || value > max) {
            throw new IllegalArgumentException("%s must be from %d to %d.".formatted(label, min, max));
        }
    }

    private static void requireText(String value, int maxLength, String label) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException(label + " is required.");
        if (value.length() > maxLength) {
            throw new IllegalArgumentException("%s must be at most %d characters.".formatted(label, maxLength));
        }
    }

    private static <T> List<T> requireList(List<T> values, String label) {
        if (values == null) return List.of();
        if (values.size() > MAX_ENTRIES) throw new IllegalArgumentException("%s: at most %d.".formatted(label, MAX_ENTRIES));
        if (values.stream().anyMatch(Objects::isNull)) throw new IllegalArgumentException(label + " must not be empty.");
        return values;
    }
}
