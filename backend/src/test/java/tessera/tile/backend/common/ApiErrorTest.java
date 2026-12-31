package tessera.tile.backend.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tessera.tile.backend.auth.AuthController;
import tessera.tile.backend.auth.AuthDtos.AuthRequest;
import tessera.tile.backend.auth.AuthDtos.AuthResponse;
import tessera.tile.backend.auth.AuthService;
import tessera.tile.backend.auth.UserAccountRepository;
import tessera.tile.backend.editor.AssetAccessService;
import tessera.tile.backend.editor.MapEventService;
import tessera.tile.backend.editor.MapGroupService;
import tessera.tile.backend.editor.MapService;
import tessera.tile.backend.editor.EditorDtos.ProjectRequest;
import tessera.tile.backend.editor.EnemyTypeService;
import tessera.tile.backend.editor.ObjectTypeService;
import tessera.tile.backend.editor.ProjectService;
import tessera.tile.backend.editor.SourceImageService;
import tessera.tile.backend.editor.audio.AudioClipService;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.security.AssetCookie;
import tessera.tile.backend.security.JwtAuthenticationFilter;
import tessera.tile.backend.security.JwtService;
import tessera.tile.backend.security.SecurityConfig;

/** Sends requests over a real port, because MockMvc does not forward errors to {@code /error}. */
@ExtendWith(OutputCaptureExtension.class)
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "spring.autoconfigure.exclude="
                + "org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration,"
                + "org.springframework.boot.hibernate.autoconfigure.HibernateJpaAutoConfiguration"
})
class ApiErrorTest {
    private static final String TILE = "{\"clientId\":\"a\",\"sourceX\":16,\"sourceY\":0,\"width\":16,\"height\":16}";

    @Configuration
    @EnableAutoConfiguration
    @Import({ApiExceptionHandler.class, SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class,
            AssetCookie.class, AuthController.class})
    @ComponentScan(basePackages = "tessera.tile.backend.editor", useDefaultFilters = false,
            includeFilters = @ComponentScan.Filter(RestController.class))
    static class TestApplication {
    }

    @Value("${local.server.port}") private int port;
    @Autowired private JwtService jwtService;
    @MockitoBean private UserAccountRepository userAccountRepository;
    @MockitoBean private AuthService authService;
    @MockitoBean private ProjectService projectService;
    @MockitoBean private MapService mapService;
    @MockitoBean private MapGroupService mapGroupService;
    @MockitoBean private MapEventService mapEventService;
    @MockitoBean private ObjectTypeService objectTypeService;
    @MockitoBean private EnemyTypeService enemyTypeService;
    @MockitoBean private TilesetService tilesetService;
    @MockitoBean private AssetAccessService assetAccessService;
    @MockitoBean private SourceImageService sourceImageService;
    @MockitoBean private AudioClipService audioClipService;

    @ParameterizedTest
    @CsvSource({"POST,/api/projects/1/maps", "PUT,/api/maps/1"})
    void requiresAnObjectTypeOnMapWrites(String method, String path) throws Exception {
        var response = send(authorized(path)
                .header("Content-Type", "application/json")
                .method(method, BodyPublishers.ofString("""
                        {"name":"Town","width":5,"height":5,"tileWidth":16,"tileHeight":16,
                         "layers":[],"objects":[{"x":1,"y":2}],"enemies":[],"npcs":[],"phases":[],"version":0}
                        """)));

        assertError(response, 400, "Object type id is required.");
        verifyNoInteractions(mapService);
    }

    @ParameterizedTest
    @CsvSource(nullValues = "-", value = {"left, -", "north, Malformed request body."})
    void readsTheDirectionOfAnEnemy(String facing, String message) throws Exception {
        var response = send(authorized("/api/maps/1").header("Content-Type", "application/json")
                .PUT(BodyPublishers.ofString("""
                        {"name":"Town","width":5,"height":5,"tileWidth":16,"tileHeight":16,"layers":[],"objects":[],"npcs":[],"phases":[],"version":0,
                         "enemies":[{"enemyTypeId":"00000000-0000-0000-0000-000000000001","x":1,"y":2,"facing":"%s","returns":"never"}]}
                        """.formatted(facing))));

        if (message == null) assertThat(response.statusCode()).isEqualTo(200);
        else assertError(response, 400, message);
    }

    /** A retired or missing type must never be stored as another one. */
    @ParameterizedTest
    @CsvSource(quoteCharacter = '`', value = {
            "\"npc\", Malformed request body.", "\"door\", Malformed request body.", "\"item\", Malformed request body.",
            "\"teleport\", Malformed request body.", "\"script\", Malformed request body.", "\"custom\", Malformed request body.",
            "\"\", Malformed request body.", "3, Malformed request body.", "null, Event type is required."
    })
    void rejectsAnUnknownEventType(String type, String message) throws Exception {
        String body = "{\"name\":\"Gate\",\"x\":1,\"y\":2,\"type\":%s,\"properties\":{}}".formatted(type);
        var created = send(authorized("/api/maps/1/events").header("Content-Type", "application/json").POST(BodyPublishers.ofString(body)));
        var updated = send(authorized("/api/events/1").header("Content-Type", "application/json").PUT(BodyPublishers.ofString(body)));

        assertError(created, 400, message);
        assertError(updated, 400, message);
        verifyNoInteractions(mapEventService);
    }

    @ParameterizedTest
    @CsvSource({"moveSpeed, Move speed is required.", "movement, Movement is required.", "attacks, Attacks are required.",
        "sounds, Sounds are required.", "drops, Drops are required."})
    void namesTheMissingSettingOfAnEnemyType(String setting, String message) throws Exception {
        String config = """
                {"moveSpeed":2,"collisionBox":{"width":12,"height":10,"offsetX":2,"offsetY":6},"movement":{"type":"stand"},"touchDamage":0,
                 "hitPoints":1,"immuneTags":[],"senses":null,"attacks":[],"sounds":{},"drops":{"heart":0,"rupee1":0,"rupee5":0,"rupee10":0}}
                """;
        for (String method : List.of("POST", "PUT")) {
            var path = method.equals("POST") ? "/api/projects/1/enemy-types" : "/api/enemy-types/00000000-0000-0000-0000-000000000001";
            var response = send(authorized(path).header("Content-Type", "application/json").method(method, BodyPublishers.ofString(
                    "{\"name\":\"Slime\",\"spriteId\":1,\"config\":" + config.replace("\"" + setting + "\"", "\"unknown\"") + "}")));
            assertError(response, 400, message);
        }
        verifyNoInteractions(enemyTypeService);
    }

    @ParameterizedTest
    @CsvSource({"pushDuration, Push duration is required.", "invincibleDuration, Invincible duration is required."})
    void namesTheMissingTimeOfThePlayer(String setting, String message) throws Exception {
        String config = "{\"spriteId\":1,\"moveSpeed\":3,\"pushDuration\":0.15,\"invincibleDuration\":0.8,"
                + "\"collisionBox\":{\"width\":8,\"height\":6,\"offsetX\":1,\"offsetY\":2}}";
        String broken = config.replace("\"" + setting + "\"", "\"unknown\"");
        assertError(send(authorized("/api/projects/1/player-config").header("Content-Type", "application/json")
                .PUT(BodyPublishers.ofString(broken))), 400, message);
        assertError(send(authorized("/api/projects/1/player-setup").header("Content-Type", "application/json")
                .PUT(BodyPublishers.ofString("{\"playerConfig\":" + broken + ",\"equipment\":{\"revision\":0,\"items\":[],\"actionSets\":[]}}"))), 400, message);
        verifyNoInteractions(projectService);
    }

    /** A missing list must not clear or keep the stored one. */
    @ParameterizedTest
    @ValueSource(strings = {"layers", "objects", "enemies", "npcs", "phases"})
    void namesTheMissingListOfAMap(String list) throws Exception {
        String body = "{\"name\":\"Town\",\"width\":5,\"height\":5,\"tileWidth\":16,\"tileHeight\":16,\"layers\":[],\"objects\":[],"
                + "\"enemies\":[],\"npcs\":[],\"phases\":[],\"spawnPoint\":null,\"version\":0}";
        assertThat(putMap(body).statusCode()).isEqualTo(200);
        verify(mapService).updateMap(eq(1L), eq("alex"), any());

        assertError(putMap(body.replace("\"" + list + "\":[],", "")), 400, "Map " + list + " are required.");
        assertError(putMap(body.replace("\"" + list + "\":[]", "\"" + list + "\":null")), 400, "Map " + list + " are required.");
        verifyNoMoreInteractions(mapService);
    }

    private HttpResponse<String> putMap(String body) throws Exception {
        return send(authorized("/api/maps/1").header("Content-Type", "application/json").PUT(BodyPublishers.ofString(body)));
    }

    @Test
    void requiresThePropertiesOfAnEvent() throws Exception {
        assertError(send(authorized("/api/events/1").header("Content-Type", "application/json")
                .PUT(BodyPublishers.ofString("{\"name\":\"Gate\",\"x\":1,\"y\":2,\"type\":\"trigger\"}"))), 400, "Event properties are required.");
        verifyNoInteractions(mapEventService);
    }

    @Test
    void ignoresUnknownFieldsOfARequest() throws Exception {
        var response = send(authorized("/api/projects").header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString("{\"name\":\"World\",\"overworldGroupId\":9}")));
        assertThat(response.statusCode()).isEqualTo(201);
        verify(projectService).createProject("alex", new ProjectRequest("World", null));
    }

    @Test
    void requiresTheReturnSettingOfAnEnemy() throws Exception {
        var response = send(authorized("/api/maps/1").header("Content-Type", "application/json")
                .PUT(BodyPublishers.ofString("""
                        {"name":"Town","width":5,"height":5,"tileWidth":16,"tileHeight":16,"layers":[],"objects":[],"npcs":[],"phases":[],"version":0,
                         "enemies":[{"enemyTypeId":"00000000-0000-0000-0000-000000000001","x":1,"y":2,"facing":"left"}]}
                        """)));
        assertError(response, 400, "Enemy return setting is required.");
        verifyNoInteractions(mapService);
    }

    @Test
    void returnsConflictForSimultaneousChanges() throws Exception {
        when(mapGroupService.createMapGroup(anyLong(), anyString(), any()))
                .thenThrow(new OptimisticLockingFailureException("Row was updated or deleted by another transaction"));

        var response = send(authorized("/api/projects/1/map-groups")
                .header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString("{\"name\":\"World\",\"type\":\"overworld\",\"isOverworld\":true,\"minCols\":1,\"minRows\":1}")));

        assertError(response, 409, "The data was changed elsewhere in the meantime.");
    }

    @Test
    void returnsConflictWithItsMessage() throws Exception {
        when(mapGroupService.createMapGroup(anyLong(), anyString(), any()))
                .thenThrow(new ResponseStatusException(HttpStatus.CONFLICT, "Only one overworld is allowed."));

        var response = send(authorized("/api/projects/1/map-groups")
                .header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString("{\"name\":\"World\",\"type\":\"overworld\",\"isOverworld\":true,\"minCols\":1,\"minRows\":1}")));

        assertError(response, 409, "Only one overworld is allowed.");
    }

    @Test
    void returnsNotFoundForUnknownPaths() throws Exception {
        var response = send(authorized("/api/unknown").GET());

        assertThat(response.statusCode()).isEqualTo(404);
        assertThat(response.body()).startsWith("{\"message\":\"");
    }

    @Test
    void keepsTheStatusOfOtherRequestErrors() throws Exception {
        assertThat(send(authorized("/api/maps/abc").GET()).statusCode()).isEqualTo(400);
        assertThat(send(authorized("/api/projects").DELETE()).statusCode()).isEqualTo(405);
        assertThat(send(authorized("/api/map-groups/1/neighbors").GET()).statusCode()).isEqualTo(400);
    }

    @Test
    void hidesAndLogsUnexpectedErrors(CapturedOutput output) throws Exception {
        when(mapService.getMap(anyLong(), anyString())).thenThrow(new IllegalStateException("internal detail"));

        var response = send(authorized("/api/maps/1").GET());

        assertError(response, 500, "An unexpected error occurred.");
        assertThat(output.getAll()).contains("internal detail");
    }

    @Test
    void keepsValidationAndMalformedBodyMessages() throws Exception {
        var malformed = send(authorized("/api/projects")
                .header("Content-Type", "application/json").POST(BodyPublishers.ofString("{")));
        assertError(malformed, 400, "Malformed request body.");

        var invalid = send(authorized("/api/projects")
                .header("Content-Type", "application/json").POST(BodyPublishers.ofString("{\"name\":\"\"}")));
        assertThat(invalid.statusCode()).isEqualTo(400);
        assertThat(invalid.body()).startsWith("{\"message\":\"");
        verifyNoInteractions(projectService);
    }

    @ParameterizedTest
    @CsvSource({
            "POST, /api/tilesets/1/tiles, tiles",
            "PUT, /api/tilesets/1/tiles/0/0, tile",
            "POST, /api/tilesets/1/groups/g/tiles, tile"
    })
    void rejectsMalformedTileJson(String method, String path, String field) throws Exception {
        for (String json : List.of("{", "null", "[null]", "")) {
            assertError(send(multipart(method, path, field, json)), 400, "Malformed request body.");
        }
        verifyNoInteractions(tilesetService);
    }

    @ParameterizedTest
    @ValueSource(strings = {"[", "{}", "null", "[null]"})
    void rejectsMalformedGroupJson(String json) throws Exception {
        var response = send(authorized("/api/tilesets/1/groups")
                .header("Content-Type", "application/json").PUT(BodyPublishers.ofString(json)));

        assertError(response, 400, "Malformed request body.");
        verifyNoInteractions(tilesetService);
    }

    @Test
    void acceptsValidTileAndGroupJson() throws Exception {
        assertThat(send(multipart("POST", "/api/tilesets/1/tiles", "tiles", "[" + TILE + "]")).statusCode())
                .isEqualTo(200);
        assertThat(send(multipart("PUT", "/api/tilesets/1/tiles/2/3", "tile", TILE)).statusCode()).isEqualTo(200);
        assertThat(send(multipart("POST", "/api/tilesets/1/groups/g/tiles", "tile", TILE)).statusCode())
                .isEqualTo(200);
        assertThat(send(authorized("/api/tilesets/1/groups").header("Content-Type", "application/json")
                .PUT(BodyPublishers.ofString("[{\"id\":\"g\"}]"))).statusCode()).isEqualTo(200);

        verify(tilesetService).addTiles(
                eq(1L), eq("alex"), any(), argThat(tiles -> tiles.size() == 1 && tiles.get(0).sourceX() == 16));
        verify(tilesetService).restitchTile(
                eq(1L), eq(2), eq(3), eq("alex"), any(), argThat(tile -> tile.sourceX() == 16));
        verify(tilesetService).assignTileToTilesetGroup(
                eq(1L), eq("g"), eq("alex"), any(), argThat(tile -> tile.sourceX() == 16));
        verify(tilesetService).updateTilesetGroups(1L, "alex", List.of(Map.of("id", "g")));
    }

    @Test
    void stillRequiresAValidToken() throws Exception {
        assertError(send(request("/api/projects").GET()), 401, "Unauthorized.");
        assertError(send(request("/api/unknown").GET()), 401, "Unauthorized.");
        assertError(send(request("/error").GET()), 401, "Unauthorized.");
        assertError(send(request("/api/projects").header("Authorization", "Bearer invalid").GET()),
                401, "Unauthorized.");
        verifyNoInteractions(projectService);
    }

    @ParameterizedTest
    @CsvSource({
        "login, al, good-password, Username must be 3 to 64 characters.",
        "login, alex, short, Password must be 6 to 128 characters."
    })
    void namesInvalidAccountFields(String route, String username, String password, String message) throws Exception {
        var response = send(request("/api/auth/" + route).header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString("""
                        {"username":"%s","password":"%s"}
                        """.formatted(username, password))));
        assertError(response, 400, message);
    }

    @ParameterizedTest
    @ValueSource(strings = {"abcdef1", "abcdefgh", "12345678", "🚀abcd12"})
    void rejectsWeakRegistrationPasswords(String password) throws Exception {
        var response = send(request("/api/auth/register").header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString("""
                        {"username":"alex","password":"%s"}
                        """.formatted(password))));
        assertError(response, 400, "Use at least 8 characters with a letter and a digit, up to 72 UTF-8 bytes.");
        verifyNoInteractions(authService);
    }

    @Test
    void allowsExistingSixLetterPasswordsAtLogin() throws Exception {
        var token = jwtService.generateToken("alex", "USER");
        when(authService.login(new AuthRequest("alex", "legacy"))).thenReturn(new AuthResponse(token, null));
        var response = send(request("/api/auth/login").header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString("""
                        {"username":"alex","password":"legacy"}
                        """)));
        assertThat(response.statusCode()).isEqualTo(200);
    }

    @Test
    void returnsUnauthorizedForWrongLoginData() throws Exception {
        when(authService.login(any())).thenThrow(new BadCredentialsException("Bad credentials"));

        var response = send(request("/api/auth/login").header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString("{\"username\":\"alex\",\"password\":\"wrong-password\"}")));

        assertError(response, 401, "Unauthorized.");
    }

    @ParameterizedTest
    @CsvSource({
        "-3, 0, gridCol must be between 0 and 63.",
        "2000000000, 0, gridCol must be between 0 and 63.",
        "64, 0, gridCol must be between 0 and 63.",
        "0, -5, gridRow must be between 0 and 63.",
        "0, 64, gridRow must be between 0 and 63.",
        "1, null, Supply both gridCol and gridRow or neither.",
        "null, 1, Supply both gridCol and gridRow or neither."
    })
    void rejectsInvalidPositions(String col, String row, String message) throws Exception {
        var response = send(authorized("/api/maps/1/group").header("Content-Type", "application/json")
                .PUT(BodyPublishers.ofString("""
                        {"mapGroupId":1,"gridCol":%s,"gridRow":%s}
                        """.formatted(col, row))));
        assertError(response, 400, message);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0,63", "63,0", "null,null"})
    void acceptsCompletePositionsAtTheLimitsOrNoPosition(String position) throws Exception {
        var pair = position.split(",");
        var response = send(authorized("/api/maps/1/group").header("Content-Type", "application/json")
                .PUT(BodyPublishers.ofString("""
                        {"mapGroupId":1,"gridCol":%s,"gridRow":%s}
                        """.formatted(pair[0], pair[1]))));
        assertThat(response.statusCode()).isEqualTo(200);
    }

    private static void assertError(HttpResponse<String> response, int status, String message) {
        assertThat(response.statusCode()).isEqualTo(status);
        assertThat(response.body()).isEqualTo("{\"message\":\"" + message + "\"}");
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
    }

    private HttpRequest.Builder authorized(String path) {
        return request(path).header("Authorization", "Bearer " + jwtService.generateToken("alex", "USER"));
    }

    private HttpRequest.Builder multipart(String method, String path, String field, String json) {
        String body = """
                --part\r
                Content-Disposition: form-data; name="sourceImage"; filename="a.png"\r
                Content-Type: image/png\r
                \r
                png\r
                --part\r
                Content-Disposition: form-data; name="%s"\r
                \r
                %s\r
                --part--\r
                """.formatted(field, json);
        return authorized(path)
                .header("Content-Type", "multipart/form-data; boundary=part")
                .method(method, BodyPublishers.ofString(body));
    }

    private static HttpResponse<String> send(HttpRequest.Builder request) throws IOException, InterruptedException {
        try (HttpClient client = HttpClient.newHttpClient()) {
            return client.send(request.build(), BodyHandlers.ofString());
        }
    }
}
