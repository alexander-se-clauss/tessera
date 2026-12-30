package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class DropValidationTest {

    /** Single quotes stand for double quotes. */
    private static Object json(String value) {
        try {
            return new ObjectMapper().readValue(value.replace('\'', '"'), Object.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException(exception);
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "null",
            "{'heart': 0, 'rupee1': 0, 'rupee5': 0, 'rupee10': 0}",
            "{'heart': 25, 'rupee1': 6, 'rupee5': 3, 'rupee10': 1}",
            "{'heart': 0, 'rupee1': 0, 'rupee5': 0, 'rupee10': 100}",
            "{'heart': 25, 'rupee1': 25, 'rupee5': 25, 'rupee10': 25}",
    })
    void acceptsValidChances(String drops) {
        assertThatCode(() -> DropValidation.requireValid(json(drops), "a tile")).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '"', value = {
            "'often' | need a chance",
            "{'heart': 25, 'rupee1': 6, 'rupee5': 3} | need a chance",
            "{'heart': 25, 'rupee1': 6, 'rupee5': 3, 'rupee10': 1, 'rupee20': 1} | nothing else",
            "{'heart': 0.5, 'rupee1': 0, 'rupee5': 0, 'rupee10': 0} | whole percentages",
            "{'heart': 25.0, 'rupee1': 0, 'rupee5': 0, 'rupee10': 0} | whole percentages",
            "{'heart': '25', 'rupee1': 0, 'rupee5': 0, 'rupee10': 0} | whole percentages",
            "{'heart': null, 'rupee1': 0, 'rupee5': 0, 'rupee10': 0} | whole percentages",
            "{'heart': -1, 'rupee1': 0, 'rupee5': 0, 'rupee10': 0} | whole percentages",
            "{'heart': 101, 'rupee1': 0, 'rupee5': 0, 'rupee10': 0} | whole percentages",
            "{'heart': 50, 'rupee1': 50, 'rupee5': 0, 'rupee10': 1} | more than 100%",
    })
    void rejectsInvalidChances(String drops, String message) {
        assertThatThrownBy(() -> DropValidation.requireValid(json(drops), "a tile"))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining(message);
    }
}
