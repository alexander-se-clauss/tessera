package tessera.tile.backend.editor.model;

import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Locale;

/** What a clip is for. Music loops and can be long, effects are short. */
public enum AudioKind {
    MUSIC(10),
    EFFECT(2);

    private final int maxMegabytes;

    AudioKind(int maxMegabytes) {
        this.maxMegabytes = maxMegabytes;
    }

    public int maxMegabytes() {
        return maxMegabytes;
    }

    @JsonValue
    public String value() {
        return name().toLowerCase(Locale.ROOT);
    }

    public static AudioKind from(String value) {
        for (AudioKind kind : values()) {
            if (kind.value().equals(value)) return kind;
        }
        throw new IllegalArgumentException("The kind of a clip must be music or effect.");
    }
}
