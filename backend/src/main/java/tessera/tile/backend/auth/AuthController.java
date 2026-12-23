package tessera.tile.backend.auth;

import tessera.tile.backend.auth.AuthDtos.AuthRequest;
import tessera.tile.backend.auth.AuthDtos.AuthResponse;
import tessera.tile.backend.auth.AuthDtos.RegistrationRequest;
import tessera.tile.backend.auth.AuthDtos.UserView;
import tessera.tile.backend.security.AssetCookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final AssetCookie assetCookie;

    public AuthController(AuthService authService, AssetCookie assetCookie) {
        this.authService = authService;
        this.assetCookie = assetCookie;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegistrationRequest body, HttpServletRequest request) {
        AuthResponse response = authService.register(body);
        return withAssetCookie(assetCookie.create(response.token(), request), response);
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody AuthRequest body, HttpServletRequest request) {
        AuthResponse response = authService.login(body);
        return withAssetCookie(assetCookie.create(response.token(), request), response);
    }

    /** Removes the cookie for images. The token itself stays valid until it expires. */
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, assetCookie.remove(request).toString())
                .build();
    }

    /** Also renews the cookie for images, because the client may only have kept the token. */
    @GetMapping("/me")
    public ResponseEntity<UserView> me(
            Authentication authentication,
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization,
            HttpServletRequest request) {
        UserView user = authService.getUser(authentication.getName());
        return withAssetCookie(assetCookie.create(authorization.substring("Bearer ".length()), request), user);
    }

    private static <T> ResponseEntity<T> withAssetCookie(ResponseCookie cookie, T body) {
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie.toString()).body(body);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public AuthDtos.ErrorResponse handleIllegalArgument(IllegalArgumentException exception) {
        return new AuthDtos.ErrorResponse(exception.getMessage());
    }
}
