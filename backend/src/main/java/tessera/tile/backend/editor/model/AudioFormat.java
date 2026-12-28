package tessera.tile.backend.editor.model;

import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Locale;

public enum AudioFormat {
    MP3,
    WAV,
    OGG;

    /** Also the extension of the stored file, which decides about its MIME type. */
    @JsonValue
    public String value() {
        return name().toLowerCase(Locale.ROOT);
    }
}
