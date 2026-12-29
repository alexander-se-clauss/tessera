package tessera.tile.backend.editor;

import tessera.tile.backend.editor.model.ProjectEntity;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface ProjectRepository extends JpaRepository<ProjectEntity, Long> {

    List<ProjectEntity> findByOwnerUsernameOrderByUpdatedAtDesc(String username);

    /** Other transactions wait here until this one ends. Call it before anything else loads the project. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from ProjectEntity p where p.id = :id")
    Optional<ProjectEntity> findAndLockById(Long id);

    /** Keeps the project from being changed until this transaction ends. Call it before anything else loads the project. */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select p from ProjectEntity p where p.id = :id")
    Optional<ProjectEntity> findAndShareById(Long id);

    boolean existsByIdAndOwnerUsername(Long id, String username);
}
