package tessera.tile.backend.editor;

import java.util.Map;
import java.util.Set;

/**
 * Checks the type of the items that objects give or need, and that events need. The game ignores an unknown type without a
 * message. Drafts are allowed: a type that was not chosen yet, and any ID.
 */
final class ItemTypeValidation {
    private static final Set<String> TYPES = Set.of(
            "rupee", "heart", "small_key", "boss_key", "heart_container", "equipment", "map", "compass", "custom");

    private ItemTypeValidation() {
    }

    static void requireValidObject(Map<String, Object> properties, String owner) {
        if (properties.get("interaction") instanceof Map<?, ?> loot && "collect".equals(loot.get("type"))) {
            requireValid(loot.get("lootType"), "loot", owner);
        }
        if (properties.get("transitionRule") instanceof Map<?, ?> rule && rule.get("requirement") instanceof Map<?, ?> requirement) {
            requireValid(requirement.get("item"), "required item", owner);
        }
    }

    static void requireValidEvent(Map<String, Object> properties) {
        if (properties.get("interaction") instanceof Map<?, ?> interaction && "item".equals(interaction.get("type"))) {
            requireValid(interaction.get("itemType"), "required item", "the event");
        }
    }

    private static void requireValid(Object type, String role, String owner) {
        if (type == null || type instanceof String name && TYPES.contains(name)) return;
        throw new IllegalArgumentException("The type of the %s of %s is unknown.".formatted(role, owner));
    }
}
