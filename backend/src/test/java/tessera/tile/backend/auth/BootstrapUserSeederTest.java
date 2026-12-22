package tessera.tile.backend.auth;

import static org.mockito.Mockito.*;

import java.io.IOException;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.io.support.ResourcePropertySource;
import org.springframework.security.crypto.password.PasswordEncoder;

class BootstrapUserSeederTest {
    private static final String USER = "APP_BOOTSTRAP_USERNAME";
    private static final String PASSWORD = "APP_BOOTSTRAP_PASSWORD";
    private final UserAccountRepository users = mock();
    private final PasswordEncoder encoder = mock();

    private ApplicationContextRunner context(Map<String, Object> settings) throws IOException {
        var properties = new ResourcePropertySource("classpath:application.properties");
        return new ApplicationContextRunner().withInitializer(context -> {
            var sources = context.getEnvironment().getPropertySources();
            sources.remove("systemEnvironment");
            sources.remove("systemProperties");
            sources.addFirst(new MapPropertySource("settings", settings));
            sources.addLast(properties);
        }).withBean(UserAccountRepository.class, () -> users)
                .withBean(PasswordEncoder.class, () -> encoder)
                .withUserConfiguration(BootstrapUserSeeder.class);
    }

    static Stream<Map<String, Object>> incompleteSettings() {
        return Stream.of(Map.of(), Map.of(USER, "alex"), Map.of(PASSWORD, "example"),
                Map.of(USER, "  ", PASSWORD, "example"), Map.of(USER, "alex", PASSWORD, " \t"),
                Map.of(USER, "", PASSWORD, ""));
    }

    @ParameterizedTest
    @MethodSource("incompleteSettings")
    void skipsIncompleteCredentials(Map<String, Object> settings) throws IOException {
        context(settings).run(context -> context.getBean(ApplicationRunner.class).run(null));
        verifyNoInteractions(users, encoder);
    }

    @Test
    void createsOnceAndLeavesExistingAccountUntouched() throws IOException {
        when(users.existsByUsername("alex")).thenReturn(false, true);
        when(encoder.encode(" example ")).thenReturn("encoded");
        context(Map.of(USER, " Alex ", PASSWORD, " example ")).run(context -> {
            var runner = context.getBean(ApplicationRunner.class);
            runner.run(null);
            runner.run(null);
        });
        verify(users, times(2)).existsByUsername("alex");
        verify(encoder).encode(" example ");
        verify(users).save(argThat(account -> "alex".equals(account.getUsername())
                && "encoded".equals(account.getPasswordHash()) && "USER".equals(account.getRole())));
        verifyNoMoreInteractions(users, encoder);
    }
}
