package tessera.tile.backend.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.convert.ApplicationConversionService;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.io.support.ResourcePropertySource;

@ExtendWith(OutputCaptureExtension.class)
class JwtServiceStartupTest {

    private ApplicationContextRunner context(Map<String, Object> settings) throws IOException {
        var properties = new ResourcePropertySource("classpath:application.properties");
        return new ApplicationContextRunner().withInitializer(context -> {
            var sources = context.getEnvironment().getPropertySources();
            sources.remove("systemEnvironment");
            sources.remove("systemProperties");
            sources.addFirst(new MapPropertySource("settings", settings));
            sources.addLast(properties);
            context.getBeanFactory().setConversionService(ApplicationConversionService.getSharedInstance());
        }).withUserConfiguration(JwtService.class);
    }

    @Test
    void rejectsMissingSecret() throws IOException {
        assertRejected(Map.of());
    }

    @Test
    void rejectsBlankSecret(CapturedOutput output) throws IOException {
        String blank = "\u2003".repeat(8);
        assertRejected(Map.of("APP_JWT_SECRET", blank));
        assertThat(output.getAll()).doesNotContain(blank);
    }

    private void assertRejected(Map<String, Object> settings) throws IOException {
        context(settings).run(context -> {
            assertThat(context).hasFailed();
            assertThat(context.getStartupFailure())
                    .hasRootCauseMessage("APP_JWT_SECRET must be set and non-blank");
        });
    }

    @Test
    void signsAndVerifiesWithoutLoggingSecret(CapturedOutput output) throws IOException {
        String secret = "test-only-signing-value-".repeat(2);
        context(Map.of("APP_JWT_SECRET", secret)).run(context -> {
            assertThat(context).hasSingleBean(JwtService.class);
            var service = context.getBean(JwtService.class);
            assertThat(service.decode(service.generateToken("user", "USER")).getSubject()).isEqualTo("user");
        });
        assertThat(output.getAll()).doesNotContain(secret);
    }
}
