package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.junit.jupiter.params.provider.Arguments.arguments;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import tessera.tile.backend.editor.model.EnemyAttackData;
import tessera.tile.backend.editor.model.EnemyAttackData.Entry;
import tessera.tile.backend.editor.model.EquipmentData.Area;
import tessera.tile.backend.editor.model.SpriteActionData;
import tessera.tile.backend.editor.model.SpriteActionData.Sequence;
import tessera.tile.backend.editor.model.SpriteActionData.Step;

class EnemyAttackValidationTest {
    private static final Area AREA = new Area(16, 0, 8, 8);
    private static final Entry BITE = Entry.action("bite", 2, Map.of("r1", AREA));

    private static EnemyAttackData attack(double range, int cooldown, Entry... sequence) {
        return new EnemyAttackData("a", "Bite", range, cooldown, Arrays.asList(sequence));
    }

    private static List<SpriteActionData> sprite(String actionId, String stepId) {
        var step = new Step(stepId, 100, null, false, false, 0, 0, null, null);
        return List.of(new SpriteActionData(actionId, "Bite", Map.of("right", new Sequence(List.of(step), null), "left", new Sequence(null, "right"))));
    }

    @Test
    void acceptsTheLimitsAndDropsValuesOfTheOtherType() {
        var limits = List.of(attack(0.1, 0, Entry.pause(1), Entry.action("bite", 0, Map.of())),
                new EnemyAttackData("b", "Far", 20, 60_000, List.of(Entry.pause(10_000), Entry.action("bite", 40, Map.of()))));
        assertThat(EnemyAttackValidation.normalize(limits)).isEqualTo(limits);

        var mixed = attack(1, 0, new Entry("pause", "bite", 1, Map.of(), 50), new Entry("action", "bite", 2, Map.of("r1", AREA), 50));
        assertThat(EnemyAttackValidation.normalize(List.of(mixed))).containsExactly(attack(1, 0, Entry.pause(50), BITE));
    }

    @ParameterizedTest
    @MethodSource("invalidAttacks")
    void rejectsInvalidAttacks(List<EnemyAttackData> attacks, String message) {
        assertThatIllegalArgumentException().isThrownBy(() -> EnemyAttackValidation.normalize(attacks)).withMessageContaining(message);
    }

    static Stream<Arguments> invalidAttacks() {
        return Stream.of(
                arguments(Collections.singletonList(null), "missing"),
                arguments(List.of(attack(1, 0, BITE), attack(1, 0, BITE)), "used twice"),
                arguments(Collections.nCopies(21, attack(1, 0, BITE)), "at most 20"),
                arguments(List.of(new EnemyAttackData("a", " ", 1, 0, List.of(BITE))), "Attack name"),
                arguments(List.of(attack(0, 0, BITE)), "range"),
                arguments(List.of(attack(20.1, 0, BITE)), "range"),
                arguments(List.of(attack(Double.NaN, 0, BITE)), "range"),
                arguments(List.of(attack(1, -1, BITE)), "Cooldown"),
                arguments(List.of(attack(1, 60_001, BITE)), "Cooldown"),
                arguments(List.of(new EnemyAttackData("a", "Bite", 1, 0, null)), "at least one action"),
                arguments(List.of(attack(1, 0, Entry.pause(100))), "at least one action"),
                arguments(List.of(attack(1, 0, Collections.nCopies(51, BITE).toArray(Entry[]::new))), "at most 50"),
                arguments(List.of(attack(1, 0, BITE, null)), "unknown entry"),
                arguments(List.of(attack(1, 0, new Entry("jump", null, null, null, null))), "unknown entry"),
                arguments(List.of(attack(1, 0, BITE, new Entry("pause", null, null, null, null))), "duration"),
                arguments(List.of(attack(1, 0, BITE, Entry.pause(0))), "Pause"),
                arguments(List.of(attack(1, 0, Entry.action(" ", 1, Map.of()))), "Sprite action ID"),
                arguments(List.of(attack(1, 0, new Entry("action", "bite", null, Map.of(), null))), "damage"),
                arguments(List.of(attack(1, 0, Entry.action("bite", 41, Map.of()))), "Damage"),
                arguments(List.of(attack(1, 0, Entry.action("bite", 1, null))), "no contact areas"),
                arguments(List.of(attack(1, 0, Entry.action("bite", 1, Map.of("r1", new Area(0, 0, 0, 1))))), "Contact area width"));
    }

    @Test
    void refusesNewBrokenLinksButKeepsStoredOnes() {
        var attacks = List.of(attack(1, 0, BITE));
        assertThatCode(() -> EnemyAttackValidation.requireLinks(attacks, List.of(), sprite("bite", "r1"))).doesNotThrowAnyException();
        for (var changed : List.of(sprite("other", "r1"), sprite("bite", "r2"), List.<SpriteActionData>of())) {
            assertThatIllegalArgumentException().isThrownBy(() -> EnemyAttackValidation.requireLinks(attacks, List.of(), changed));
            assertThatCode(() -> EnemyAttackValidation.requireLinks(attacks, attacks, changed)).doesNotThrowAnyException();
        }
        // Another attack does not make a broken link valid.
        var other = List.of(new EnemyAttackData("b", "Other", 1, 0, List.of(BITE)));
        assertThatIllegalArgumentException().isThrownBy(() -> EnemyAttackValidation.requireLinks(attacks, other, List.of()));
    }
}
