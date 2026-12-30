package tessera.tile.backend.editor;

import tessera.tile.backend.editor.EditorDtos.GroupNeighborCell;
import tessera.tile.backend.editor.model.GameMapEntity;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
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

    @Query("SELECT m.name FROM GameMapEntity m WHERE m.project.id = :projectId AND (m.music = :music OR m.fightMusic = :music) ORDER BY m.name")
    List<String> findNamesByMusic(Long projectId, String music);

    /** Maps where the clip is the music of a fight or belongs to a sound event. */
    @Query(nativeQuery = true, value = """
            SELECT m.name
            FROM game_map m
            WHERE m.project_id = :projectId
              AND (m.enemies @> jsonb_build_array(jsonb_build_object('music', CAST(:clip AS text)))
                OR jsonb_path_query_array(m.phases, '$[*].enemies.added[*].music') @> to_jsonb(CAST(:clip AS text))
                OR jsonb_path_query_array(m.phases, '$[*].enemies.changed[*].fields.music') @> to_jsonb(CAST(:clip AS text))
                OR EXISTS (SELECT 1 FROM map_event e WHERE e.map_id = m.id AND e.type = 'SOUND' AND e.properties -> 'sound' ->> 'clip' = :clip))
            ORDER BY m.name
            """)
    List<String> findNamesByPlacedSound(Long projectId, String clip);

    @Query(nativeQuery = true, value = """
            SELECT m.name
            FROM game_map m
            WHERE m.project_id = :projectId AND m.phases @> jsonb_build_array(jsonb_build_object('phaseId', CAST(:phaseId AS text)))
            ORDER BY m.name
            """)
    List<String> findNamesByPhase(Long projectId, String phaseId);

    @Query("SELECT m.project.id FROM GameMapEntity m WHERE m.id = :mapId")
    Optional<Long> findProjectId(Long mapId);
}
