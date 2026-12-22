package tessera.tile.backend.editor;

import tessera.tile.backend.auth.UserAccount;
import tessera.tile.backend.editor.EditorDtos.ProjectRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectResponse;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.CollisionBoxData;
import tessera.tile.backend.editor.model.EntryPointData;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.MapGroupEntity;
import tessera.tile.backend.editor.model.MirrorMovementsData;
import tessera.tile.backend.editor.model.PlayerConfigData;
import tessera.tile.backend.editor.model.ProjectEntity;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectService {

    private final ProjectRepository projectRepository;
    private final GameMapRepository gameMapRepository;
    private final MapGroupRepository mapGroupRepository;
    private final TilesetRepository tilesetRepository;
    private final EditorAccessService editorAccessService;

    public ProjectService(
            ProjectRepository projectRepository,
            GameMapRepository gameMapRepository,
            MapGroupRepository mapGroupRepository,
            TilesetRepository tilesetRepository,
            EditorAccessService editorAccessService
    ) {
        this.projectRepository = projectRepository;
        this.gameMapRepository = gameMapRepository;
        this.mapGroupRepository = mapGroupRepository;
        this.tilesetRepository = tilesetRepository;
        this.editorAccessService = editorAccessService;
    }

    @Transactional(readOnly = true)
    public List<ProjectResponse> listProjects(String username) {
        return projectRepository.findByOwnerUsernameOrderByUpdatedAtDesc(username).stream()
                .map(EditorMapper::toProjectResponse)
                .toList();
    }

    @Transactional
    public ProjectResponse createProject(String username, ProjectRequest request) {
        UserAccount owner = editorAccessService.requireUser(username);
        ProjectEntity project = new ProjectEntity();
        project.setOwner(owner);
        project.setName(normalizeName(request.name()));
        project.setDescription(normalizeDescription(request.description()));
        return EditorMapper.toProjectResponse(projectRepository.save(project));
    }

    @Transactional(readOnly = true)
    public ProjectResponse getProject(Long projectId, String username) {
        return EditorMapper.toProjectResponse(editorAccessService.requireOwnedProject(projectId, username));
    }

    @Transactional
    public ProjectResponse updateProject(Long projectId, String username, ProjectRequest request) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        project.setName(normalizeName(request.name()));
        project.setDescription(normalizeDescription(request.description()));
        if (request.entryPoint() != null) {
            Long mapId = request.entryPoint().mapId();
            GameMapEntity map = gameMapRepository.findById(mapId)
                    .filter(m -> m.getProject().getId().equals(projectId))
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Entry point map %d does not belong to this project.".formatted(mapId)));
            int ex = request.entryPoint().x();
            int ey = request.entryPoint().y();
            if (ex < 0 || ex >= map.getWidth() || ey < 0 || ey >= map.getHeight()) {
                throw new IllegalArgumentException(
                        "Entry point (%d, %d) is out of bounds for map '%s' (%dx%d).".formatted(
                                ex, ey, map.getName(), map.getWidth(), map.getHeight()));
            }
            project.setEntryPoint(new EntryPointData(mapId, ex, ey));
        } else {
            project.setEntryPoint(null);
        }
        if (request.playerConfig() != null) {
            EditorDtos.PlayerConfigRequest pc = request.playerConfig();
            tilesetRepository.findById(pc.spriteId())
                    .filter(t -> t.getProject().getId().equals(projectId))
                    .filter(t -> t.getAssetType() == AssetType.CHARACTER)
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Sprite %d does not belong to this project or is not a character sprite.".formatted(pc.spriteId())));
            project.setPlayerConfig(new PlayerConfigData(
                    pc.spriteId(),
                    pc.moveSpeed(),
                    new CollisionBoxData(
                            pc.collisionBox().width(),
                            pc.collisionBox().height(),
                            pc.collisionBox().offsetX(),
                            pc.collisionBox().offsetY()),
                    pc.mirrorMovements() == null
                            ? new MirrorMovementsData(false, false)
                            : new MirrorMovementsData(
                                    pc.mirrorMovements().leftToRight(),
                                    pc.mirrorMovements().rightToLeft())
            ));
        } else {
            project.setPlayerConfig(null);
        }
        if (request.overworldGroupId() != null) {
            mapGroupRepository.findById(request.overworldGroupId())
                    .filter(g -> g.getProject().getId().equals(projectId))
                    .filter(MapGroupEntity::isOverworld)
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Group must belong to this project and have isOverworld=true."));
            project.setOverworldGroupId(request.overworldGroupId());
        } else {
            project.setOverworldGroupId(null);
        }
        return EditorMapper.toProjectResponse(projectRepository.save(project));
    }

    @Transactional
    public void deleteProject(Long projectId, String username) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        projectRepository.delete(project);
    }

    private String normalizeName(String value) {
        String normalized = value == null ? "" : value.trim();
        if (normalized.isBlank()) throw new IllegalArgumentException("Name is required.");
        return normalized;
    }

    private String normalizeDescription(String value) {
        if (value == null) return null;
        String normalized = value.trim();
        return normalized.isBlank() ? null : normalized;
    }
}
