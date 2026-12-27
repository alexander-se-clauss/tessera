package tessera.tile.backend.editor.model;

/** Where the player starts. Projects from before the direction was stored have none, and the player looks down. */
public record EntryPointData(Long mapId, int x, int y, Facing facing) {
}
