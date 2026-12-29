package tessera.tile.backend.editor;

import static tessera.tile.backend.editor.EditorValidation.normalizeName;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.FileSystemUtils;
import org.springframework.web.server.ResponseStatusException;
import tessera.tile.backend.assets.AssetStorageConfig;
import tessera.tile.backend.auth.UserAccount;
import tessera.tile.backend.editor.EditorDtos.EntryPointRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerConfigRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerSetupRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectResponse;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.EntryPointData;
import tessera.tile.backend.editor.model.EquipmentData;
import tessera.tile.backend.editor.model.EquipmentData.Icon;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.HudSettingsData;
import tessera.tile.backend.editor.model.LoadoutData;
import tessera.tile.backend.editor.model.LoadoutData.Binding;
import tessera.tile.backend.editor.model.MapGroupEntity;
import tessera.tile.backend.editor.model.PlayerConfigData;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.SpriteActionData;
import tessera.tile.backend.editor.model.StoryData;
import tessera.tile.backend.editor.model.TilesetEntity;

@Service
public class ProjectService {

    private static final Logger log = LoggerFactory.getLogger(ProjectService.class);

    /** The frontend decides which cues exist. */

    private final AssetStorageConfig storage;
    private final ProjectRepository projectRepository;
    private final GameMapRepository gameMapRepository;
    private final TilesetRepository tilesetRepository;
    private final EditorAccessService editorAccessService;
    private final SpriteReferences spriteReferences;
    private final SoundReferences soundReferences;
    private final List<StoryPhaseReferences> storyPhaseReferences;

    public ProjectService(
            ProjectRepository projectRepository,
            GameMapRepository gameMapRepository,
            TilesetRepository tilesetRepository,
            EditorAccessService editorAccessService,
            AssetStorageConfig storage,
            SpriteReferences spriteReferences,
            SoundReferences soundReferences,
            ObjectProvider<StoryPhaseReferences> storyPhaseReferences
    ) {
        this.storage = storage;
        this.spriteReferences = spriteReferences;
        this.soundReferences = soundReferences;
        this.storyPhaseReferences = storyPhaseReferences.stream().toList();
        this.projectRepository = projectRepository;
        this.gameMapRepository = gameMapRepository;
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
        project.setPlayerConfig(validateAndMapPlayerConfig(project, request.playerConfig()));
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
        project.setPlayerConfig(validateAndMapPlayerConfig(project, request));
        return EditorMapper.toProjectResponse(projectRepository.save(project));
    }

    /** Saves the player and the equipment together. The client must know the latest equipment. */
    @Transactional
    public ProjectResponse updatePlayerSetup(Long projectId, String username, PlayerSetupRequest request) {
        projectRepository.findAndLockById(projectId);
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        EquipmentData stored = project.getEquipment();
        if (request.equipment().revision() != stored.revision()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The equipment was changed elsewhere in the meantime.");
        }
        EquipmentData equipment = EquipmentValidation.normalize(request.equipment());
        spriteReferences.requireValid(project, EquipmentValidation.iconSpriteIds(equipment), EquipmentValidation.iconSpriteIds(stored));
        Set<String> storedSounds = EquipmentValidation.sounds(stored).stream()
                .flatMap(sounds -> sounds.values().stream()).collect(Collectors.toSet());
        EquipmentValidation.sounds(equipment).forEach(sounds -> soundReferences.requireValidCues(projectId, sounds, storedSounds));

        project.setEquipment(new EquipmentData(stored.revision() + 1, equipment.items(), equipment.actionSets()));
        project.setPlayerConfig(validateAndMapPlayerConfig(project, request.playerConfig()));
        return EditorMapper.toProjectResponse(projectRepository.save(project));
    }

    /** Changes only the HUD, see {@link #updateEntryPoint}. Null resets it to the built-in one. */
    @Transactional
    public ProjectResponse updateHudSettings(Long projectId, String username, HudSettingsData settings) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        if (settings != null) {
            settings.allIcons().forEach(icon -> EquipmentValidation.requireIcon(icon, "A HUD icon"));
            spriteReferences.requireValid(project, spriteIds(settings), spriteIds(project.getHudSettings()));
        }
        project.setHudSettings(settings);
        return EditorMapper.toProjectResponse(projectRepository.save(project));
    }

    private static Set<Long> spriteIds(HudSettingsData settings) {
        return settings == null ? Set.of() : settings.allIcons().map(Icon::spriteId).collect(Collectors.toSet());
    }

    /** Changes only the sounds, see {@link #updateEntryPoint}. */
    @Transactional
    public ProjectResponse updateSounds(Long projectId, String username, Map<String, String> sounds) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        soundReferences.requireValidCues(projectId, sounds, project.getSounds().values());
        project.setSounds(sounds);
        return EditorMapper.toProjectResponse(projectRepository.save(project));
    }

    /** Changes only the story phases. The client must know the latest ones, and a phase that is in use stays. */
    @Transactional
    public ProjectResponse updateStory(Long projectId, String username, StoryData request) {
        projectRepository.findAndLockById(projectId);
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        StoryData stored = project.getStory();
        if (request.revision() != stored.revision()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The story was changed elsewhere in the meantime.");
        }
        List<StoryData.Phase> phases = StoryValidation.normalize(request.phases());
        StoryValidation.requireSameOrder(stored, phases);
        Set<String> kept = StoryValidation.ids(phases);
        for (StoryData.Phase phase : stored.phases()) {
            if (!kept.contains(phase.id())) requireUnused(projectId, phase);
        }
        project.setStory(new StoryData(stored.revision() + 1, phases));
        return EditorMapper.toProjectResponse(projectRepository.save(project));
    }

    private void requireUnused(Long projectId, StoryData.Phase phase) {
        List<String> users = storyPhaseReferences.stream().flatMap(references -> references.usersOf(projectId, phase.id()).stream()).toList();
        UsageConflict.requireNoUser(users, "The phase \"%s\" is still used".formatted(phase.name()), "Change these places first.");
    }

    @Transactional
    public void deleteProject(Long projectId, String username) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        projectRepository.delete(project);
        AfterCommit.run(() -> deleteProjectFiles(projectId));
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
        return new EntryPointData(request.mapId(), x, y, request.facing());
    }

    private PlayerConfigData validateAndMapPlayerConfig(ProjectEntity project, PlayerConfigRequest request) {
        if (request == null) return null;
        TilesetEntity sprite = tilesetRepository.findById(request.spriteId())
                .filter(t -> t.getProject().getId().equals(project.getId()))
                .filter(t -> t.getAssetType() == AssetType.CHARACTER)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Sprite %d does not belong to this project or is not a character sprite.".formatted(request.spriteId())));
        LoadoutData stored = project.getPlayerConfig() == null ? null : project.getPlayerConfig().loadout();
        LoadoutData loadout = request.loadout() == null ? stored : request.loadout();
        if (loadout != null) {
            EquipmentValidation.validateLoadout(loadout, project.getEquipment());
            requireSpriteActions(loadout, stored, sprite);
        }
        return EditorMapper.toPlayerConfigData(request, loadout);
    }

    /** A binding that was already stored can be broken, for example after another sprite was chosen. */
    private static void requireSpriteActions(LoadoutData loadout, LoadoutData stored, TilesetEntity sprite) {
        Set<String> actionIds = SpriteActionData.fromMetadata(sprite.getMetadata()).stream()
                .map(SpriteActionData::id).collect(Collectors.toSet());
        List<Binding> known = stored == null || stored.actionBindings() == null ? List.of() : stored.actionBindings();
        for (Binding binding : loadout.actionBindings() == null ? List.<Binding>of() : loadout.actionBindings()) {
            if (!actionIds.contains(binding.spriteActionId()) && !known.contains(binding)) {
                throw new IllegalArgumentException("The sprite '%s' does not have the chosen animation.".formatted(sprite.getName()));
            }
        }
    }

    private String normalizeDescription(String value) {
        if (value == null) return null;
        String normalized = value.trim();
        return normalized.isBlank() ? null : normalized;
    }
}
