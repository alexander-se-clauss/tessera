package tessera.tile.backend.editor;

import static tessera.tile.backend.editor.EditorValidation.normalizeName;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tessera.tile.backend.editor.EditorDtos.EnemyTypeRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyTypeResponse;
import tessera.tile.backend.editor.model.EnemyTypeEntity;

@Service
public class EnemyTypeService {

    private final EnemyTypeRepository enemyTypes;
    private final EditorAccessService access;
    private final SpriteReferences spriteReferences;
    private final EnemyTypeUsage usage;

    EnemyTypeService(
            EnemyTypeRepository enemyTypes,
            EditorAccessService access,
            SpriteReferences spriteReferences,
            EnemyTypeUsage usage
    ) {
        this.enemyTypes = enemyTypes;
        this.access = access;
        this.spriteReferences = spriteReferences;
        this.usage = usage;
    }

    @Transactional(readOnly = true)
    public List<EnemyTypeResponse> listEnemyTypes(Long projectId, String username) {
        access.requireOwnedProject(projectId, username);
        return enemyTypes.findByProjectIdOrderByCreatedAtAsc(projectId).stream()
                .map(EditorMapper::toEnemyTypeResponse)
                .toList();
    }

    @Transactional
    public EnemyTypeResponse createEnemyType(Long projectId, String username, EnemyTypeRequest request) {
        EnemyTypeEntity type = new EnemyTypeEntity();
        type.setProject(access.requireOwnedProject(projectId, username));
        return save(type, request);
    }

    @Transactional(readOnly = true)
    public EnemyTypeResponse getEnemyType(UUID id, String username) {
        return EditorMapper.toEnemyTypeResponse(access.requireOwnedEnemyType(id, username));
    }

    @Transactional
    public EnemyTypeResponse updateEnemyType(UUID id, String username, EnemyTypeRequest request) {
        return save(access.requireOwnedEnemyType(id, username), request);
    }

    @Transactional
    public void deleteEnemyType(UUID id, String username) {
        EnemyTypeEntity type = access.requireOwnedEnemyType(id, username);
        usage.requireUnused(type);
        enemyTypes.delete(type);
    }

    private EnemyTypeResponse save(EnemyTypeEntity type, EnemyTypeRequest request) {
        spriteReferences.requireValid(type.getProject(), Set.of(request.spriteId()), Set.of());
        type.setName(normalizeName(request.name()));
        type.setSpriteId(request.spriteId());
        type.setConfig(EditorMapper.toEnemyConfigData(request.config()));
        return EditorMapper.toEnemyTypeResponse(enemyTypes.save(type));
    }
}
