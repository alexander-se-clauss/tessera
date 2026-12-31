package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.server.ResponseStatusException;
import tessera.tile.backend.auth.UserAccountRepository;
import tessera.tile.backend.common.NotFoundException;
import tessera.tile.backend.editor.MapDtos.MapResponse;
import tessera.tile.backend.editor.MapDtos.MapUpdateRequest;
import tessera.tile.backend.editor.audio.AudioClipService;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.security.JwtService;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Loading and saving a map over HTTP, with the JSON files in {@code contracts/map}. The frontend compares its types with
 * the same files in {@code mapContract.test.ts}. See "Contract with the frontend" in {@code docs/architecture/backend.md}.
 */
@SpringBootTest(classes = TilesetApiTest.TestApplication.class, webEnvironment = WebEnvironment.RANDOM_PORT, properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "spring.autoconfigure.exclude="
                + "org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration,"
                + "org.springframework.boot.hibernate.autoconfigure.HibernateJpaAutoConfiguration"
})
class MapContractTest {
    @Value("${local.server.port}") private int port;
    @Autowired private JwtService jwtService;
    @Autowired private JsonMapper json;
    @MockitoBean private UserAccountRepository userAccountRepository;
    @MockitoBean private ProjectService projectService;
    @MockitoBean private MapService maps;
    @MockitoBean private MapGroupService mapGroupService;
    @MockitoBean private MapEventService mapEventService;
    @MockitoBean private ObjectTypeService objectTypeService;
    @MockitoBean private EnemyTypeService enemyTypeService;
    @MockitoBean private TilesetService tilesets;
    @MockitoBean private AssetAccessService assetAccessService;
    @MockitoBean private SourceImageService sourceImageService;
    @MockitoBean private AudioClipService audioClipService;

    /** A field that the record does not have is lost here, and one that the file does not have is added. */
    @ParameterizedTest
    @ValueSource(strings = {"load", "load-minimal"})
    void answersWithTheMapOfTheContract(String name) throws Exception {
        JsonNode contract = contract(name);
        MapResponse map = json.treeToValue(contract, MapResponse.class);
        when(maps.getMap(1L, "alex")).thenReturn(map);
        when(maps.listMaps(2L, "alex")).thenReturn(List.of(map));
        when(maps.updateMap(eq(1L), eq("alex"), any())).thenReturn(map);

        assertAnswer(send("GET", "/api/maps/1", null), 200, contract);
        assertAnswer(send("GET", "/api/projects/2/maps", null), 200, json.createArrayNode().add(contract));
        assertAnswer(send("PUT", "/api/maps/1", contract("save")), 200, contract);
    }

    @Test
    void readsEveryFieldOfASavedMap() throws Exception {
        assertThat(written(save("save"))).isEqualTo(contract("save"));
    }

    @Test
    void readsMissingOptionalFieldsAsNull() throws Exception {
        ObjectNode expected = (ObjectNode) contract("save-minimal");
        ObjectNode enemy = (ObjectNode) expected.get("enemies").get(0);
        for (String field : List.of("triggerId", "music", "isBoss", "drops")) enemy.putNull(field);
        ((ObjectNode) expected.get("npcs").get(0)).putNull("messageId");
        assertThat(written(save("save-minimal"))).isEqualTo(expected);
    }

    @ParameterizedTest
    @CsvSource({
        "name, Map name is required.", "layers, Map layers are required.", "objects, Map objects are required.",
        "enemies, Map enemies are required.", "npcs, Map npcs are required.", "phases, Map phases are required.",
        "version, Map version is required.", "width, Malformed request body.", "height, Malformed request body.",
        "tileWidth, Malformed request body.", "tileHeight, Malformed request body."
    })
    void requiresAFieldOfASavedMap(String field, String message) throws Exception {
        ObjectNode body = (ObjectNode) contract("save");
        body.remove(field);
        assertError(send("PUT", "/api/maps/1", body), 400, message);
        verifyNoInteractions(maps);
    }

    @Test
    void reportsMissingAccessAndConflicts() throws Exception {
        when(maps.getMap(anyLong(), anyString())).thenThrow(new AccessDeniedException("internal"));
        assertThat(send("GET", "/api/maps/1", null).statusCode()).isEqualTo(403);
        verify(maps).getMap(1L, "alex");

        when(maps.updateMap(anyLong(), anyString(), any()))
                .thenThrow(new AccessDeniedException("internal"))
                .thenThrow(new NotFoundException("Map not found."))
                .thenThrow(new ResponseStatusException(HttpStatus.CONFLICT, "The map was changed elsewhere."));
        assertThat(send("PUT", "/api/maps/1", contract("save")).statusCode()).isEqualTo(403);
        assertError(send("PUT", "/api/maps/1", contract("save")), 404, "Map not found.");
        assertError(send("PUT", "/api/maps/1", contract("save")), 409, "The map was changed elsewhere.");
    }

    @Test
    void needsAToken() throws Exception {
        for (String method : List.of("GET", "PUT")) {
            assertError(exchange(HttpRequest.newBuilder(uri("/api/maps/1")).method(method, BodyPublishers.noBody())), 401, "Unauthorized.");
        }
        verifyNoInteractions(maps);
    }

    private MapUpdateRequest save(String name) throws Exception {
        assertThat(send("PUT", "/api/maps/1", contract(name)).statusCode()).isEqualTo(200);
        ArgumentCaptor<MapUpdateRequest> request = ArgumentCaptor.forClass(MapUpdateRequest.class);
        verify(maps).updateMap(eq(1L), eq("alex"), request.capture());
        return request.getValue();
    }

    /** Through text, because nodes in memory distinguish between int and long. */
    private JsonNode written(MapUpdateRequest request) {
        return json.readTree(json.writeValueAsString(request));
    }

    private JsonNode contract(String name) throws Exception {
        try (InputStream file = getClass().getResourceAsStream("/contracts/map/" + name + ".json")) {
            return json.readTree(file);
        }
    }

    private void assertAnswer(HttpResponse<String> response, int status, JsonNode body) {
        assertThat(response.statusCode()).isEqualTo(status);
        assertThat(json.readTree(response.body())).isEqualTo(body);
    }

    private void assertError(HttpResponse<String> response, int status, String message) {
        assertAnswer(response, status, json.createObjectNode().put("message", message));
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }

    private HttpResponse<String> send(String method, String path, JsonNode body) throws Exception {
        return exchange(HttpRequest.newBuilder(uri(path))
                .header("Authorization", "Bearer " + jwtService.generateToken("alex", "USER"))
                .header("Content-Type", "application/json")
                .method(method, body == null ? BodyPublishers.noBody() : BodyPublishers.ofString(body.toString())));
    }

    private static HttpResponse<String> exchange(HttpRequest.Builder request) throws Exception {
        try (HttpClient client = HttpClient.newHttpClient()) {
            return client.send(request.build(), BodyHandlers.ofString());
        }
    }
}
