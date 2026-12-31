package tessera.tile.backend.editor;

import java.util.Map;

/**
 * Rejects fields that the editor had before in the free-form JSON of a request. They would be stored without an effect, so
 * a browser tab from before an update would lose what they mean without a message. Null has no meaning and is accepted.
 * Fields of a request record that do not exist are ignored, see {@code docs/architecture/backend.md}.
 */
public final class ObsoleteFields {

    private ObsoleteFields() {
    }

    /** @param owner what has the values, for the message */
    public static void reject(Map<?, ?> values, String owner, String... fields) {
        for (String field : fields) {
            if (values.get(field) != null) throw obsolete("field \"%s\"".formatted(field), owner);
        }
    }

    /** For a value of a current field. */
    static void rejectValue(Object value, String owner, String obsolete) {
        if (obsolete.equals(value)) throw obsolete("setting \"%s\"".formatted(obsolete), owner);
    }

    private static IllegalArgumentException obsolete(String what, String owner) {
        return new IllegalArgumentException("The %s of %s is not supported anymore. Reload the editor.".formatted(what, owner));
    }
}
