package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.junit.jupiter.params.provider.Arguments.arguments;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import tessera.tile.backend.editor.model.EquipmentData;
import tessera.tile.backend.editor.model.EquipmentData.ActionSet;
import tessera.tile.backend.editor.model.EquipmentData.Area;
import tessera.tile.backend.editor.model.EquipmentData.Behavior;
import tessera.tile.backend.editor.model.EquipmentData.Icon;
import tessera.tile.backend.editor.model.EquipmentData.Item;
import tessera.tile.backend.editor.model.LoadoutData;
import tessera.tile.backend.editor.model.LoadoutData.Binding;

class EquipmentValidationTest {
    private static final ActionSet STRIKE = actionSet("strike", 1, Map.of("step", new Area(-4, 3, 6, 11)));
    private static final Item SWORD = new Item("sword", "Sword", null, "strike", null);
    private static final Item HAMMER = new Item("hammer", "Hammer", null, "strike", null);
    private static final EquipmentData EQUIPMENT = new EquipmentData(3, List.of(SWORD, HAMMER), List.of(STRIKE));

    private static ActionSet actionSet(String id, int damage, Map<String, Area> areas) {
        return new ActionSet(id, "Strike", new Behavior("directional_contact", "sharp", damage, areas));
    }

    private static EquipmentData items(Item... items) {
        return new EquipmentData(0, List.of(items), List.of(STRIKE));
    }

    private static EquipmentData sets(ActionSet... sets) {
        return new EquipmentData(0, List.of(), List.of(sets));
    }

    private static LoadoutData loadout(List<Binding> bindings, List<String> owned, String... slots) {
        return new LoadoutData(bindings, owned, Arrays.asList(slots));
    }

    @Test
    void acceptsItemsThatShareASetAndMissingLists() {
        assertThat(EquipmentValidation.normalize(EQUIPMENT)).isEqualTo(EQUIPMENT);
        assertThat(EquipmentValidation.normalize(new EquipmentData(2, null, null)))
                .isEqualTo(new EquipmentData(2, List.of(), List.of()));
    }

    static Stream<Arguments> invalidEquipment() {
        return Stream.of(
                arguments(items(SWORD, SWORD), "Item ID 'sword' is used twice"),
                arguments(items(new Item(" ", "Sword", null, null, null)), "Item ID is required"),
                arguments(items(new Item("sword", "", null, null, null)), "Item name is required"),
                arguments(items(new Item("sword", "x".repeat(121), null, null, null)), "at most 120 characters"),
                arguments(items(new Item("sword", "Sword", null, "other", null)), "action set that does not exist"),
                arguments(items(new Item("sword", "Sword", new Icon(1L, null), null, null)), "icon of item 'Sword'"),
                arguments(sets(STRIKE, STRIKE), "Action set ID 'strike' is used twice"),
                arguments(sets(new ActionSet("a", "A", null)), "unknown behavior"),
                arguments(sets(new ActionSet("a", "A", new Behavior("hook", "x", 1, Map.of()))), "unknown behavior"),
                arguments(sets(new ActionSet("a", "A", new Behavior("directional_contact", "", 1, Map.of()))), "contact tag"),
                arguments(sets(actionSet("a", -1, Map.of())), "Damage must be from 0 to 999"),
                arguments(sets(actionSet("a", 1000, Map.of())), "Damage must be from 0 to 999"),
                arguments(sets(actionSet("a", 1, null)), "no contact areas"),
                arguments(sets(actionSet("a", 1, Map.of("step", new Area(0, 0, 0, 1)))), "Contact area width"),
                arguments(sets(actionSet("a", 1, Map.of("step", new Area(-513, 0, 1, 1)))), "Contact area x"));
    }

    @ParameterizedTest
    @MethodSource
    void invalidEquipment(EquipmentData equipment, String reason) {
        assertThatIllegalArgumentException().isThrownBy(() -> EquipmentValidation.normalize(equipment)).withMessageContaining(reason);
    }

    @Test
    void acceptsEmptySlots() {
        assertThatCode(() -> EquipmentValidation.validateLoadout(loadout(null, null, null, null), EQUIPMENT)).doesNotThrowAnyException();
        assertThatCode(() -> EquipmentValidation.validateLoadout(
                loadout(List.of(new Binding("strike", "swing")), List.of("sword", "hammer"), null, "hammer"), EQUIPMENT))
                .doesNotThrowAnyException();
    }

    static Stream<Arguments> invalidLoadouts() {
        var binding = new Binding("strike", "swing");
        return Stream.of(
                arguments(loadout(List.of(), List.of("bow"), null, null), "owns an item that does not exist"),
                arguments(loadout(List.of(), List.of("sword", "sword"), null, null), "owns an item twice"),
                arguments(loadout(List.of(), List.of("sword"), "hammer", null), "does not own"),
                arguments(loadout(List.of(), List.of("sword"), "sword", "sword"), "only one slot"),
                arguments(loadout(List.of(), List.of("sword"), "sword"), "2 starting slots"),
                arguments(new LoadoutData(List.of(), List.of(), null), "2 starting slots"),
                arguments(loadout(List.of(new Binding("other", "swing")), List.of(), null, null), "action set that does not exist"),
                arguments(loadout(List.of(new Binding("strike", null)), List.of(), null, null), "Sprite action ID is required"),
                arguments(loadout(List.of(binding, binding), List.of(), null, null), "only one animation"));
    }

    @ParameterizedTest
    @MethodSource
    void invalidLoadouts(LoadoutData loadout, String reason) {
        assertThatIllegalArgumentException().isThrownBy(() -> EquipmentValidation.validateLoadout(loadout, EQUIPMENT))
                .withMessageContaining(reason);
    }
}
