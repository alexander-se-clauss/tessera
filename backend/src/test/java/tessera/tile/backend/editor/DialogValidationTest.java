package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class DialogValidationTest {

    static final String SHOP = """
            {"entryId": "hello", "nodes": [
              {"id": "thanks", "text": "Thank you!", "nextId": null},
              {"id": "hello", "text": "A potion?", "choices": [
                {"id": "buy", "label": "Buy", "nextId": "thanks", "failureId": "poor", "cost": 10,
                 "requires": {"itemId": "bottle", "checkpointId": 7, "minRupees": 20}},
                {"id": "leave", "label": "Leave"}]},
              {"id": "poor", "text": "Come back later.", "nextId": "hello"}]}
            """;

    static Map<String, Object> properties(String dialog) {
        try {
            return new ObjectMapper().readValue("{\"dialog\": %s}".formatted(dialog), new TypeReference<>() {
            });
        } catch (Exception exception) {
            throw new AssertionError(exception);
        }
    }

    private static void rejects(String dialog, String message) {
        assertThatIllegalArgumentException().isThrownBy(() -> DialogValidation.validate(properties(dialog))).withMessage(message);
    }

    /** One step with one answer that has these additional values. */
    private static String withChoice(String values) {
        return """
                {"entryId": "a", "nodes": [{"id": "a", "text": "Hi", "choices": [{"id": "x", "label": "Go"%s}]}]}
                """.formatted(values);
    }

    @Test
    void acceptsMessagesWithoutDialog() {
        DialogValidation.validate(Map.of());
        DialogValidation.validate(Map.of("text", "Beware!"));
        DialogValidation.validate(properties("null"));
    }

    @Test
    void acceptsAShopAndReturnsItsReferences() {
        var references = DialogValidation.validate(properties(SHOP));
        assertThat(references.items()).containsExactly(Map.entry("bottle", "Dialog step 2, answer 1"));
        assertThat(references.checkpoints()).containsExactly(Map.entry(7L, "Dialog step 2, answer 1"));
    }

    @Test
    void namesTheStepWithABrokenLink() {
        rejects("{\"entryId\": \"b\", \"nodes\": [{\"id\": \"a\", \"text\": \"Hi\"}]}",
                "The start of the dialog leads to a step that does not exist.");
        rejects("{\"entryId\": \"a\", \"nodes\": [{\"id\": \"a\", \"text\": \"Hi\", \"nextId\": \"b\"}]}",
                "Dialog step 1 leads to a step that does not exist.");
        rejects(withChoice(", \"nextId\": \"b\""), "Dialog step 1, answer 1 leads to a step that does not exist.");
        rejects(withChoice(", \"cost\": 1, \"failureId\": \"b\""), "Dialog step 1, answer 1 leads to a step that does not exist.");
    }

    @Test
    void rejectsDuplicateIds() {
        rejects("{\"entryId\": \"a\", \"nodes\": [{\"id\": \"a\", \"text\": \"Hi\"}, {\"id\": \"a\", \"text\": \"Bye\"}]}",
                "Dialog step 2 has the same ID as dialog step 1.");
        rejects(withChoice("}, {\"id\": \"x\", \"label\": \"Stay\""), "Dialog step 1, answer 2 has the same ID as another answer.");
    }

    @ParameterizedTest
    @ValueSource(strings = {"-1", "10000", "1.5", "\"5\"", "true", "99999999999999999999"})
    void rejectsInvalidAmounts(String amount) {
        rejects(withChoice(", \"cost\": " + amount), "Dialog step 1, answer 1: The cost must be a whole number from 0 to 9999.");
        rejects(withChoice(", \"requires\": {\"minRupees\": %s}".formatted(amount)),
                "Dialog step 1, answer 1: The minimum of rupees must be a whole number from 0 to 9999.");
    }

    @Test
    void acceptsAnswersWithoutCost() {
        DialogValidation.validate(properties(withChoice(", \"cost\": 0, \"requires\": {}")));
    }

    @Test
    void rejectsLoopsWithoutAnExit() {
        rejects("{\"entryId\": \"a\", \"nodes\": [{\"id\": \"a\", \"text\": \"Hi\", \"nextId\": \"a\"}]}",
                "Dialog step 1 never reaches an end. Add an answer or a next step that ends the dialog, also if a requirement is not met.");
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "\"cost\": 5",
            "\"requires\": {\"minRupees\": 5}",
            "\"requires\": {\"itemId\": \"bottle\"}",
            "\"requires\": {\"checkpointId\": 7}",
    })
    void rejectsAnExitThatARequirementCanClose(String gate) {
        String gated = withChoice(", \"failureId\": \"a\", " + gate);
        assertThatIllegalArgumentException().isThrownBy(() -> DialogValidation.validate(properties(gated)))
                .withMessageStartingWith("Dialog step 1 never reaches an end.");
        // Another answer always ends the dialog.
        DialogValidation.validate(properties(withChoice(", \"failureId\": \"a\", " + gate + "}, {\"id\": \"y\", \"label\": \"Leave\"")));
    }

    @Test
    void rejectsIncompleteSteps() {
        rejects("[]", "The dialog must be an object.");
        rejects("{\"entryId\": \"a\"}", "The dialog needs at least one step.");
        rejects("{\"nodes\": [{\"id\": \"a\", \"text\": \"Hi\"}]}", "The dialog needs a first step.");
        rejects("{\"entryId\": \"a\", \"nodes\": [null]}", "Dialog step 1 must be an object.");
        rejects("{\"entryId\": \"a\", \"nodes\": [{\"id\": \"a\", \"text\": \" \"}]}", "Dialog step 1: The text is required.");
        rejects("{\"entryId\": \"a\", \"nodes\": [{\"id\": \"a\", \"text\": \"Hi\", \"choices\": [{\"id\": \"x\"}]}]}",
                "Dialog step 1, answer 1: The text is required.");
        rejects("{\"entryId\": \"a\", \"nodes\": [{\"id\": \"a\", \"text\": \"Hi\", \"nextId\": \"a\", \"choices\": [{\"id\": \"x\", \"label\": \"Go\"}]}]}",
                "Dialog step 1 can have answers or a next step, but not both.");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            """
            "rewards":[{"itemType":"small_key","amount":0}]
            """,
            """
            "rewards":[{"itemType":"map","amount":2}]
            """,
            """
            "requests":[{"itemType":"heart","amount":1,"action":"check"}]
            """,
            """
            "requests":[{"itemType":"rupee","amount":1,"action":"handover"}],"cost":1
            """,
            """
            "requests":[{"itemType":"small_key","amount":1,"action":"check"}],"failureId":"a"
            """
    })
    void rejectsInvalidTrades(String fields) {
        var input = properties(withChoice("," + fields));
        assertThatIllegalArgumentException().isThrownBy(() -> DialogValidation.validate(input));
    }

    /** A step without answers that has these additional values, and a step "b" after it. */
    private static String withStep(String values) {
        return """
                {"entryId": "a", "nodes": [{"id": "a", "text": "The key?"%s}, {"id": "b", "text": "No"}]}
                """.formatted(values);
    }

    @Test
    void acceptsAStepThatChecksAndReturnsItsReferences() {
        var references = DialogValidation.validate(properties(withStep("""
                , "nextId": null, "failureId": "b", "requires": {"checkpointId": 7},
                "requests": [{"itemType": "equipment", "itemId": "key", "amount": 1, "action": "check"}], "rewards": [{"itemType": "rupee", "amount": 5}]
                """)));
        assertThat(references.items()).containsExactly(Map.entry("key", "Dialog step 1, requests entry 1"));
        assertThat(references.checkpoints()).containsExactly(Map.entry(7L, "Dialog step 1"));
    }

    @Test
    void rejectsStepsWhoseCheckLeadsNowhere() {
        String check = ", \"requests\": [{\"itemType\": \"small_key\", \"amount\": 1, \"action\": \"check\"}]";
        rejects(withStep(check + ", \"failureId\": \"gone\""), "Dialog step 1 leads to a step that does not exist.");
        rejects(withStep(check + ", \"failureId\": \"a\""),
                "Dialog step 1 never reaches an end. Add an answer or a next step that ends the dialog, also if a requirement is not met.");
        // Without a check, the failure target is never used.
        DialogValidation.validate(properties(withStep(", \"failureId\": \"a\"")));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "\"requests\": [{\"itemType\": \"small_key\", \"amount\": 1, \"action\": \"check\"}]",
            "\"rewards\": [{\"itemType\": \"heart\", \"amount\": 1}]",
            "\"requires\": {\"checkpointId\": 7}"
    })
    void rejectsConditionsAndRewardsNextToAnswers(String values) {
        rejects(withStep(", %s, \"choices\": [{\"id\": \"x\", \"label\": \"Go\"}]".formatted(values)),
                "Dialog step 1: Put conditions and rewards on the answers of this step.");
    }

    private static final String KEY = "\"requests\": [{\"itemType\": \"small_key\", \"amount\": 1, \"action\": \"check\"}]";
    private static final String PRICE = "\"requests\": [{\"itemType\": \"small_key\", \"amount\": 1, \"action\": \"handover\"}]";
    private static final String GIFT = "\"rewards\": [{\"itemType\": \"rupee\", \"amount\": 5}]";

    private static void rejectsRewards(String dialog, String message) {
        var properties = properties(dialog);
        // It is still a dialog that can be played.
        DialogValidation.validate(properties);
        assertThatIllegalArgumentException().isThrownBy(() -> DialogValidation.requireSeparateRewards(properties)).withMessage(message);
    }

    @Test
    void acceptsChecksAndRewardsAtTheirPlaces() {
        DialogValidation.requireSeparateRewards(Map.of("text", "Beware!"));
        for (String dialog : new String[] {SHOP, withStep(", \"nextId\": \"b\""), withStep(", \"nextId\": \"b\", " + KEY), withStep(", " + GIFT),
                withStep(", \"failureId\": \"b\", " + PRICE + ", " + GIFT), withChoice(", \"cost\": 5, " + GIFT),
                withChoice(", " + GIFT + "}, {\"id\": \"y\", \"label\": \"Leave\"")}) {
            DialogValidation.validate(properties(dialog));
            DialogValidation.requireSeparateRewards(properties(dialog));
        }
    }

    @Test
    void rejectsChecksNextToRewards() {
        String message = "Dialog step 1: A step and its answers can check something or give a reward, but not both.";
        rejectsRewards(withStep(", " + KEY + ", " + GIFT), message);
        rejectsRewards(withChoice(", \"requires\": {\"checkpointId\": 7}, " + GIFT), message);
        rejectsRewards(withChoice(", " + GIFT + "}, {\"id\": \"y\", \"label\": \"Show\", \"requires\": {\"minRupees\": 5}"), message);
    }

    @Test
    void rejectsRewardsBeforeAnotherStep() {
        rejectsRewards(withStep(", \"nextId\": \"b\", " + GIFT), "Dialog step 1: A reward can only be given where the dialog ends.");
        rejectsRewards("""
                {"entryId": "a", "nodes": [{"id": "a", "text": "Hi", "choices": [{"id": "x", "label": "Go", "nextId": "b", %s, %s}]}, {"id": "b", "text": "Bye"}]}
                """.formatted(PRICE, GIFT), "Dialog step 1, answer 1: A reward can only be given where the dialog ends.");
    }
}
