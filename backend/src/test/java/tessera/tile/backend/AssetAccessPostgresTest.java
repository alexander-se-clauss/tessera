package tessera.tile.backend;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Loads stored images like a browser: with the cookie, but without the token. Skipped without Docker. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class AssetAccessPostgresTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Value("${local.server.port}") private int port;
    @Autowired private JdbcTemplate jdbc;
    private Account owner;
    private Account other;
    private String projectPath;

    private record Account(String token, String cookie) {
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("TRUNCATE user_account CASCADE");
        owner = register("owner");
        other = register("other");
        long projectId = JSON.readTree(post("/api/projects", owner, "{\"name\":\"Project\"}").body()).get("id").asLong();
        projectPath = "/api/projects/" + projectId;
    }

    @Test
    void showsComposedTilesetsOnlyToTheOwner() throws Exception {
        assertPrivate(createTileset());
    }

    @Test
    void showsImportedImagesOnlyToTheOwner() throws Exception {
        var image = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(16, 16, BufferedImage.TYPE_INT_ARGB), "png", image);
        var body = new ByteArrayOutputStream();
        body.write("""
                --part\r
                Content-Disposition: form-data; name="name"\r
                \r
                Forest\r
                --part\r
                Content-Disposition: form-data; name="assetType"\r
                \r
                environment\r
                --part\r
                Content-Disposition: form-data; name="file"; filename="a.png"\r
                Content-Type: image/png\r
                \r
                """.getBytes(StandardCharsets.UTF_8));
        body.write(image.toByteArray());
        body.write("\r\n--part--\r\n".getBytes(StandardCharsets.UTF_8));
        var response = send(request(projectPath + "/asset-imports")
                .header("Authorization", "Bearer " + owner.token())
                .header("Content-Type", "multipart/form-data; boundary=part")
                .POST(BodyPublishers.ofByteArray(body.toByteArray())));
        JsonNode imported = JSON.readTree(response.body());

        assertPrivate(imported.get("sourceImageUrl").asText());
        assertPrivate(imported.get("tiles").get(0).get("imageUrl").asText());
    }

    @Test
    void deniesOtherLocationsAndDeletedProjects() throws Exception {
        String url = createTileset();
        assertThat(image("/assets/unknown.png", owner.cookie())).isEqualTo(403);
        assertThat(image("/assets/projects/999/tilesets/a.png", owner.cookie())).isEqualTo(403);
        assertThat(image("/assets/imports/a/source.png", owner.cookie())).isEqualTo(403);

        send(request(projectPath).header("Authorization", "Bearer " + owner.token()).DELETE());
        assertThat(image(url, owner.cookie())).isEqualTo(403);
    }

    @Test
    void setsARestrictedCookieAndAcceptsItOnlyForImages() throws Exception {
        assertThat(send(request("/api/projects").header("Cookie", owner.cookie()).GET()).statusCode()).isEqualTo(401);

        var login = post("/api/auth/login", null, credentials("owner"));
        var me = send(request("/api/auth/me").header("Authorization", "Bearer " + owner.token()).GET());
        for (var response : new HttpResponse<?>[] {login, me}) {
            assertThat(response.headers().firstValue("Set-Cookie").orElseThrow())
                    .contains("Path=/assets", "HttpOnly", "SameSite=Strict", "Max-Age=")
                    .doesNotContain("Secure", "Max-Age=0");
        }
        assertThat(image(createTileset(), cookieOf(me))).isEqualTo(200);
    }

    @Test
    void removesTheCookieOnLogoutWithoutAToken() throws Exception {
        var response = post("/api/auth/logout", null, "");
        assertThat(response.statusCode()).isEqualTo(204);
        assertThat(response.headers().firstValue("Set-Cookie").orElseThrow())
                .startsWith("tessera_assets=;").contains("Path=/assets", "Max-Age=0");
    }

    @Test
    void doesNotCopyImagesOfOtherUsersIntoATileset() throws Exception {
        String url = createTileset();
        String project = JSON.readTree(post("/api/projects", other, "{\"name\":\"Other\"}").body()).get("id").asText();
        String body = "{\"name\":\"Copy\",\"imageUrl\":\"" + url + "\"}";

        assertThat(post("/api/projects/" + project + "/tilesets", other, body).statusCode()).isEqualTo(403);
        assertThat(post(projectPath + "/tilesets", owner, body).statusCode()).isEqualTo(201);
    }

    private void assertPrivate(String url) throws Exception {
        assertThat(url).startsWith("/assets/");
        assertThat(image(url, owner.cookie())).isEqualTo(200);
        assertThat(image(url, other.cookie())).isEqualTo(403);
        assertThat(image(url, null)).isEqualTo(401);
        assertThat(image(url, "tessera_assets=invalid")).isEqualTo(401);
    }

    private String createTileset() throws Exception {
        return JSON.readTree(post(projectPath + "/tilesets", owner, "{\"name\":\"Sheet\"}").body())
                .get("imageUrl").asText();
    }

    private Account register(String username) throws Exception {
        var response = post("/api/auth/register", null, credentials(username));
        return new Account(JSON.readTree(response.body()).get("token").asText(), cookieOf(response));
    }

    private static String credentials(String username) {
        return "{\"username\":\"" + username + "\",\"password\":\"test-password1\"}";
    }

    private static String cookieOf(HttpResponse<?> response) {
        return response.headers().firstValue("Set-Cookie").orElseThrow().split(";")[0];
    }

    private int image(String url, String cookie) throws Exception {
        var request = request(url).GET();
        if (cookie != null) request.header("Cookie", cookie);
        return send(request).statusCode();
    }

    private HttpResponse<String> post(String path, Account account, String body) throws Exception {
        var request = request(path).header("Content-Type", "application/json").POST(BodyPublishers.ofString(body));
        if (account != null) request.header("Authorization", "Bearer " + account.token());
        return send(request);
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
    }

    private static HttpResponse<String> send(HttpRequest.Builder request) throws Exception {
        try (HttpClient client = HttpClient.newHttpClient()) {
            return client.send(request.build(), BodyHandlers.ofString());
        }
    }
}
