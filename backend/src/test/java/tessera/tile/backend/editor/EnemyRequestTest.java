package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Validation;
import java.util.List;
import org.junit.jupiter.api.Test;
import tessera.tile.backend.editor.EditorDtos.CollisionBoxRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyConfigRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyTypeRequest;
import tessera.tile.backend.editor.EditorDtos.PlacedEnemyRequest;

class EnemyRequestTest {
    private static final CollisionBoxRequest BOX = new CollisionBoxRequest(12, 10, 2, 6);

    @Test
    void acceptsTheLimits() {
        for (double speed : new double[] {0.1, 20}) {
            assertThat(invalidFields(new EnemyTypeRequest("Slime", 1L, new EnemyConfigRequest(speed, BOX)))).isEmpty();
        }
    }

    @Test
    void rejectsMissingAndInvalidValues() {
        assertThat(invalidFields(new EnemyTypeRequest(" ", null, null))).containsExactlyInAnyOrder("name", "spriteId", "config");
        assertThat(invalidFields(new EnemyTypeRequest("x".repeat(121), 1L, new EnemyConfigRequest(null, null))))
                .containsExactlyInAnyOrder("name", "config.moveSpeed", "config.collisionBox");
        for (double speed : new double[] {0, 20.1}) {
            assertThat(invalidFields(new EnemyTypeRequest("Slime", 1L, new EnemyConfigRequest(speed, new CollisionBoxRequest(0, 10, 0, 0)))))
                    .containsExactlyInAnyOrder("config.moveSpeed", "config.collisionBox.width");
        }
        assertThat(invalidFields(new PlacedEnemyRequest(null, null, -1, -1, null)))
                .containsExactlyInAnyOrder("enemyTypeId", "x", "y", "facing");
    }

    private static List<String> invalidFields(Object request) {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            return factory.getValidator().validate(request).stream()
                    .map(violation -> violation.getPropertyPath().toString())
                    .toList();
        }
    }
}
