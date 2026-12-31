package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import tessera.tile.backend.editor.tileset.SpriteActionValidation;
import tessera.tile.backend.editor.tileset.SpritePartValidation;
import tessera.tile.backend.editor.model.SpriteActionData;

class SpriteActionValidationTest {
    private static final String FRAME = "{'col':0,'row':0,'spanX':1,'spanY':1,'offsetX':0,'offsetY':0,'pixelX':3,'pixelY':4,'pixelW':6,'pixelH':11,'duration':150}";

    /** Reads metadata like a request does. Single quotes stand for double quotes. */
    static Map<String, Object> metadata(String actions) {
        try {
            return new ObjectMapper().readValue("{'actions': %s}".formatted(actions).replace('\'', '"'), new TypeReference<>() {
            });
        } catch (Exception exception) {
            throw new AssertionError(exception);
        }
    }

    static String action(String sequences) {
        return "[{'id':'swing','name':'Swing','sequences':{%s}}]".formatted(sequences);
    }

    static String step(String id, String held) {
        return "{'id':'%s','duration':80,'body':null,'held':%s}".formatted(id, held);
    }

    static String held(Long spriteId, int offsetX, String order) {
        return "{'spriteId':%d,'frame':%s,'offsetX':%d,'offsetY':0,'order':'%s'}".formatted(spriteId, FRAME, offsetX, order);
    }

    private static void validate(String actions) {
        SpriteActionValidation.validate(SpriteActionData.fromMetadata(metadata(actions)));
    }

    @Test
    void acceptsMissingActionsAndIncompleteOnes() {
        assertThat(SpriteActionData.fromMetadata(null)).isEmpty();
        assertThat(SpriteActionData.fromMetadata(Map.of("states", List.of()))).isEmpty();
        assertThatCode(() -> validate(action(""))).doesNotThrowAnyException();
        assertThatCode(() -> validate(action("'up':{'steps':[]}"))).doesNotThrowAnyException();
    }

    @Test
    void acceptsOwnAndLinkedSides() {
        String right = "'right':{'steps':[" + step("r", held(7L, -5, "back")) + "]}";
        assertThatCode(() -> validate(action(right + ",'left':{'mirrorOf':'right'}"))).doesNotThrowAnyException();
        assertThatCode(() -> validate(action(right + ",'left':{'steps':[" + step("l", "null") + "]}"))).doesNotThrowAnyException();
        assertThat(SpritePartValidation.spriteIds(metadata(action(right)))).containsExactly(7L);
    }

    @ParameterizedTest
    @CsvSource({"left,right", "right,left", "up,down", "down,up"})
    void acceptsALinkToTheOppositeSide(String facing, String source) {
        String sequences = "'%s':{'mirrorOf':'%s'},'%s':{'steps':[%s]}".formatted(facing, source, source, step("s", "null"));
        assertThatCode(() -> validate(action(sequences))).doesNotThrowAnyException();
    }

    @Test
    void acceptsFlippedAndMovedFrames() {
        String step = "{'id':'l','duration':80,'body':%s,'flipBody':true,'flipBodyY':true,'bodyOffsetX':-512,'bodyOffsetY':512,'held':%s}".formatted(
                FRAME, held(7L, -5, "back").replace("'order'", "'flip':true,'flipY':true,'order'"));
        assertThatCode(() -> validate(action("'left':{'steps':[" + step + "]}"))).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '"', value = {
        "'left':{'mirrorOf':'right'}|cannot mirror 'right'",
        "'left':{'mirrorOf':'right'},'right':{'mirrorOf':'left'}|cannot mirror",
        "'left':{'mirrorOf':'left'}|cannot mirror 'left'",
        "'left':{'mirrorOf':'right'},'right':{'steps':[]}|cannot mirror 'right'",
        "'up':{'mirrorOf':'right'},'right':{'steps':[{'id':'r','duration':80}]}|cannot mirror 'right' for 'up'",
        "'up':{'mirrorOf':'down'}|cannot mirror 'down'",
        "'up':{'mirrorOf':'down'},'down':{'mirrorOf':'up'}|cannot mirror",
        "'left':{}|either steps or a mirrored side",
        "'left':{'steps':[],'mirrorOf':'right'}|either steps or a mirrored side",
        "'north':{'steps':[]}|unknown direction 'north'",
    })
    void rejectsInvalidSequences(String sequences, String reason) {
        assertThatIllegalArgumentException().isThrownBy(() -> validate(action(sequences))).withMessageContaining(reason);
    }

    @Test
    void rejectsInvalidSteps() {
        assertInvalidSteps(step("a", "null") + "," + step("a", "null"), "Step ID 'a' is used twice");
        assertInvalidSteps(step("", "null"), "Step ID is required");
        assertInvalidSteps(step("a", "null").replace("80", "0"), "Step duration");
        assertInvalidSteps(step("a", held(null, 513, "back")), "Held art offsetX");
        assertInvalidSteps(step("a", "null").replace("'body'", "'bodyOffsetX':-513,'body'"), "Pose offsetX");
        assertInvalidSteps(step("a", "null").replace("'body'", "'bodyOffsetY':513,'body'"), "Pose offsetY");
        assertInvalidSteps(step("a", held(null, 0, "middle")), "in front or in the back");
        assertInvalidSteps(step("a", "{'offsetX':0,'offsetY':0,'order':'back'}"), "needs a frame");
        assertInvalidSteps("{'id':{}}", "Failed to deserialize");
    }

    @Test
    void checksThePartsAfterTheHeldArt() {
        String valid = stepWithParts(held(7L, -5, "back"), held(8L, 512, "front") + "," + held(null, 0, "back"));
        assertThatCode(() -> validate(action("'up':{'steps':[" + valid + "]}"))).doesNotThrowAnyException();
        assertThat(SpritePartValidation.spriteIds(metadata(action("'up':{'steps':[" + valid + "]}")))).containsExactlyInAnyOrder(7L, 8L);

        assertInvalidSteps(stepWithParts("null", held(8L, 513, "front")), "Held art offsetX");
        assertInvalidSteps(stepWithParts("null", held(8L, 0, "middle")), "in front or in the back");
        assertInvalidSteps(stepWithParts("null", "null"), "needs a frame");
        assertInvalidSteps(stepWithParts("null", held(8L, 0, "front").replace("'pixelW':6", "'pixelW':0")), "is empty");
        assertInvalidSteps(stepWithParts(held(7L, 0, "back"), String.join(",", Collections.nCopies(16, held(8L, 0, "front")))), "at most 16 parts");
    }

    private static String stepWithParts(String held, String parts) {
        return step("s", held).replace("'body'", "'parts':[%s],'body'".formatted(parts));
    }

    @Test
    void stepsAreUniqueInTheWholeSprite() {
        String first = action("'up':{'steps':[" + step("a", "null") + "]}");
        String second = first.replace("swing", "stab").substring(1);
        assertThatIllegalArgumentException().isThrownBy(() -> validate(first.substring(0, first.length() - 1) + "," + second))
                .withMessageContaining("Step ID 'a' is used twice");
    }

    private static void assertInvalidSteps(String steps, String reason) {
        assertThatIllegalArgumentException().isThrownBy(() -> validate(action("'up':{'steps':[" + steps + "]}")))
                .withMessageContaining(reason);
    }
}
