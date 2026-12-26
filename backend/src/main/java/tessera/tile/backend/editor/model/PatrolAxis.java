package tessera.tile.backend.editor.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum PatrolAxis {
    HORIZONTAL("horizontal"),
    VERTICAL("vertical");

    private final String value;

    PatrolAxis(String value) {
        this.value = value;
    }

    @JsonValue
    public String getValue() {
        return value;
    }

    @JsonCreator
    public static PatrolAxis fromValue(String value) {
        for (PatrolAxis axis : values()) {
            if (axis.value.equals(value)) return axis;
        }
        throw new IllegalArgumentException("Unknown patrol axis: " + value);
    }
}
