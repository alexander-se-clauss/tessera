package tessera.tile.backend.editor.tileset;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.Objects;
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
import tessera.tile.backend.editor.EditorDtos.TilesetResponse;
import tessera.tile.backend.editor.TilesetService;
import tessera.tile.backend.editor.tileset.TilesetDtos.AddTilesResponse;
import tessera.tile.backend.editor.tileset.TilesetDtos.MoveTileRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileRegionRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetGroupRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;

@RestController
@RequestMapping("/api")
public class TilesetController {
    private static final ObjectMapper OBJECT_MAPPER = JsonMapper.builder().findAndAddModules().build();
    private static final TypeReference<TileRegionRequest> TILE_REGION = new TypeReference<>() {};
    private static final TypeReference<List<TileRegionRequest>> TILE_REGION_LIST = new TypeReference<>() {};
    private static final TypeReference<List<Map<String, Object>>> GROUP_LIST = new TypeReference<>() {};

    private final TilesetService tilesetService;

    public TilesetController(TilesetService tilesetService) {
        this.tilesetService = tilesetService;
    }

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
