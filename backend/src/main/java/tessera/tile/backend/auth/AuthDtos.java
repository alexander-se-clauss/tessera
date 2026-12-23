package tessera.tile.backend.auth;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import java.time.Instant;

public final class AuthDtos {

    private AuthDtos() {
    }

    public record AuthRequest(
            @NotBlank @Size(min = 3, max = 64, message = "Username must be 3 to 64 characters.") String username,
            @NotBlank @Size(min = 6, max = 128, message = "Password must be 6 to 128 characters.") String password
    ) {
    }

    public record RegistrationRequest(
            @NotBlank @Size(min = 3, max = 64, message = "Username must be 3 to 64 characters.") String username,
            @NotBlank(message = "Password is required.") String password
    ) {
        @AssertTrue(message = "Use at least 8 characters with a letter and a digit, up to 72 UTF-8 bytes.")
        public boolean isPasswordValid() {
            if (password == null || password.isBlank()) return true;
            return password.codePointCount(0, password.length()) >= 8
                    && password.getBytes(StandardCharsets.UTF_8).length <= 72
                    && password.codePoints().anyMatch(Character::isLetter)
                    && password.codePoints().anyMatch(Character::isDigit);
        }
    }

    public record AuthResponse(String token, UserView user) {
    }

    public record UserView(Long id, String username, String role, Instant createdAt) {
    }

    public record ErrorResponse(String message) {
    }
}
