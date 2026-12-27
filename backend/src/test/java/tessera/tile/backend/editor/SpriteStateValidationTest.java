package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tessera.tile.backend.editor.tileset.SpriteStateValidation;

class SpriteStateValidationTest {
    private static final String LEFT = "{'id':'l','name':'walk_left','frames':[{}]}";
    private static final String RIGHT = "{'id':'r','name':'walk_right','frames':[],'mirrorOf':'l'}";

    /** Single quotes stand for double quotes. */
    private static void validate(String states) {
        try {
            SpriteStateValidation.validate(new ObjectMapper().readValue("{'states': %s}".formatted(states).replace('\'', '"'),
                    new TypeReference<Map<String, Object>>() {
                    }));
        } catch (com.fasterxml.jackson.core.JsonProcessingException exception) {
            throw new AssertionError(exception);
        }
    }

    @Test
    void acceptsLinksAndEverythingWithoutOne() {
        assertThatCode(() -> validate("[" + LEFT + "," + RIGHT + "]")).doesNotThrowAnyException();
        assertThatCode(() -> validate("[" + RIGHT + "," + LEFT + "]")).doesNotThrowAnyException();
        assertThatCode(() -> validate("[{'name':'idle','frames':[]}, 3, null]")).doesNotThrowAnyException();
        assertThatCode(() -> validate("null")).doesNotThrowAnyException();
        assertThatCode(() -> SpriteStateValidation.validate(Map.of())).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "",
        "{'id':'l','name':'walk_left','frames':[]},",
        "{'id':'l','name':'walk_left','frames':[{}],'mirrorOf':'r'},"
    })
    void rejectsALinkToNothing(String source) {
        assertThatIllegalArgumentException().isThrownBy(() -> validate("[" + source + RIGHT + "]"))
                .withMessageContaining("can only mirror another state");
    }
}
