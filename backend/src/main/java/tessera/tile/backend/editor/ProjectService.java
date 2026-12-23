package tessera.tile.backend.editor;

import static tessera.tile.backend.editor.EditorValidation.normalizeName;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.FileSystemUtils;
import tessera.tile.backend.assets.AssetStorageConfig;
import tessera.tile.backend.auth.UserAccount;
import tessera.tile.backend.editor.EditorDtos.EntryPointRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerConfigRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectResponse;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.EntryPointData;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.MapGroupEntity;
import tessera.tile.backend.editor.model.PlayerConfigData;
import tessera.tile.backend.editor.model.ProjectEntity;

@Service
public class ProjectService {

    private static final Logger log = LoggerFactory.getLogger(ProjectService.class);

    private final AssetStorageConfig storage;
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
            EditorAccessService editorAccessService,
            AssetStorageConfig storage
    ) {
        this.storage = storage;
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
        project.setEntryPoint(validateAndMapEntryPoint(projectId, request.entryPoint()));
        project.setPlayerConfig(validateAndMapPlayerConfig(projectId, request.playerConfig()));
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

    /** Changes only the entry point, so that a client with an old project cannot reset the other settings. */
    @Transactional
    public ProjectResponse updateEntryPoint(Long projectId, String username, EntryPointRequest request) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        project.setEntryPoint(validateAndMapEntryPoint(projectId, request));
        return EditorMapper.toProjectResponse(projectRepository.save(project));
    }

    /** Changes only the player configuration, see {@link #updateEntryPoint}. */
    @Transactional
    public ProjectResponse updatePlayerConfig(Long projectId, String username, PlayerConfigRequest request) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        project.setPlayerConfig(validateAndMapPlayerConfig(projectId, request));
        return EditorMapper.toProjectResponse(projectRepository.save(project));
    }

    @Transactional
    public void deleteProject(Long projectId, String username) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        projectRepository.delete(project);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                deleteProjectFiles(projectId);
            }
        });
    }

    private void deleteProjectFiles(Long projectId) {
        try {
            Path projects = storage.ensureBasePath().resolve("projects");
            if (Files.isSymbolicLink(projects)) {
                throw new IOException("Refusing to follow symbolic link " + projects);
            }
            FileSystemUtils.deleteRecursively(projects.resolve(projectId.toString()));
        } catch (IOException | RuntimeException exception) {
            log.warn("Failed to remove files for deleted project {}", projectId, exception);
        }
    }

    private EntryPointData validateAndMapEntryPoint(Long projectId, EntryPointRequest request) {
        if (request == null) return null;
        GameMapEntity map = gameMapRepository.findById(request.mapId())
                .filter(m -> m.getProject().getId().equals(projectId))
                .orElseThrow(() -> new IllegalArgumentException(
                        "Entry point map %d does not belong to this project.".formatted(request.mapId())));
        int x = request.x();
        int y = request.y();
        if (x < 0 || x >= map.getWidth() || y < 0 || y >= map.getHeight()) {
            throw new IllegalArgumentException(
                    "Entry point (%d, %d) is out of bounds for map '%s' (%dx%d).".formatted(
                            x, y, map.getName(), map.getWidth(), map.getHeight()));
        }
        return new EntryPointData(request.mapId(), x, y);
    }

    private PlayerConfigData validateAndMapPlayerConfig(Long projectId, PlayerConfigRequest request) {
        if (request == null) return null;
        tilesetRepository.findById(request.spriteId())
                .filter(t -> t.getProject().getId().equals(projectId))
                .filter(t -> t.getAssetType() == AssetType.CHARACTER)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Sprite %d does not belong to this project or is not a character sprite.".formatted(request.spriteId())));
        return EditorMapper.toPlayerConfigData(request);
    }

    private String normalizeDescription(String value) {
        if (value == null) return null;
        String normalized = value.trim();
        return normalized.isBlank() ? null : normalized;
    }
}
