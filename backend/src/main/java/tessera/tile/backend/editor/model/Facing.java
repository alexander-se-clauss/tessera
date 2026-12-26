package tessera.tile.backend.editor.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum Facing {
    UP("up"),
    DOWN("down"),
    LEFT("left"),
    RIGHT("right");

    private final String value;

    Facing(String value) {
        this.value = value;
    }

    @JsonValue
    public String getValue() {
        return value;
    }

    @JsonCreator
    public static Facing fromValue(String value) {
        for (Facing facing : values()) {
            if (facing.value.equals(value)) return facing;
        }
        throw new IllegalArgumentException("Unknown direction: " + value);
    }
}
