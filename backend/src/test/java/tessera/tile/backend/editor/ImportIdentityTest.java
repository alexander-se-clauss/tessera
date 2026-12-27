package tessera.tile.backend.editor;

import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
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

@SpringJUnitWebConfig(ImportIdentityTest.Config.class)
@TestPropertySource(properties = "app.cors.allowed-origin=http://localhost")
class ImportIdentityTest {
    private static final String PATH = "/api/asset-imports/7";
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
    @MockitoBean AssetImportService imports;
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
        var save = post(PATH + "/save-as-tileset").header("Authorization", header)
                .contentType("application/json").content("{\"tilesetName\":\"Forest\"}");
        if (existing) {
            read.with(user("alice"));
            save.with(user("alice"));
        }
        var request = new EditorDtos.SaveTilesetRequest("Forest", null, null);
        when(imports.getImport(7L, name)).thenReturn(new EditorDtos.AssetImportResponse(
                7L, 1L, "Forest", null, null, 16, 16, "/source", Map.of(), List.of(), List.of()));
        when(imports.saveImportAsTileset(7L, name, request)).thenReturn(new EditorDtos.TilesetResponse(
                8L, 1L, "Forest", "/image", null, "tile", 16, 16, 1, 1, 16, 16, 0, 0,
                7L, Map.of(), Map.of(), List.of(), List.of(), null, null));

        mvc.perform(read).andExpect(status().isOk())
                .andExpect(content().json("{\"importId\":7,\"name\":\"Forest\"}"));
        mvc.perform(save).andExpect(status().isOk())
                .andExpect(content().json("{\"id\":8,\"sourceImportId\":7,\"name\":\"Forest\"}"));
        verify(imports).getImport(7L, name);
        verify(imports).saveImportAsTileset(7L, name, request);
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
        for (var request : List.of(get(PATH), post(PATH + "/save-as-tileset")
                .contentType("application/json").content("{\"tilesetName\":\"Forest\"}"))) {
            if (!credential.equals("absent")) {
                request.header("Authorization", "Bearer " + token);
            }
            mvc.perform(request).andExpect(status().isUnauthorized())
                    .andExpect(content().string("{\"message\":\"Unauthorized.\"}"));
        }
        verifyNoInteractions(imports);
    }
}
