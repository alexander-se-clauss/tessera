package tessera.tile.backend.editor.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

/** When a defeated enemy is back. The names are those of the reset behavior of objects. */
public enum EnemyReturn {
    NEVER("never"),
    ON_ROOM_EXIT("on_room_exit"),
    ON_RESPAWN("on_respawn");

    private final String value;

    EnemyReturn(String value) {
        this.value = value;
    }

    @JsonValue
    public String getValue() {
        return value;
    }

    @JsonCreator
    public static EnemyReturn fromValue(String value) {
        for (EnemyReturn moment : values()) {
            if (moment.value.equals(value)) return moment;
        }
        throw new IllegalArgumentException("Unknown return: " + value);
    }
}
