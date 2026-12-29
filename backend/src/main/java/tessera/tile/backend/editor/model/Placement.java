package tessera.tile.backend.editor.model;

import java.util.UUID;

/** Something that stands on a cell of a map. The ID is unique for its kind on the map, over all story phases. */
public interface Placement {
    UUID id();

    int x();

    int y();
}
