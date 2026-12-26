package tessera.tile.backend.editor.model;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.Map;

/** An attack of an enemy type. The sequence runs in its order. */
public record EnemyAttackData(
        String id,
        String name,
        /** The largest free distance to the player at which the attack starts, in tiles. */
        double range,
        /** In milliseconds, from the end of the sequence. */
        int cooldown,
        List<Entry> sequence
) {
    public static final String ACTION = "action";
    public static final String PAUSE = "pause";

    /** Values that do not belong to the type are null. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Entry(
            String type,
            String spriteActionId,
            /** Half hearts. */
            Integer damage,
            /** By the ID of the step of the sprite action. */
            Map<String, EquipmentData.Area> contactAreas,
            /** In milliseconds. */
            Integer duration
    ) {
        public static Entry action(String spriteActionId, int damage, Map<String, EquipmentData.Area> contactAreas) {
            return new Entry(ACTION, spriteActionId, damage, contactAreas, null);
        }

        public static Entry pause(int duration) {
            return new Entry(PAUSE, null, null, null, duration);
        }
    }
}
