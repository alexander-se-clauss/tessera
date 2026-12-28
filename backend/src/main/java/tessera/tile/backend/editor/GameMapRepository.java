package tessera.tile.backend.editor;

import tessera.tile.backend.editor.EditorDtos.GroupNeighborCell;
import tessera.tile.backend.editor.model.GameMapEntity;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface GameMapRepository extends JpaRepository<GameMapEntity, Long> {

    List<GameMapEntity> findByProjectIdOrderByUpdatedAtDesc(Long projectId);

    List<GameMapEntity> findByMapGroupIdOrderByUpdatedAtDesc(Long mapGroupId);

    boolean existsByMapGroupIdAndGridColAndGridRowAndIdNot(Long mapGroupId, int gridCol, int gridRow, Long excludedMapId);

    /**
     * Finds the maps in the given rows of a column and in the given columns of a row, without loading their layers.
     */
    @Query("""
            SELECT new tessera.tile.backend.editor.EditorDtos$GroupNeighborCell(m.id, m.name, m.gridCol, m.gridRow)
            FROM GameMapEntity m
            WHERE m.mapGroupId = :groupId
              AND ((m.gridCol = :col AND m.gridRow IN :rows) OR (m.gridRow = :row AND m.gridCol IN :cols))
            """)
    List<GroupNeighborCell> findNeighborCells(Long groupId, int col, int row, Collection<Integer> cols, Collection<Integer> rows);

    @Query("SELECT m.name FROM GameMapEntity m WHERE m.project.id = :projectId AND m.music = :music ORDER BY m.name")
    List<String> findNamesByMusic(Long projectId, String music);
}
