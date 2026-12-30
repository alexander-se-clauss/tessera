package tessera.tile.backend.editor;

import tessera.tile.backend.editor.model.MapEventEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface MapEventRepository extends JpaRepository<MapEventEntity, Long> {

    List<MapEventEntity> findByMapIdOrderByUpdatedAtDesc(Long mapId);

    @Query("SELECT e.map.project.id FROM MapEventEntity e WHERE e.id = :eventId")
    Optional<Long> findProjectId(Long eventId);

    /** The events that advance the story from this phase, also with an answer of their dialog. */
    @Query(nativeQuery = true, value = """
            SELECT e.*
            FROM map_event e JOIN game_map m ON m.id = e.map_id
            WHERE m.project_id = :projectId AND (e.type = 'ADVANCE_STORY' AND e.properties ->> 'fromPhase' = :phaseId
                OR e.type = 'MESSAGE' AND jsonb_path_query_array(e.properties, '$.dialog.nodes[*].choices[*].fromPhase') @> to_jsonb(CAST(:phaseId AS text)))
            ORDER BY m.name, e.id
            """)
    List<MapEventEntity> findByStorySource(Long projectId, String phaseId);
}
