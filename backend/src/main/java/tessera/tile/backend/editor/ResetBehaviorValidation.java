package tessera.tile.backend.editor;

import java.util.Set;

/** Checks when a destructible object goes back to how it was placed: the default of its tile and the override of a placement. */
public final class ResetBehaviorValidation {
    private static final Set<String> BEHAVIORS = Set.of("never", "on_room_exit", "on_group_exit", "on_respawn");

    private ResetBehaviorValidation() {
    }

    /** @param behavior null for the default */
    public static void requireValid(Object behavior, String owner) {
        if (behavior == null || behavior instanceof String name && BEHAVIORS.contains(name)) return;
        throw new IllegalArgumentException("The reset behavior of %s is unknown.".formatted(owner));
    }
}
