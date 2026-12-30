package tessera.tile.backend.editor;

import static tessera.tile.backend.editor.EditorValidation.normalizeName;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tessera.tile.backend.editor.EditorDtos.EnemyTypeRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyTypeResponse;
import tessera.tile.backend.editor.model.EnemyAttackData;
import tessera.tile.backend.editor.model.EnemyTypeEntity;
import tessera.tile.backend.editor.model.SpriteActionData;

@Service
public class EnemyTypeService {

    private final EnemyTypeRepository enemyTypes;
    private final TilesetRepository tilesets;
    private final EditorAccessService access;
    private final SpriteReferences spriteReferences;
    private final EnemyTypeUsage usage;
    private final SoundReferences soundReferences;

    EnemyTypeService(
            EnemyTypeRepository enemyTypes,
            TilesetRepository tilesets,
            EditorAccessService access,
            SpriteReferences spriteReferences,
            EnemyTypeUsage usage,
            SoundReferences soundReferences
    ) {
        this.enemyTypes = enemyTypes;
        this.tilesets = tilesets;
        this.access = access;
        this.spriteReferences = spriteReferences;
        this.usage = usage;
        this.soundReferences = soundReferences;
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
        List<EnemyAttackData> attacks = EnemyAttackValidation.normalize(request.config().attacks());
        EnemyAttackValidation.requireLinks(attacks, storedAttacks(type), spriteActions(request.spriteId()));
        soundReferences.requireValidCues(type.getProject().getId(), request.config().sounds(), storedSounds(type));
        DropValidation.requireValid(request.config().drops(), "the enemy type");
        type.setName(normalizeName(request.name()));
        type.setSpriteId(request.spriteId());
        type.setConfig(EditorMapper.toEnemyConfigData(request.config(), attacks));
        return EditorMapper.toEnemyTypeResponse(enemyTypes.save(type));
    }

    private static List<EnemyAttackData> storedAttacks(EnemyTypeEntity type) {
        return type.getConfig() == null || type.getConfig().attacks() == null ? List.of() : type.getConfig().attacks();
    }

    private static Collection<String> storedSounds(EnemyTypeEntity type) {
        return type.getConfig() == null || type.getConfig().sounds() == null ? List.of() : type.getConfig().sounds().values();
    }

    private List<SpriteActionData> spriteActions(Long spriteId) {
        return tilesets.findById(spriteId).map(sprite -> SpriteActionData.fromMetadata(sprite.getMetadata())).orElse(List.of());
    }
}
