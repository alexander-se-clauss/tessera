package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.ComponentScan.Filter;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import tessera.tile.backend.editor.audio.AudioClipService;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.auth.UserAccountRepository;
import tessera.tile.backend.common.ApiExceptionHandler;
import tessera.tile.backend.common.NotFoundException;
import tessera.tile.backend.editor.tileset.TilesetDtos.AddTilesResponse;
import tessera.tile.backend.editor.tileset.TilesetDtos.AddedTileResponse;
import tessera.tile.backend.editor.tileset.TilesetDtos.MoveTileRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.SourceRegion;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileFrameRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileRegionRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetGroupRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;
import tessera.tile.backend.editor.EditorDtos.TilesetResponse;
import tessera.tile.backend.editor.EditorDtos.TilesetTileResponse;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.security.AssetCookie;
import tessera.tile.backend.security.JwtAuthenticationFilter;
import tessera.tile.backend.security.JwtService;
import tessera.tile.backend.security.SecurityConfig;

/** The HTTP contract of the tileset endpoints: paths, parameters, JSON and errors. Finds the controllers itself. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "spring.autoconfigure.exclude="
                + "org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration,"
                + "org.springframework.boot.hibernate.autoconfigure.HibernateJpaAutoConfiguration"
})
class TilesetApiTest {
    private static final String TILESET_JSON = "{\"id\":1,\"projectId\":7,\"name\":\"Sheet\",\"imageUrl\":\"/assets/a.png\","
            + "\"assetType\":\"environment\",\"type\":\"object\",\"tileWidth\":16,\"tileHeight\":8,\"columns\":4,\"rows\":3,"
            + "\"composedWidth\":256,\"composedHeight\":24,\"margin\":5,\"spacing\":6,\"sourceImportId\":null,"
            + "\"metadata\":{\"b\":1,\"a\":null},\"tileMap\":{\"1,0\":{},\"0,0\":{}},"
            + "\"tiles\":[{\"id\":2,\"extractedTileId\":3,\"index\":4,\"imageUrl\":\"/t.png\",\"metadata\":{}}],"
            + "\"groups\":[{\"id\":\"g\"}],\"createdAt\":\"2026-01-02T03:04:05Z\",\"updatedAt\":\"2026-01-02T03:04:06Z\"}";
    private static final String TILE_JSON = "{\"clientId\":\"a\",\"sourceX\":1,\"sourceY\":2,\"width\":3,\"height\":4,"
            + "\"blockedColors\":[\"#fff\"],\"deletedPixels\":[\"0,1\"],\"animated\":true,\"frameDuration\":90,"
            + "\"frames\":[{\"sourceX\":5,\"sourceY\":6,\"width\":7,\"height\":8,\"blockedColors\":null,"
            + "\"source\":{\"imageId\":9,\"x\":10,\"y\":11}}]}";
    private static final TileRegionRequest TILE = new TileRegionRequest("a", 1, 2, 3, 4, List.of("#fff"), List.of("0,1"), true, 90,
            List.of(new TileFrameRequest(5, 6, 7, 8, null, null, new SourceRegion(9L, 10, 11))), null);

    @Configuration
    @EnableAutoConfiguration
    @ComponentScan(basePackages = "tessera.tile.backend.editor", useDefaultFilters = false,
            includeFilters = @Filter(RestController.class))
    @Import({ApiExceptionHandler.class, SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class, AssetCookie.class})
    static class TestApplication {
    }

    @Value("${local.server.port}") private int port;
    @Autowired private JwtService jwtService;
    @Autowired private RequestMappingHandlerMapping requestMappingHandlerMapping;
    @MockitoBean private UserAccountRepository userAccountRepository;
    @MockitoBean private ProjectService projectService;
    @MockitoBean private MapService mapService;
    @MockitoBean private MapGroupService mapGroupService;
    @MockitoBean private MapEventService mapEventService;
    @MockitoBean private ObjectTypeService objectTypeService;
    @MockitoBean private EnemyTypeService enemyTypeService;
    @MockitoBean private TilesetService tilesets;
    @MockitoBean private AssetAccessService assetAccessService;
    @MockitoBean private AssetImportService assetImportService;
    @MockitoBean private SourceImageService sourceImageService;
    @MockitoBean private AudioClipService audioClipService;

    private static TilesetResponse tileset() {
        Map<String, Object> metadata = new LinkedHashMap<>();
        metadata.put("b", 1);
        metadata.put("a", null);
        Map<String, Object> tileMap = new LinkedHashMap<>();
        tileMap.put("1,0", Map.of());
        tileMap.put("0,0", Map.of());
        return new TilesetResponse(1L, 7L, "Sheet", "/assets/a.png", AssetType.ENVIRONMENT, "object", 16, 8, 4, 3, 256, 24, 5, 6,
                null, metadata, tileMap, List.of(new TilesetTileResponse(2L, 3L, 4, "/t.png", Map.of())),
                List.of(Map.of("id", "g")), Instant.parse("2026-01-02T03:04:05Z"), Instant.parse("2026-01-02T03:04:06Z"));
    }

    @Test
    void theEditorHasExactlyTheseRoutes() {
        var routes = requestMappingHandlerMapping.getHandlerMethods().keySet().stream()
                .filter(mapping -> mapping.getPatternValues().stream().anyMatch(path -> path.startsWith("/api")))
                .map(mapping -> mapping.getMethodsCondition().getMethods() + " " + String.join(",", mapping.getPatternValues())
                        + (mapping.getConsumesCondition().isEmpty() ? "" : " " + mapping.getConsumesCondition()))
                .toList();
        assertThat(routes).containsExactlyInAnyOrder(
                "[GET] /api/projects", "[POST] /api/projects",
                "[GET] /api/projects/{projectId}/audio-clips",
                "[POST] /api/projects/{projectId}/audio-clips [multipart/form-data]",
                "[PUT] /api/audio-clips/{clipId}", "[DELETE] /api/audio-clips/{clipId}",
                "[GET] /api/projects/{projectId}", "[PUT] /api/projects/{projectId}", "[DELETE] /api/projects/{projectId}",
                "[PUT] /api/projects/{projectId}/entry-point", "[DELETE] /api/projects/{projectId}/entry-point",
                "[PUT] /api/projects/{projectId}/player-config",
                "[PUT] /api/projects/{projectId}/player-setup",
                "[PUT] /api/projects/{projectId}/hud-settings", "[DELETE] /api/projects/{projectId}/hud-settings",
                "[PUT] /api/projects/{projectId}/sounds",
                "[PUT] /api/projects/{projectId}/story",
                "[GET] /api/projects/{projectId}/maps", "[POST] /api/projects/{projectId}/maps",
                "[GET] /api/maps/{mapId}", "[PUT] /api/maps/{mapId}", "[DELETE] /api/maps/{mapId}",
                "[PUT] /api/maps/{mapId}/group", "[PUT] /api/maps/{mapId}/music", "[PUT] /api/maps/{mapId}/fight-music", "[PUT] /api/map-groups/{groupId}/music",
                "[GET] /api/projects/{projectId}/map-groups", "[POST] /api/projects/{projectId}/map-groups",
                "[GET] /api/map-groups/{groupId}", "[PUT] /api/map-groups/{groupId}", "[DELETE] /api/map-groups/{groupId}",
                "[GET] /api/map-groups/{groupId}/neighbors",
                "[GET] /api/projects/{projectId}/tilesets", "[POST] /api/projects/{projectId}/tilesets",
                "[GET] /api/tilesets/{tilesetId}", "[PUT] /api/tilesets/{tilesetId}", "[DELETE] /api/tilesets/{tilesetId}",
                "[POST] /api/tilesets/{tilesetId}/tiles [multipart/form-data]",
                "[DELETE] /api/tilesets/{tilesetId}/tiles/{col}/{row}",
                "[PUT] /api/tilesets/{tilesetId}/tiles/{col}/{row} [multipart/form-data]",
                "[PUT] /api/tilesets/{tilesetId}/groups", "[POST] /api/tilesets/{tilesetId}/groups",
                "[PUT] /api/tilesets/{tilesetId}/groups/{groupId}", "[DELETE] /api/tilesets/{tilesetId}/groups/{groupId}",
                "[POST] /api/tilesets/{tilesetId}/groups/{groupId}/tiles [multipart/form-data]",
                "[DELETE] /api/tilesets/{tilesetId}/groups/{groupId}/tiles/{col}/{row}",
                "[POST] /api/tilesets/{tilesetId}/groups/{groupId}/tiles/{col}/{row}/move",
                "[GET] /api/maps/{mapId}/events", "[POST] /api/maps/{mapId}/events",
                "[PUT] /api/events/{eventId}", "[DELETE] /api/events/{eventId}",
                "[GET] /api/projects/{projectId}/object-types", "[POST] /api/projects/{projectId}/object-types",
                "[GET] /api/object-types/{id}", "[PUT] /api/object-types/{id}", "[DELETE] /api/object-types/{id}",
                "[GET] /api/projects/{projectId}/enemy-types", "[POST] /api/projects/{projectId}/enemy-types",
                "[GET] /api/enemy-types/{id}", "[PUT] /api/enemy-types/{id}", "[DELETE] /api/enemy-types/{id}",
                "[GET] /api/projects/{projectId}/source-images",
                "[POST] /api/projects/{projectId}/source-images [multipart/form-data]",
                "[POST] /api/projects/{projectId}/asset-imports [multipart/form-data]",
                "[GET] /api/asset-imports/{importId}", "[POST] /api/asset-imports/{importId}/save-as-tileset");
    }

    @Test
    void readsAndWritesTilesets() throws Exception {
        String body = "{\"name\":\"Sheet\",\"imageUrl\":\"/a\",\"assetType\":\"character\",\"type\":\"object\",\"tileWidth\":1,"
                + "\"tileHeight\":2,\"columns\":3,\"rows\":4,\"margin\":0,\"spacing\":5,\"metadata\":{\"a\":1},\"unknown\":true}";
        var request = new TilesetRequest("Sheet", "/a", AssetType.CHARACTER, "object", 1, 2, 3, 4, 0, 5, Map.of("a", 1));
        when(tilesets.listTilesets(7L, "alex")).thenReturn(List.of(tileset()));
        when(tilesets.getTileset(1L, "alex")).thenReturn(tileset());
        when(tilesets.createTileset(7L, "alex", request)).thenReturn(tileset());
        when(tilesets.updateTileset(1L, "alex", request)).thenReturn(tileset());

        assertResponse(json("GET", "/api/projects/7/tilesets", null), 200, "[" + TILESET_JSON + "]");
        assertResponse(json("GET", "/api/tilesets/1", null), 200, TILESET_JSON);
        assertResponse(json("POST", "/api/projects/7/tilesets", body), 201, TILESET_JSON);
        assertResponse(json("PUT", "/api/tilesets/1", body), 200, TILESET_JSON);
        assertResponse(json("DELETE", "/api/tilesets/1", null), 204, "");
        verify(tilesets).deleteTileset(1L, "alex");
    }

    @Test
    void changesTiles() throws Exception {
        when(tilesets.addTiles(eq(1L), eq("alex"), isNull(), eq(List.of(TILE)))).thenReturn(new AddTilesResponse(
                1L, "/new.png", List.of(new AddedTileResponse("a", 2, 3, List.of(Map.of("col", 2)))), 32, 2));
        when(tilesets.restitchTile(eq(1L), eq(2), eq(3), eq("alex"),
                argThat(file -> "a.png".equals(file.getOriginalFilename()) && file.getSize() == 3), eq(TILE))).thenReturn(tileset());
        when(tilesets.removeTile(1L, 2, 3, "alex")).thenReturn(tileset());

        assertResponse(multipart("POST", "/api/tilesets/1/tiles", "tiles", "[" + TILE_JSON + "]", false), 200,
                "{\"tilesetId\":1,\"composedImageUrl\":\"/new.png\",\"addedTiles\":[{\"clientId\":\"a\",\"col\":2,\"row\":3,"
                        + "\"frameSlots\":[{\"col\":2}]}],\"newComposedHeight\":32,\"newRows\":2}");
        assertResponse(multipart("PUT", "/api/tilesets/1/tiles/2/3", "tile", TILE_JSON, true), 200, TILESET_JSON);
        assertResponse(json("DELETE", "/api/tilesets/1/tiles/2/3", null), 200, TILESET_JSON);
    }

    @Test
    void changesGroups() throws Exception {
        String body = "{\"name\":\"G\",\"width\":1,\"height\":2,\"type\":\"wall\",\"orderIndex\":3,\"metadata\":{\"a\":1}}";
        var request = new TilesetGroupRequest("G", 1, 2, "wall", 3, Map.of("a", 1));
        when(tilesets.updateTilesetGroups(1L, "alex", List.of(Map.of("id", "g", "n", 1)))).thenReturn(tileset());
        when(tilesets.createTilesetGroup(1L, "alex", request)).thenReturn(tileset());
        when(tilesets.updateTilesetGroup(1L, "g h", "alex", request)).thenReturn(tileset());
        when(tilesets.deleteTilesetGroup(1L, "g", "alex")).thenReturn(tileset());
        when(tilesets.assignTileToTilesetGroup(eq(1L), eq("g"), eq("alex"), isNull(), eq(TILE))).thenReturn(tileset());
        when(tilesets.removeTileFromTilesetGroup(1L, "g", 2, 3, "alex")).thenReturn(tileset());
        when(tilesets.moveTileToTilesetGroup(1L, "g", 2, 3, "alex", new MoveTileRequest(4L, "h", true))).thenReturn(tileset());

        assertResponse(json("PUT", "/api/tilesets/1/groups", "[{\"id\":\"g\",\"n\":1}]"), 200, TILESET_JSON);
        assertResponse(json("POST", "/api/tilesets/1/groups", body), 201, TILESET_JSON);
        assertResponse(json("PUT", "/api/tilesets/1/groups/g%20h", body), 200, TILESET_JSON);
        assertResponse(json("DELETE", "/api/tilesets/1/groups/g", null), 200, TILESET_JSON);
        assertResponse(multipart("POST", "/api/tilesets/1/groups/g/tiles", "tile", TILE_JSON, false), 200, TILESET_JSON);
        assertResponse(json("DELETE", "/api/tilesets/1/groups/g/tiles/2/3", null), 200, TILESET_JSON);
        assertResponse(json("POST", "/api/tilesets/1/groups/g/tiles/2/3/move",
                "{\"targetTilesetId\":4,\"targetGroupId\":\"h\",\"duplicate\":true,\"unknown\":1}"), 200, TILESET_JSON);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "'name':' '|Tileset name is required.",
        "'tileWidth':0|Tileset tileWidth must be at least 1.",
        "'tileWidth':257|Tileset tileWidth must be at most 256.",
        "'tileHeight':0|Tileset tileHeight must be at least 1.",
        "'tileHeight':257|Tileset tileHeight must be at most 256.",
        "'columns':0|Tileset columns must be at least 1.",
        "'columns':513|Tileset columns must be at most 512.",
        "'rows':0|Tileset rows must be at least 1.",
        "'rows':513|Tileset rows must be at most 512.",
        "'margin':-1|Tileset margin must be at least 0.",
        "'spacing':-1|Tileset spacing must be at least 0."
    }, quoteCharacter = '`')
    void validatesTilesets(String field, String message) throws Exception {
        String body = ("{" + (field.startsWith("'name'") ? "" : "'name':'Sheet',") + field + "}").replace('\'', '"');
        assertError(json("POST", "/api/projects/7/tilesets", body), 400, message);
        assertError(json("PUT", "/api/tilesets/1", body), 400, message);
        verifyNoInteractions(tilesets);
    }

    @Test
    void validatesTheLengthOfTexts() throws Exception {
        assertError(json("POST", "/api/projects/7/tilesets", "{\"name\":\"" + "a".repeat(121) + "\"}"),
                400, "Tileset name must be at most 120 characters.");
        assertError(json("PUT", "/api/tilesets/1", "{\"name\":\"a\",\"imageUrl\":\"" + "a".repeat(10_000_001) + "\"}"),
                400, "Tileset imageUrl is too large.");
        verifyNoInteractions(tilesets);
    }

    @Test
    void rejectsRequestsThatDoNotFit() throws Exception {
        String unknownField = TILE_JSON.replace("\"clientId\"", "\"client\"");
        assertError(multipart("PUT", "/api/tilesets/1/tiles/0/0", "tile", unknownField, true), 400, "Malformed request body.");
        assertError(json("POST", "/api/tilesets/1/groups", "{"), 400, "Malformed request body.");
        assertError(json("POST", "/api/tilesets/1/groups/g/tiles/0/0/move", "[]"), 400, "Malformed request body.");
        assertThat(multipart("POST", "/api/tilesets/1/tiles", "tile", "[]", true).statusCode()).isEqualTo(400);
        assertThat(multipart("PUT", "/api/tilesets/1/tiles/0/0", "tiles", TILE_JSON, true).statusCode()).isEqualTo(400);
        assertThat(json("DELETE", "/api/tilesets/1/tiles/a/0", null).statusCode()).isEqualTo(400);
        assertThat(json("POST", "/api/tilesets/1/tiles", "[]").statusCode()).isEqualTo(415);
        assertThat(json("POST", "/api/tilesets/1/groups/g/tiles", "{}").statusCode()).isEqualTo(415);
        verifyNoInteractions(tilesets);
    }

    @Test
    void reportsMissingAccess() throws Exception {
        when(tilesets.listTilesets(anyLong(), anyString())).thenThrow(new AccessDeniedException("internal"));
        when(tilesets.updateTilesetGroups(anyLong(), anyString(), any())).thenThrow(new AccessDeniedException("internal"));
        doThrow(new NotFoundException("Tileset not found.")).when(tilesets).deleteTileset(anyLong(), anyString());

        assertThat(json("GET", "/api/projects/7/tilesets", null).statusCode()).isEqualTo(403);
        assertThat(json("PUT", "/api/tilesets/1/groups", "[]").statusCode()).isEqualTo(403);
        assertError(json("DELETE", "/api/tilesets/1", null), 404, "Tileset not found.");
        assertError(send(HttpRequest.newBuilder(uri("/api/tilesets/1")).GET()), 401, "Unauthorized.");
        verify(tilesets).listTilesets(7L, "alex");
        verify(tilesets).updateTilesetGroups(1L, "alex", List.of());
    }

    private static void assertResponse(HttpResponse<String> response, int status, String body) {
        assertThat(response.statusCode()).isEqualTo(status);
        assertThat(response.body()).isEqualTo(body);
    }

    private static void assertError(HttpResponse<String> response, int status, String message) {
        assertResponse(response, status, "{\"message\":\"" + message + "\"}");
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }

    private HttpRequest.Builder authorized(String path) {
        return HttpRequest.newBuilder(uri(path)).header("Authorization", "Bearer " + jwtService.generateToken("alex", "USER"));
    }

    private HttpResponse<String> json(String method, String path, String body) throws Exception {
        return send(authorized(path).header("Content-Type", "application/json")
                .method(method, body == null ? BodyPublishers.noBody() : BodyPublishers.ofString(body)));
    }

    private HttpResponse<String> multipart(String method, String path, String field, String json, boolean image) throws Exception {
        String file = "--part\r\nContent-Disposition: form-data; name=\"sourceImage\"; filename=\"a.png\"\r\n"
                + "Content-Type: image/png\r\n\r\npng\r\n";
        String value = "--part\r\nContent-Disposition: form-data; name=\"" + field + "\"\r\n\r\n" + json + "\r\n--part--\r\n";
        return send(authorized(path).header("Content-Type", "multipart/form-data; boundary=part")
                .method(method, BodyPublishers.ofString((image ? file : "") + value)));
    }

    private static HttpResponse<String> send(HttpRequest.Builder request) throws Exception {
        try (HttpClient client = HttpClient.newHttpClient()) {
            return client.send(request.build(), BodyHandlers.ofString());
        }
    }
}
