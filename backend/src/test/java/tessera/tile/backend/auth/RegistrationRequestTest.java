package tessera.tile.backend.auth;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import tessera.tile.backend.auth.AuthDtos.RegistrationRequest;

class RegistrationRequestTest {
    @Test
    void checksCharacterAndEncodedByteBoundaries() {
        assertThat(valid("abcdefg1")).isTrue();
        assertThat(valid("a".repeat(71) + "1")).isTrue();
        assertThat(valid("a".repeat(72) + "1")).isFalse();
        assertThat(valid("é".repeat(35) + "12")).isTrue();
        assertThat(valid("é".repeat(36) + "1")).isFalse();
    }

    private boolean valid(String password) {
        return new RegistrationRequest("alex", password).isPasswordValid();
    }
}
