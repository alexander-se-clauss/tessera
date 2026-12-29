package tessera.tile.backend.editor.model;

import java.util.List;
import java.util.Map;

/** Items and action sets of a project. The revision grows with every save, to detect outdated clients. */
public record EquipmentData(long revision, List<Item> items, List<ActionSet> actionSets) {

    public static final EquipmentData EMPTY = new EquipmentData(0, List.of(), List.of());

    /**
     * The player can swim while it owns an item that grants it. Null means that the item does not.
     *
     * @param sounds sounds that replace the ones of the project, by cue. Null without any
     */
    public record Item(String id, String name, Icon icon, String actionSetId, Boolean grantsSwimming, Map<String, String> sounds) {

        public Item(String id, String name, Icon icon, String actionSetId, Boolean grantsSwimming) {
            this(id, name, icon, actionSetId, grantsSwimming, null);
        }
    }

    public record Icon(Long spriteId, SpriteFrameData frame) {
    }

    /** @param sounds sounds that replace the ones of the project, by cue. Null without any */
    public record ActionSet(String id, String name, Behavior behavior, Map<String, String> sounds) {

        public ActionSet(String id, String name, Behavior behavior) {
            this(id, name, behavior, null);
        }
    }

    /** The settings of {@code directional_contact}, the only type. The areas belong to steps of a sprite action. */
    public record Behavior(String type, String contactTag, int damage, Map<String, Area> contactAreas) {
    }

    public record Area(int x, int y, int width, int height) {
    }
}
