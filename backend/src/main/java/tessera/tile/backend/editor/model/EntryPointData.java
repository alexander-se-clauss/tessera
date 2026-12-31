package tessera.tile.backend.editor.model;

/** Where the player starts. Without a direction, the player looks down. */
public record EntryPointData(Long mapId, int x, int y, Facing facing) {
}
