package tessera.tile.backend.editor;

import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.auth.UserAccountRepository;
import tessera.tile.backend.security.*;

@SpringJUnitWebConfig(RequestIdentityTest.Config.class)
@TestPropertySource(properties = "app.cors.allowed-origin=http://localhost")
class RequestIdentityTest {
    private static final String PATH = "/api/projects/7/source-images";
    private static final MockMultipartFile FILE = new MockMultipartFile("file", "forest.png", "image/png", new byte[] {1});
    private static final JwtService TOKENS = new JwtService(UUID.randomUUID().toString(), Duration.ofHours(1));

    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @Import({SecurityConfig.class, JwtAuthenticationFilter.class, EditorController.class})
    static class Config {
        @Bean
        JwtService jwtService() {
            return TOKENS;
        }
    }

    @MockitoBean UserAccountRepository users;
    @MockitoBean ProjectService projects;
    @MockitoBean MapService maps;
    @MockitoBean MapGroupService groups;
    @MockitoBean MapEventService events;
    @MockitoBean ObjectTypeService objectTypes;
    @MockitoBean EnemyTypeService enemyTypes;
    @MockitoBean TilesetService tilesets;
    @MockitoBean SourceImageService sourceImages;
    @MockitoBean AssetAccessService assetAccess;

    private MockMvc mvc;

    @BeforeEach
    void setup(WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void existingPrincipalTakesPrecedenceOverBearer(boolean existing) throws Exception {
        String name = existing ? "alice" : "bob";
        String header = "Bearer " + TOKENS.generateToken("bob", "USER");
        var read = get(PATH).header("Authorization", header);
        var save = multipart(PATH).file(FILE).header("Authorization", header);
        if (existing) {
            read.with(user("alice"));
            save.with(user("alice"));
        }
        var image = new EditorDtos.SourceImageResponse(8L, "forest.png", "/image", 16, 16);
        when(sourceImages.listSourceImages(7L, name)).thenReturn(List.of(image));
        when(sourceImages.storeSourceImage(7L, name, FILE)).thenReturn(image);

        mvc.perform(read).andExpect(status().isOk()).andExpect(content().json("[{\"id\":8}]"));
        mvc.perform(save).andExpect(status().isOk()).andExpect(content().json("{\"id\":8}"));
        verify(sourceImages).listSourceImages(7L, name);
        verify(sourceImages).storeSourceImage(7L, name, FILE);
    }

    @ParameterizedTest
    @ValueSource(strings = {"absent", "invalid", "expired"})
    void rejectsUnauthenticatedRequests(String credential) throws Exception {
        String token = credential;
        if (credential.equals("expired")) {
            Instant past = Instant.now().minus(Duration.ofDays(1));
            try (var clock = mockStatic(Instant.class, CALLS_REAL_METHODS)) {
                clock.when(Instant::now).thenReturn(past);
                token = TOKENS.generateToken("bob", "USER");
            }
        }
        for (var request : List.of(get(PATH), multipart(PATH).file(FILE))) {
            if (!credential.equals("absent")) {
                request.header("Authorization", "Bearer " + token);
            }
            mvc.perform(request).andExpect(status().isUnauthorized())
                    .andExpect(content().string("{\"message\":\"Unauthorized.\"}"));
        }
        verifyNoInteractions(sourceImages);
    }
}
