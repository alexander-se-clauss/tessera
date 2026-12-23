package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Validation;
import java.util.List;
import org.junit.jupiter.api.Test;
import tessera.tile.backend.editor.EditorDtos.CollisionBoxRequest;

/** The player dialog uses the same limits, see `playerConfigForm.ts`. */
class CollisionBoxRequestTest {

    @Test
    void acceptsValuesAtTheLimits() {
        assertThat(invalidFields(new CollisionBoxRequest(1, 1, 0, 0))).isEmpty();
        assertThat(invalidFields(new CollisionBoxRequest(256, 256, 256, 256))).isEmpty();
    }

    @Test
    void rejectsValuesBeyondTheLimits() {
        assertThat(invalidFields(new CollisionBoxRequest(0, 0, -1, -1)))
                .containsExactlyInAnyOrder("width", "height", "offsetX", "offsetY");
        assertThat(invalidFields(new CollisionBoxRequest(257, 257, 257, 257)))
                .containsExactlyInAnyOrder("width", "height", "offsetX", "offsetY");
    }

    private static List<String> invalidFields(CollisionBoxRequest request) {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            return factory.getValidator().validate(request).stream()
                    .map(violation -> violation.getPropertyPath().toString())
                    .toList();
        }
    }
}
