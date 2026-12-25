package tessera.tile.backend.editor.model;

import java.util.List;

/** What the player owns and holds at the start, and which animation of the sprite belongs to an action set. */
public record LoadoutData(List<Binding> actionBindings, List<String> ownedItemIds, List<String> startingSlots) {

    public record Binding(String actionSetId, String spriteActionId) {
    }
}
