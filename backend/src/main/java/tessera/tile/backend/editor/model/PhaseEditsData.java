package tessera.tile.backend.editor.model;

/** What a named story phase changes on a map. A phase without an entry is the same as the one before. */
public record PhaseEditsData(
        String phaseId,
        PlacementEditsData<MapObjectData> objects,
        PlacementEditsData<PlacedEnemyData> enemies,
        PlacementEditsData<PlacedNpcData> npcs) {
    public PhaseEditsData {
        if (objects == null) objects = PlacementEditsData.none();
        if (enemies == null) enemies = PlacementEditsData.none();
        if (npcs == null) npcs = PlacementEditsData.none();
    }
}
