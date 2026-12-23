package tessera.tile.backend.security;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.time.Instant;
import org.springframework.http.ResponseCookie;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.stereotype.Component;
import org.springframework.web.util.WebUtils;

/**
 * Carries the token for images, because {@code <img>} cannot send the {@code Authorization} header.
 * Browsers send it only below {@code /assets}, and it is ignored everywhere else, so the API does not need CSRF tokens.
 */
@Component
public class AssetCookie {

    static final RequestMatcher ASSETS = PathPatternRequestMatcher.withDefaults().matcher("/assets/**");
    private static final String NAME = "tessera_assets";

    private final JwtService jwtService;

    public AssetCookie(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    /** Expires together with the token. */
    public ResponseCookie create(String token, HttpServletRequest request) {
        return cookie(token, Duration.between(Instant.now(), jwtService.decode(token).getExpiresAt()), request);
    }

    public ResponseCookie remove(HttpServletRequest request) {
        return cookie("", Duration.ZERO, request);
    }

    static String readToken(HttpServletRequest request) {
        if (!ASSETS.matches(request)) return null;
        Cookie cookie = WebUtils.getCookie(request, NAME);
        return cookie == null ? null : cookie.getValue();
    }

    private static ResponseCookie cookie(String value, Duration maxAge, HttpServletRequest request) {
        return ResponseCookie.from(NAME, value)
                .path("/assets")
                .maxAge(maxAge)
                .httpOnly(true)
                .secure(request.isSecure())
                .sameSite("Strict")
                .build();
    }
}
