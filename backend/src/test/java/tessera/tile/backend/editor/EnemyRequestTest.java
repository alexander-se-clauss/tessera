package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Validation;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tessera.tile.backend.editor.EditorDtos.CollisionBoxRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyConfigRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyMovementRequest;
import tessera.tile.backend.editor.EditorDtos.EnemySensesRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyTypeRequest;
import tessera.tile.backend.editor.EditorDtos.PlacedEnemyRequest;
import tessera.tile.backend.editor.EditorDtos.PlacedNpcRequest;
import tessera.tile.backend.editor.model.EnemyMovementType;
import tessera.tile.backend.editor.model.EnemyReaction;
import tessera.tile.backend.editor.model.PatrolAxis;

class EnemyRequestTest {
    private static final CollisionBoxRequest BOX = new CollisionBoxRequest(12, 10, 2, 6);
    private static final EnemyMovementRequest STAND = new EnemyMovementRequest(EnemyMovementType.STAND, null, null, null);

    private static final Map<String, Object> NO_DROPS = Map.of("heart", 0, "rupee1", 0, "rupee5", 0, "rupee10", 0);

    @Test
    void acceptsTheLimits() {
        for (double speed : new double[] {0.1, 20}) {
            assertThat(invalidFields(new EnemyTypeRequest("Slime", 1L, config(speed, BOX)))).isEmpty();
        }
    }

    @Test
    void rejectsMissingAndInvalidValues() {
        assertThat(invalidFields(new EnemyTypeRequest(" ", null, null))).containsExactlyInAnyOrder("name", "spriteId", "config");
        assertThat(invalidFields(new EnemyTypeRequest("x".repeat(121), 1L, new EnemyConfigRequest(null, null, null, null, null, null, null, null, null, null))))
                .containsExactlyInAnyOrder("name", "config.moveSpeed", "config.collisionBox", "config.movement",
                        "config.touchDamage", "config.hitPoints", "config.immuneTags", "config.attacks", "config.sounds", "config.drops");
        for (double speed : new double[] {0, 20.1}) {
            assertThat(invalidFields(new EnemyTypeRequest("Slime", 1L, config(speed, new CollisionBoxRequest(0, 10, 0, 0)))))
                    .containsExactlyInAnyOrder("config.moveSpeed", "config.collisionBox.width");
        }
        assertThat(invalidFields(new PlacedEnemyRequest(null, null, -1, -1, null, "x".repeat(121), null, null, false, null)))
                .containsExactlyInAnyOrder("enemyTypeId", "x", "y", "facing", "triggerId", "returns");
        assertThat(invalidFields(new PlacedNpcRequest(null, null, -1, -1, null, null))).containsExactlyInAnyOrder("spriteId", "x", "y");
    }

    @Test
    void movementNeedsTheValuesOfItsType() {
        for (int tiles : new int[] {1, 20}) {
            assertThat(invalidFields(new EnemyMovementRequest(EnemyMovementType.WANDER, tiles, null, null))).isEmpty();
            assertThat(invalidFields(new EnemyMovementRequest(EnemyMovementType.PATROL, null, PatrolAxis.HORIZONTAL, tiles))).isEmpty();
        }
        assertThat(invalidFields(new EnemyMovementRequest(null, null, null, null))).containsExactly("type");
        assertThat(invalidFields(new EnemyMovementRequest(EnemyMovementType.WANDER, null, null, 3))).containsExactly("complete");
        assertThat(invalidFields(new EnemyMovementRequest(EnemyMovementType.PATROL, 3, null, 3))).containsExactly("complete");
        assertThat(invalidFields(new EnemyMovementRequest(EnemyMovementType.PATROL, 3, PatrolAxis.VERTICAL, null))).containsExactly("complete");
        for (int tiles : new int[] {0, 21}) {
            assertThat(invalidFields(new EnemyMovementRequest(EnemyMovementType.WANDER, tiles, null, null))).containsExactly("radius");
            assertThat(invalidFields(new EnemyMovementRequest(EnemyMovementType.PATROL, null, PatrolAxis.VERTICAL, tiles))).containsExactly("distance");
        }
    }

    @Test
    void checksTheSettingsForTheFight() {
        assertThat(invalidFields(fight(0, 1, List.of()))).isEmpty();
        assertThat(invalidFields(fight(40, 999, Collections.nCopies(50, "x".repeat(120))))).isEmpty();
        assertThat(invalidFields(fight(-1, 0, Collections.nCopies(51, "fire")))).containsExactlyInAnyOrder("touchDamage", "hitPoints", "immuneTags");
        assertThat(invalidFields(fight(41, 1000, List.of(" ", "x".repeat(121))))).hasSize(4)
                .contains("touchDamage", "hitPoints");
    }

    @Test
    void checksTheSenses() {
        for (int range : new int[] {1, 20}) {
            assertThat(invalidFields(new EnemySensesRequest(range, range, true, EnemyReaction.FOLLOW, 0.1))).isEmpty();
        }
        assertThat(invalidFields(new EnemySensesRequest(null, null, null, null, null)))
                .containsExactlyInAnyOrder("range", "giveUpRange", "needsClearView", "reaction", "followSpeed");
        assertThat(invalidFields(new EnemySensesRequest(5, 4, false, EnemyReaction.TURN, 20.0))).containsExactly("giveUpRangeLargeEnough");
        assertThat(invalidFields(new EnemySensesRequest(0, 21, false, EnemyReaction.TURN, 20.1)))
                .containsExactlyInAnyOrder("range", "giveUpRange", "followSpeed");
        var config = new EnemyConfigRequest(2.0, BOX, STAND, 1, 1, List.of(), new EnemySensesRequest(0, 4, true, EnemyReaction.TURN, 1.0), List.of(), Map.of(), NO_DROPS);
        assertThat(invalidFields(config)).containsExactly("senses.range");
    }

    private static EnemyConfigRequest config(double speed, CollisionBoxRequest box) {
        return new EnemyConfigRequest(speed, box, STAND, 1, 1, List.of(), null, List.of(), Map.of(), NO_DROPS);
    }

    private static EnemyConfigRequest fight(int touchDamage, int hitPoints, List<String> immuneTags) {
        return new EnemyConfigRequest(2.0, BOX, STAND, touchDamage, hitPoints, immuneTags, null, List.of(), Map.of(), NO_DROPS);
    }

    private static List<String> invalidFields(Object request) {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            return factory.getValidator().validate(request).stream()
                    .map(violation -> violation.getPropertyPath().toString())
                    .toList();
        }
    }
}
