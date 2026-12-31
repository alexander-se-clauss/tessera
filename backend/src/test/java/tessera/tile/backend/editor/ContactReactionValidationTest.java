package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import tessera.tile.backend.editor.tileset.ContactReactionValidation;

class ContactReactionValidationTest {

    /** The settings of one tile with the states "whole" and "cut". Single quotes stand for double quotes. */
    private static List<Map<String, Object>> groups(String reactions) {
        String json = """
                [{'id': 'plants'}, {'metadata': {'tileOverrides': {'1': {'solid': true}, '2': {
                  'stateDefs': [{'id': 'whole'}, {'id': 'cut'}], 'contactReactions': %s}}}}]""".formatted(reactions);
        try {
            return new ObjectMapper().readValue(json.replace('\'', '"'), new TypeReference<>() {});
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException(exception);
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "null",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': []}",
            "{'destructible': false, 'hitPoints': 999, 'defeatStateId': 'cut', 'responses': [{'contactTag': 'blade', 'type': 'damage'},"
                    + " {'contactTag': 'Blade', 'type': 'ignore'}, {'contactTag': 'fire', 'type': 'switch_state', 'stateId': 'cut'}]}",
            "{'destructible': true, 'hitPoints': 3, 'defeatStateId': null, 'responses': [{'contactTag': 'blade', 'type': 'damage'},"
                    + " {'contactTag': 'fire', 'type': 'destroy'}, {'contactTag': 'song', 'type': 'destroy'}]}",
            "{'destructible': false, 'hitPoints': 3, 'defeatStateId': 'cut', 'responses': [{'contactTag': 'fire', 'type': 'destroy'}]}",
            "{'destructible': true, 'hitPoints': 1, 'defeatStateId': null, 'resetBehavior': 'never', 'responses': []}",
            "{'destructible': true, 'hitPoints': 1, 'defeatStateId': null, 'resetBehavior': 'on_room_exit', 'responses': []}",
            "{'destructible': true, 'hitPoints': 1, 'defeatStateId': null, 'resetBehavior': 'on_group_exit', 'responses': []}",
            "{'destructible': true, 'hitPoints': 1, 'defeatStateId': null, 'resetBehavior': 'on_respawn', 'responses': []}",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': [], 'destructionEffect': null}",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': [], 'destructionEffect': {'spriteId': 3, 'stateId': 'puff', 'offsetX': -512, 'offsetY': 512}}",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': [], 'destructionEffect': {'spriteId': 3000000000, 'stateId': 'puff', 'offsetX': 0, 'offsetY': 0}}",
    })
    void acceptsValidReactions(String reactions) {
        assertThatCode(() -> ContactReactionValidation.requireValid(groups(reactions))).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '"', value = {
            "'yes' | need a list of responses",
            "{'destructible': false, 'hitPoints': 1} | need a list of responses",
            "{'destructible': false, 'hitPoints': 0, 'responses': []} | Hit points",
            "{'destructible': false, 'hitPoints': 1000, 'responses': []} | Hit points",
            "{'destructible': false, 'hitPoints': 1.5, 'responses': []} | Hit points",
            "{'responses': []} | Hit points",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': 'gone', 'responses': []} | state after the destruction",
            "{'destructible': true, 'hitPoints': 1, 'defeatStateId': 'gone', 'responses': []} | state after the destruction",
            "{'destructible': true, 'hitPoints': 1, 'responses': []} | needs an outcome",
            "{'hitPoints': 1, 'defeatStateId': null, 'responses': []} | must be true or false",
            "{'destructible': 'yes', 'hitPoints': 1, 'defeatStateId': null, 'responses': []} | must be true or false",
            "{'destructible': false, 'hitPoints': 1, 'resetBehavior': 'sometimes', 'responses': []} | reset behavior of a tile is unknown",
            "{'destructible': false, 'hitPoints': 1, 'resetBehavior': 1, 'responses': []} | reset behavior of a tile is unknown",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': [], 'destructionEffect': 'puff'} | needs a sprite and a state",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': [], 'destructionEffect': {'stateId': 'puff', 'offsetX': 0, 'offsetY': 0}} | needs a sprite and a state",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': [], 'destructionEffect': {'spriteId': '3', 'stateId': 'puff', 'offsetX': 0, 'offsetY': 0}} | needs a sprite and a state",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': [], 'destructionEffect': {'spriteId': 3, 'stateId': ' ', 'offsetX': 0, 'offsetY': 0}} | needs a sprite and a state",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': [], 'destructionEffect': {'spriteId': 3, 'stateId': 'puff', 'offsetX': 0}} | offset of a destruction effect",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': [], 'destructionEffect': {'spriteId': 3, 'stateId': 'puff', 'offsetX': 0.5, 'offsetY': 0}} | offset of a destruction effect",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': [], 'destructionEffect': {'spriteId': 3, 'stateId': 'puff', 'offsetX': 513, 'offsetY': 0}} | offset of a destruction effect",
            "{'destructible': false, 'hitPoints': 1, 'defeatStateId': null, 'responses': [], 'destructionEffect': {'spriteId': 3, 'stateId': 'puff', 'offsetX': 0, 'offsetY': -513}} | offset of a destruction effect",
            "{'destructible': false, 'hitPoints': 1, 'responses': [{'type': 'damage'}]} | needs a contact tag",
            "{'destructible': false, 'hitPoints': 1, 'responses': [{'contactTag': ' ', 'type': 'damage'}]} | needs a contact tag",
            "{'destructible': false, 'hitPoints': 1, 'responses': [{'contactTag': 'a', 'type': 'damage'}, {'contactTag': 'a', 'type': 'ignore'}]} | used twice",
            "{'destructible': false, 'hitPoints': 1, 'responses': [{'contactTag': 'a', 'type': 'explode'}]} | is unknown",
            "{'destructible': false, 'hitPoints': 1, 'responses': [{'contactTag': 'a', 'type': 'switch_state'}]} | does not exist",
            "{'destructible': false, 'hitPoints': 1, 'responses': [{'contactTag': 'a', 'type': 'switch_state', 'stateId': 'gone'}]} | does not exist",
    })
    void rejectsInvalidReactions(String reactions, String message) {
        assertThatThrownBy(() -> ContactReactionValidation.requireValid(groups(reactions)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining(message);
    }
}
