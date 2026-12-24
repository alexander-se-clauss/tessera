package tessera.tile.backend.editor;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import tessera.tile.backend.editor.EditorDtos.AddTilesResponse;
import tessera.tile.backend.editor.EditorDtos.AssignMapToGroupRequest;
import tessera.tile.backend.editor.EditorDtos.EntryPointRequest;
import tessera.tile.backend.editor.EditorDtos.EventRequest;
import tessera.tile.backend.editor.EditorDtos.EventResponse;
import tessera.tile.backend.editor.EditorDtos.GroupNeighborsResponse;
import tessera.tile.backend.editor.EditorDtos.MapCreateRequest;
import tessera.tile.backend.editor.EditorDtos.MapGroupRequest;
import tessera.tile.backend.editor.EditorDtos.MapGroupResponse;
import tessera.tile.backend.editor.EditorDtos.MapResponse;
import tessera.tile.backend.editor.EditorDtos.MapUpdateRequest;
import tessera.tile.backend.editor.EditorDtos.MoveTileRequest;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeRequest;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeResponse;
import tessera.tile.backend.editor.EditorDtos.PlayerConfigRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectResponse;
import tessera.tile.backend.editor.EditorDtos.SaveTilesetRequest;
import tessera.tile.backend.editor.EditorDtos.TilesetRequest;
import tessera.tile.backend.editor.EditorDtos.TilesetResponse;
import tessera.tile.backend.editor.EditorDtos.TilesetGroupRequest;
import tessera.tile.backend.editor.EditorDtos.TileRegionRequest;
import tessera.tile.backend.editor.model.AssetType;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.Objects;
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
    private static final ObjectMapper OBJECT_MAPPER = JsonMapper.builder().findAndAddModules().build();
    private static final TypeReference<TileRegionRequest> TILE_REGION = new TypeReference<>() {};
    private static final TypeReference<List<TileRegionRequest>> TILE_REGION_LIST = new TypeReference<>() {};
    private static final TypeReference<List<Map<String, Object>>> GROUP_LIST = new TypeReference<>() {};

    private final ProjectService projectService;
    private final MapService mapService;
    private final MapGroupService mapGroupService;
    private final MapEventService mapEventService;
    private final ObjectTypeService objectTypeService;
    private final TilesetService tilesetService;
    private final AssetImportService assetImportService;
    private final SourceImageService sourceImageService;

    public EditorController(
            ProjectService projectService,
            MapService mapService,
            MapGroupService mapGroupService,
            MapEventService mapEventService,
            ObjectTypeService objectTypeService,
            TilesetService tilesetService,
            AssetImportService assetImportService,
            SourceImageService sourceImageService
    ) {
        this.projectService = projectService;
        this.mapService = mapService;
        this.mapGroupService = mapGroupService;
        this.mapEventService = mapEventService;
        this.objectTypeService = objectTypeService;
        this.tilesetService = tilesetService;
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

    // ── Tilesets ──────────────────────────────────────────────────────────────

    @GetMapping("/projects/{projectId}/tilesets")
    public List<TilesetResponse> listTilesets(@PathVariable Long projectId, Principal principal) {
        return tilesetService.listTilesets(projectId, principal.getName());
    }

    @PostMapping("/projects/{projectId}/tilesets")
    @ResponseStatus(HttpStatus.CREATED)
    public TilesetResponse createTileset(
            @PathVariable Long projectId, Principal principal, @Valid @RequestBody TilesetRequest request) {
        return tilesetService.createTileset(projectId, principal.getName(), request);
    }

    @GetMapping("/tilesets/{tilesetId}")
    public TilesetResponse getTileset(@PathVariable Long tilesetId, Principal principal) {
        return tilesetService.getTileset(tilesetId, principal.getName());
    }

    @PutMapping("/tilesets/{tilesetId}")
    public TilesetResponse updateTileset(
            @PathVariable Long tilesetId, Principal principal, @Valid @RequestBody TilesetRequest request) {
        return tilesetService.updateTileset(tilesetId, principal.getName(), request);
    }

    @DeleteMapping("/tilesets/{tilesetId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteTileset(@PathVariable Long tilesetId, Principal principal) {
        tilesetService.deleteTileset(tilesetId, principal.getName());
    }

    @PostMapping(value = "/tilesets/{tilesetId}/tiles", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public AddTilesResponse addTiles(
            @PathVariable Long tilesetId,
            Principal principal,
            @RequestParam(value = "sourceImage", required = false) MultipartFile sourceImage,
            @RequestParam("tiles") String tiles
    ) {
        return tilesetService.addTiles(tilesetId, principal.getName(), sourceImage, parseJson(tiles, TILE_REGION_LIST));
    }

    @DeleteMapping("/tilesets/{tilesetId}/tiles/{col}/{row}")
    public TilesetResponse removeTile(@PathVariable Long tilesetId, @PathVariable int col, @PathVariable int row, Principal principal) {
        return tilesetService.removeTile(tilesetId, col, row, principal.getName());
    }

    @PutMapping(value = "/tilesets/{tilesetId}/tiles/{col}/{row}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public TilesetResponse restitchTile(
            @PathVariable Long tilesetId,
            @PathVariable int col,
            @PathVariable int row,
            Principal principal,
            @RequestParam(value = "sourceImage", required = false) MultipartFile sourceImage,
            @RequestParam("tile") String tile
    ) {
        return tilesetService.restitchTile(tilesetId, col, row, principal.getName(), sourceImage, parseJson(tile, TILE_REGION));
    }

    @PutMapping("/tilesets/{tilesetId}/groups")
    public TilesetResponse updateTilesetGroups(@PathVariable Long tilesetId, Principal principal, @RequestBody String body) {
        return tilesetService.updateTilesetGroups(tilesetId, principal.getName(), parseJson(body, GROUP_LIST));
    }

    @PostMapping("/tilesets/{tilesetId}/groups")
    @ResponseStatus(HttpStatus.CREATED)
    public TilesetResponse createTilesetGroup(@PathVariable Long tilesetId, Principal principal, @RequestBody TilesetGroupRequest request) {
        return tilesetService.createTilesetGroup(tilesetId, principal.getName(), request);
    }

    @PutMapping("/tilesets/{tilesetId}/groups/{groupId}")
    public TilesetResponse updateTilesetGroup(@PathVariable Long tilesetId, @PathVariable String groupId, Principal principal, @RequestBody TilesetGroupRequest request) {
        return tilesetService.updateTilesetGroup(tilesetId, groupId, principal.getName(), request);
    }

    @DeleteMapping("/tilesets/{tilesetId}/groups/{groupId}")
    public TilesetResponse deleteTilesetGroup(@PathVariable Long tilesetId, @PathVariable String groupId, Principal principal) {
        return tilesetService.deleteTilesetGroup(tilesetId, groupId, principal.getName());
    }

    @PostMapping(value = "/tilesets/{tilesetId}/groups/{groupId}/tiles", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public TilesetResponse assignTileToTilesetGroup(
            @PathVariable Long tilesetId,
            @PathVariable String groupId,
            Principal principal,
            @RequestParam(value = "sourceImage", required = false) MultipartFile sourceImage,
            @RequestParam("tile") String tile
    ) {
        return tilesetService.assignTileToTilesetGroup(tilesetId, groupId, principal.getName(), sourceImage, parseJson(tile, TILE_REGION));
    }

    @DeleteMapping("/tilesets/{tilesetId}/groups/{groupId}/tiles/{col}/{row}")
    public TilesetResponse removeTileFromTilesetGroup(@PathVariable Long tilesetId, @PathVariable String groupId, @PathVariable int col, @PathVariable int row, Principal principal) {
        return tilesetService.removeTileFromTilesetGroup(tilesetId, groupId, col, row, principal.getName());
    }

    @PostMapping("/tilesets/{tilesetId}/groups/{groupId}/tiles/{col}/{row}/move")
    public TilesetResponse moveTileToTilesetGroup(
            @PathVariable Long tilesetId,
            @PathVariable String groupId,
            @PathVariable int col,
            @PathVariable int row,
            Principal principal,
            @RequestBody MoveTileRequest request
    ) {
        return tilesetService.moveTileToTilesetGroup(tilesetId, groupId, col, row, principal.getName(), request);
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

    /** Reads JSON that Spring does not convert itself. {@code null} is rejected too, also inside a list. */
    private static <T> T parseJson(String json, TypeReference<T> type) {
        T value;
        try {
            value = OBJECT_MAPPER.readValue(json, type);
        } catch (JsonProcessingException exception) {
            throw new IllegalArgumentException("Malformed request body.", exception);
        }
        if (value == null || (value instanceof List<?> list && list.stream().anyMatch(Objects::isNull))) {
            throw new IllegalArgumentException("Malformed request body.");
        }
        return value;
    }
}
