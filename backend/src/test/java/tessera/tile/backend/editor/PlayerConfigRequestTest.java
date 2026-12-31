package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import tessera.tile.backend.editor.EditorDtos.CollisionBoxRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerConfigRequest;

/** The player dialog uses the same limits, see `playerConfigForm.ts`. */
class PlayerConfigRequestTest {

    @ParameterizedTest
    @CsvSource({",false", "0.05,true", "2,true", "0.04,false", "2.01,false"})
    void checksThePushDuration(Double pushDuration, boolean isValid) {
        check(new PlayerConfigRequest(1L, 3, pushDuration, 0.8, new CollisionBoxRequest(8, 6, 1, 2), null, null, null), isValid);
    }

    @ParameterizedTest
    @CsvSource({",false", "0.2,true", "5,true", "0.19,false", "5.1,false"})
    void checksTheInvincibleDuration(Double invincibleDuration, boolean isValid) {
        check(new PlayerConfigRequest(1L, 3, 0.15, invincibleDuration, new CollisionBoxRequest(8, 6, 1, 2), null, null, null), isValid);
    }

    @Test
    void checksTheWalkingAreaLikeTheCollisionBox() {
        check(withWalkingArea(null), true);
        check(withWalkingArea(new CollisionBoxRequest(1, 256, 0, 256)), true);
        check(withWalkingArea(new CollisionBoxRequest(0, 5, 2, 11)), false);
        check(withWalkingArea(new CollisionBoxRequest(12, 5, 2, 257)), false);
    }

    private static PlayerConfigRequest withWalkingArea(CollisionBoxRequest walkingArea) {
        return new PlayerConfigRequest(1L, 3, 0.15, 0.8, new CollisionBoxRequest(8, 6, 1, 2), walkingArea, null, null);
    }

    private static void check(PlayerConfigRequest request, boolean isValid) {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            assertThat(factory.getValidator().validate(request).isEmpty()).isEqualTo(isValid);
        }
    }
}
