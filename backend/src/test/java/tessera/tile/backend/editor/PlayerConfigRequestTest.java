package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Validation;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import tessera.tile.backend.editor.EditorDtos.CollisionBoxRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerConfigRequest;

/** The player dialog uses the same limits, see `playerConfigForm.ts`. */
class PlayerConfigRequestTest {

    @ParameterizedTest
    @CsvSource({",true", "0.05,true", "2,true", "0.04,false", "2.01,false"})
    void checksThePushDuration(Double pushDuration, boolean isValid) {
        var request = new PlayerConfigRequest(1L, 3, pushDuration, new CollisionBoxRequest(8, 6, 1, 2), null);
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            assertThat(factory.getValidator().validate(request).isEmpty()).isEqualTo(isValid);
        }
    }
}
