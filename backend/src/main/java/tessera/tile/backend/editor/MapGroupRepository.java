package tessera.tile.backend.editor;

import tessera.tile.backend.editor.model.MapGroupEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface MapGroupRepository extends JpaRepository<MapGroupEntity, Long> {
    List<MapGroupEntity> findByProjectIdOrderByCreatedAtAsc(Long projectId);
    boolean existsByProjectIdAndIsOverworldTrue(Long projectId);

    @Query("SELECT g.name FROM MapGroupEntity g WHERE g.project.id = :projectId AND g.music = :music ORDER BY g.name")
    List<String> findNamesByMusic(Long projectId, String music);
}
