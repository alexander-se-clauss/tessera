package tessera.tile.backend.editor;

import tessera.tile.backend.editor.EditorDtos.AssignMapToGroupRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyTypeRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyTypeResponse;
import tessera.tile.backend.editor.EditorDtos.EntryPointRequest;
import tessera.tile.backend.editor.EditorDtos.EventRequest;
import tessera.tile.backend.editor.EditorDtos.EventResponse;
import tessera.tile.backend.editor.EditorDtos.GroupNeighborsResponse;
import tessera.tile.backend.editor.EditorDtos.MapCreateRequest;
import tessera.tile.backend.editor.EditorDtos.MapGroupRequest;
import tessera.tile.backend.editor.EditorDtos.MapGroupResponse;
import tessera.tile.backend.editor.EditorDtos.MapResponse;
import tessera.tile.backend.editor.EditorDtos.MapUpdateRequest;
import tessera.tile.backend.editor.EditorDtos.MusicRequest;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeRequest;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeResponse;
import tessera.tile.backend.editor.EditorDtos.PlayerConfigRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerSetupRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectResponse;
import tessera.tile.backend.editor.EditorDtos.SaveTilesetRequest;
import tessera.tile.backend.editor.EditorDtos.TilesetResponse;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.HudSettingsData;
import tessera.tile.backend.editor.model.StoryData;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
public class EditorController {

    private final ProjectService projectService;
    private final MapService mapService;
    private final MapGroupService mapGroupService;
    private final MapEventService mapEventService;
    private final ObjectTypeService objectTypeService;
    private final EnemyTypeService enemyTypeService;
    private final AssetImportService assetImportService;
    private final SourceImageService sourceImageService;

    public EditorController(
            ProjectService projectService,
            MapService mapService,
            MapGroupService mapGroupService,
            MapEventService mapEventService,
            ObjectTypeService objectTypeService,
            EnemyTypeService enemyTypeService,
            AssetImportService assetImportService,
            SourceImageService sourceImageService
    ) {
        this.projectService = projectService;
        this.mapService = mapService;
        this.mapGroupService = mapGroupService;
        this.mapEventService = mapEventService;
        this.objectTypeService = objectTypeService;
        this.enemyTypeService = enemyTypeService;
        this.assetImportService = assetImportService;
        this.sourceImageService = sourceImageService;
    }

    // ── Projects ─────────────────────────────────────────────────────────────

    @GetMapping("/projects")
    public List<ProjectResponse> listProjects(Principal principal) {
        return projectService.listProjects(principal.getName());
    }

    @PostMapping("/projects")
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectResponse createProject(Principal principal, @Valid @RequestBody ProjectRequest request) {
        return projectService.createProject(principal.getName(), request);
    }

    @GetMapping("/projects/{projectId}")
    public ProjectResponse getProject(@PathVariable Long projectId, Principal principal) {
        return projectService.getProject(projectId, principal.getName());
    }

    @PutMapping("/projects/{projectId}")
    public ProjectResponse updateProject(
            @PathVariable Long projectId, Principal principal, @Valid @RequestBody ProjectRequest request) {
        return projectService.updateProject(projectId, principal.getName(), request);
    }

    @PutMapping("/projects/{projectId}/entry-point")
    public ProjectResponse updateEntryPoint(
            @PathVariable Long projectId, Principal principal, @Valid @RequestBody EntryPointRequest request) {
        return projectService.updateEntryPoint(projectId, principal.getName(), request);
    }

    @DeleteMapping("/projects/{projectId}/entry-point")
    public ProjectResponse clearEntryPoint(@PathVariable Long projectId, Principal principal) {
        return projectService.updateEntryPoint(projectId, principal.getName(), null);
    }

    @PutMapping("/projects/{projectId}/player-config")
    public ProjectResponse updatePlayerConfig(
            @PathVariable Long projectId, Principal principal, @Valid @RequestBody PlayerConfigRequest request) {
        return projectService.updatePlayerConfig(projectId, principal.getName(), request);
    }

    @PutMapping("/projects/{projectId}/player-setup")
    public ProjectResponse updatePlayerSetup(
            @PathVariable Long projectId, Principal principal, @Valid @RequestBody PlayerSetupRequest request) {
        return projectService.updatePlayerSetup(projectId, principal.getName(), request);
    }

    @PutMapping("/projects/{projectId}/hud-settings")
    public ProjectResponse updateHudSettings(
            @PathVariable Long projectId, Principal principal, @RequestBody HudSettingsData request) {
        return projectService.updateHudSettings(projectId, principal.getName(), request);
    }

    @DeleteMapping("/projects/{projectId}/hud-settings")
    public ProjectResponse resetHudSettings(@PathVariable Long projectId, Principal principal) {
        return projectService.updateHudSettings(projectId, principal.getName(), null);
    }

    /** Replaces all cues. */
    @PutMapping("/projects/{projectId}/sounds")
    public ProjectResponse updateSounds(
            @PathVariable Long projectId, Principal principal, @RequestBody Map<String, String> request) {
        return projectService.updateSounds(projectId, principal.getName(), request);
    }

    /** Replaces all story phases. */
    @PutMapping("/projects/{projectId}/story")
    public ProjectResponse updateStory(
            @PathVariable Long projectId, Principal principal, @RequestBody StoryData request) {
        return projectService.updateStory(projectId, principal.getName(), request);
    }

    @DeleteMapping("/projects/{projectId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteProject(@PathVariable Long projectId, Principal principal) {
        projectService.deleteProject(projectId, principal.getName());
    }

    // ── Maps ─────────────────────────────────────────────────────────────────

    @GetMapping("/projects/{projectId}/maps")
    public List<MapResponse> listMaps(@PathVariable Long projectId, Principal principal) {
        return mapService.listMaps(projectId, principal.getName());
    }

    @PostMapping("/projects/{projectId}/maps")
    @ResponseStatus(HttpStatus.CREATED)
    public MapResponse createMap(
            @PathVariable Long projectId, Principal principal, @Valid @RequestBody MapCreateRequest request) {
        return mapService.createMap(projectId, principal.getName(), request);
    }

    @GetMapping("/maps/{mapId}")
    public MapResponse getMap(@PathVariable Long mapId, Principal principal) {
        return mapService.getMap(mapId, principal.getName());
    }

    @PutMapping("/maps/{mapId}")
    public MapResponse updateMap(
            @PathVariable Long mapId, Principal principal, @Valid @RequestBody MapUpdateRequest request) {
        return mapService.updateMap(mapId, principal.getName(), request);
    }

    @DeleteMapping("/maps/{mapId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMap(@PathVariable Long mapId, Principal principal) {
        mapService.deleteMap(mapId, principal.getName());
    }

    @PutMapping("/maps/{mapId}/group")
    public MapResponse assignMapToGroup(
            @PathVariable Long mapId, Principal principal, @Valid @RequestBody AssignMapToGroupRequest request) {
        return mapGroupService.assignMapToGroup(mapId, principal.getName(), request);
    }

    @PutMapping("/maps/{mapId}/music")
    public MapResponse updateMapMusic(@PathVariable Long mapId, Principal principal, @RequestBody MusicRequest request) {
        return mapService.updateMapMusic(mapId, principal.getName(), request.music());
    }

    @PutMapping("/maps/{mapId}/fight-music")
    public MapResponse updateMapFightMusic(@PathVariable Long mapId, Principal principal, @RequestBody MusicRequest request) {
        return mapService.updateMapFightMusic(mapId, principal.getName(), request.music());
    }

    // ── Map groups ────────────────────────────────────────────────────────────

    @GetMapping("/projects/{projectId}/map-groups")
    public List<MapGroupResponse> listMapGroups(@PathVariable Long projectId, Principal principal) {
        return mapGroupService.listMapGroups(projectId, principal.getName());
    }

    @PostMapping("/projects/{projectId}/map-groups")
    @ResponseStatus(HttpStatus.CREATED)
    public MapGroupResponse createMapGroup(
            @PathVariable Long projectId, Principal principal, @Valid @RequestBody MapGroupRequest request) {
        return mapGroupService.createMapGroup(projectId, principal.getName(), request);
    }

    @GetMapping("/map-groups/{groupId}")
    public MapGroupResponse getMapGroup(@PathVariable Long groupId, Principal principal) {
        return mapGroupService.getMapGroup(groupId, principal.getName());
    }

    @PutMapping("/map-groups/{groupId}")
    public MapGroupResponse updateMapGroup(
            @PathVariable Long groupId, Principal principal, @Valid @RequestBody MapGroupRequest request) {
        return mapGroupService.updateMapGroup(groupId, principal.getName(), request);
    }

    @PutMapping("/map-groups/{groupId}/music")
    public MapGroupResponse updateGroupMusic(@PathVariable Long groupId, Principal principal, @RequestBody MusicRequest request) {
        return mapGroupService.updateGroupMusic(groupId, principal.getName(), request.music());
    }

    @DeleteMapping("/map-groups/{groupId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMapGroup(@PathVariable Long groupId, Principal principal) {
        mapGroupService.deleteMapGroup(groupId, principal.getName());
    }

    @GetMapping("/map-groups/{groupId}/neighbors")
    public GroupNeighborsResponse getGroupNeighbors(
            @PathVariable Long groupId,
            @RequestParam int col,
            @RequestParam int row,
            Principal principal) {
        return mapGroupService.getGroupNeighbors(groupId, principal.getName(), col, row);
    }

    // ── Events ────────────────────────────────────────────────────────────────

    @GetMapping("/maps/{mapId}/events")
    public List<EventResponse> listEvents(@PathVariable Long mapId, Principal principal) {
        return mapEventService.listEvents(mapId, principal.getName());
    }

    @PostMapping("/maps/{mapId}/events")
    @ResponseStatus(HttpStatus.CREATED)
    public EventResponse createEvent(
            @PathVariable Long mapId, Principal principal, @Valid @RequestBody EventRequest request) {
        return mapEventService.createEvent(mapId, principal.getName(), request);
    }

    @PutMapping("/events/{eventId}")
    public EventResponse updateEvent(
            @PathVariable Long eventId, Principal principal, @Valid @RequestBody EventRequest request) {
        return mapEventService.updateEvent(eventId, principal.getName(), request);
    }

    @DeleteMapping("/events/{eventId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteEvent(@PathVariable Long eventId, Principal principal) {
        mapEventService.deleteEvent(eventId, principal.getName());
    }

    // ── Object types ─────────────────────────────────────────────────────────

    @GetMapping("/projects/{projectId}/object-types")
    public List<ObjectTypeResponse> listObjectTypes(
            @PathVariable Long projectId,
            @RequestParam(required = false) Long tilesetId,
            Principal principal) {
        return objectTypeService.listObjectTypes(projectId, tilesetId, principal.getName());
    }

    @PostMapping("/projects/{projectId}/object-types")
    @ResponseStatus(HttpStatus.CREATED)
    public ObjectTypeResponse createObjectType(
            @PathVariable Long projectId, Principal principal, @Valid @RequestBody ObjectTypeRequest request) {
        return objectTypeService.createObjectType(projectId, principal.getName(), request);
    }

    @GetMapping("/object-types/{id}")
    public ObjectTypeResponse getObjectType(@PathVariable UUID id, Principal principal) {
        return objectTypeService.getObjectType(id, principal.getName());
    }

    @PutMapping("/object-types/{id}")
    public ObjectTypeResponse updateObjectType(
            @PathVariable UUID id, Principal principal, @Valid @RequestBody ObjectTypeRequest request) {
        return objectTypeService.updateObjectType(id, principal.getName(), request);
    }

    @DeleteMapping("/object-types/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteObjectType(@PathVariable UUID id, Principal principal) {
        objectTypeService.deleteObjectType(id, principal.getName());
    }

    // ── Enemy types ───────────────────────────────────────────────────────────

    @GetMapping("/projects/{projectId}/enemy-types")
    public List<EnemyTypeResponse> listEnemyTypes(@PathVariable Long projectId, Principal principal) {
        return enemyTypeService.listEnemyTypes(projectId, principal.getName());
    }

    @PostMapping("/projects/{projectId}/enemy-types")
    @ResponseStatus(HttpStatus.CREATED)
    public EnemyTypeResponse createEnemyType(
            @PathVariable Long projectId, Principal principal, @Valid @RequestBody EnemyTypeRequest request) {
        return enemyTypeService.createEnemyType(projectId, principal.getName(), request);
    }

    @GetMapping("/enemy-types/{id}")
    public EnemyTypeResponse getEnemyType(@PathVariable UUID id, Principal principal) {
        return enemyTypeService.getEnemyType(id, principal.getName());
    }

    @PutMapping("/enemy-types/{id}")
    public EnemyTypeResponse updateEnemyType(
            @PathVariable UUID id, Principal principal, @Valid @RequestBody EnemyTypeRequest request) {
        return enemyTypeService.updateEnemyType(id, principal.getName(), request);
    }

    @DeleteMapping("/enemy-types/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteEnemyType(@PathVariable UUID id, Principal principal) {
        enemyTypeService.deleteEnemyType(id, principal.getName());
    }

    // ── Source images ─────────────────────────────────────────────────────────

    @GetMapping("/projects/{projectId}/source-images")
    public List<EditorDtos.SourceImageResponse> listSourceImages(@PathVariable Long projectId, Principal principal) {
        return sourceImageService.listSourceImages(projectId, principal.getName());
    }

    /** Returns the stored image if the project has the same file already. */
    @PostMapping(value = "/projects/{projectId}/source-images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public EditorDtos.SourceImageResponse storeSourceImage(
            @PathVariable Long projectId, Principal principal, @RequestParam("file") MultipartFile file) {
        return sourceImageService.storeSourceImage(projectId, principal.getName(), file);
    }

    // ── Asset imports ─────────────────────────────────────────────────────────

    @PostMapping(path = "/projects/{projectId}/asset-imports", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public EditorDtos.AssetImportResponse createAssetImport(
            @PathVariable Long projectId,
            Principal principal,
            @RequestParam String name,
            @RequestParam String assetType,
            @RequestParam("file") MultipartFile file
    ) {
        return assetImportService.createImport(
                projectId,
                principal.getName(),
                name,
                AssetType.fromValue(assetType),
                file
        );
    }

    @GetMapping("/asset-imports/{importId}")
    public EditorDtos.AssetImportResponse getAssetImport(
            @PathVariable Long importId,
            Principal principal
    ) {
        return assetImportService.getImport(importId, principal.getName());
    }

    @PostMapping("/asset-imports/{importId}/save-as-tileset")
    public TilesetResponse saveAssetImportAsTileset(
            @PathVariable Long importId,
            Principal principal,
            @Valid @RequestBody SaveTilesetRequest request
    ) {
        return assetImportService.saveImportAsTileset(importId, principal.getName(), request);
    }
}
