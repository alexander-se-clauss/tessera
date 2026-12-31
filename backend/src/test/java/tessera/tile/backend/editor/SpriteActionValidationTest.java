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

    static String step(String id, String... parts) {
        return "{'id':'%s','duration':80,'body':null,'parts':[%s]}".formatted(id, String.join(",", parts));
    }

    static String part(Long spriteId, int offsetX, String order) {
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
        String right = "'right':{'steps':[" + step("r", part(7L, -5, "back")) + "]}";
        assertThatCode(() -> validate(action(right + ",'left':{'mirrorOf':'right'}"))).doesNotThrowAnyException();
        assertThatCode(() -> validate(action(right + ",'left':{'steps':[" + step("l") + "]}"))).doesNotThrowAnyException();
        assertThat(SpritePartValidation.spriteIds(metadata(action(right)))).containsExactly(7L);
    }

    @ParameterizedTest
    @CsvSource({"left,right", "right,left", "up,down", "down,up"})
    void acceptsALinkToTheOppositeSide(String facing, String source) {
        String sequences = "'%s':{'mirrorOf':'%s'},'%s':{'steps':[%s]}".formatted(facing, source, source, step("s"));
        assertThatCode(() -> validate(action(sequences))).doesNotThrowAnyException();
    }

    @Test
    void acceptsFlippedAndMovedFrames() {
        String step = "{'id':'l','duration':80,'body':%s,'flipBody':true,'flipBodyY':true,'bodyOffsetX':-512,'bodyOffsetY':512,'parts':[%s]}".formatted(
                FRAME, part(7L, -5, "back").replace("'order'", "'flip':true,'flipY':true,'order'"));
        assertThatCode(() -> validate(action("'left':{'steps':[" + step + "]}"))).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '"', value = {
        "'left':{'mirrorOf':'right'}|cannot mirror 'right'",
        "'left':{'mirrorOf':'right'},'right':{'mirrorOf':'left'}|cannot mirror",
        "'left':{'mirrorOf':'left'}|cannot mirror 'left'",
        "'left':{'mirrorOf':'right'},'right':{'steps':[]}|cannot mirror 'right'",
        "'up':{'mirrorOf':'right'},'right':{'steps':[{'id':'r','duration':80,'parts':[]}]}|cannot mirror 'right' for 'up'",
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
        assertInvalidSteps(step("a") + "," + step("a"), "Step ID 'a' is used twice");
        assertInvalidSteps(step(""), "Step ID is required");
        assertInvalidSteps(step("a").replace("80", "0"), "Step duration");
        assertInvalidSteps(step("a", part(null, 513, "back")), "Held art offsetX");
        assertInvalidSteps(step("a").replace("'body'", "'bodyOffsetX':-513,'body'"), "Pose offsetX");
        assertInvalidSteps(step("a").replace("'body'", "'bodyOffsetY':513,'body'"), "Pose offsetY");
        assertInvalidSteps(step("a", part(null, 0, "middle")), "in front or in the back");
        assertInvalidSteps(step("a", "{'offsetX':0,'offsetY':0,'order':'back'}"), "needs a frame");
        assertInvalidSteps("{'id':{}}", "Failed to deserialize");
    }

    @Test
    void checksAllPartsInTheirOrder() {
        String valid = step("s", part(7L, -5, "back"), part(8L, 512, "front"), part(null, 0, "back"));
        assertThatCode(() -> validate(action("'up':{'steps':[" + valid + "]}"))).doesNotThrowAnyException();
        assertThat(SpritePartValidation.spriteIds(metadata(action("'up':{'steps':[" + valid + "]}")))).containsExactlyInAnyOrder(7L, 8L);

        String first = part(7L, 0, "back");
        assertInvalidSteps(step("s", first, part(8L, 513, "front")), "Held art offsetX");
        assertInvalidSteps(step("s", first, part(8L, 0, "middle")), "in front or in the back");
        assertInvalidSteps(step("s", first, "null"), "needs a frame");
        assertInvalidSteps(step("s", first, part(8L, 0, "front").replace("'pixelW':6", "'pixelW':0")), "is empty");
        String[] sixteen = Collections.nCopies(16, first).toArray(String[]::new);
        assertThatCode(() -> validate(action("'up':{'steps':[" + step("s", sixteen) + "]}"))).doesNotThrowAnyException();
        assertInvalidSteps(step("s", Collections.nCopies(17, first).toArray(String[]::new)), "at most 16 parts");
    }

    @Test
    void rejectsAStepWithoutAListOfParts() {
        assertInvalidSteps("{'id':'a','duration':80,'body':null}", "Step parts are missing");
        assertInvalidSteps("{'id':'a','duration':80,'body':null,'held':null,'parts':[]}", "Failed to deserialize");
    }

    @Test
    void stepsAreUniqueInTheWholeSprite() {
        String first = action("'up':{'steps':[" + step("a") + "]}");
        String second = first.replace("swing", "stab").substring(1);
        assertThatIllegalArgumentException().isThrownBy(() -> validate(first.substring(0, first.length() - 1) + "," + second))
                .withMessageContaining("Step ID 'a' is used twice");
    }

    private static void assertInvalidSteps(String steps, String reason) {
        assertThatIllegalArgumentException().isThrownBy(() -> validate(action("'up':{'steps':[" + steps + "]}")))
                .withMessageContaining(reason);
    }
}
