package tessera.tile.backend.editor.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum EnemyMovementType {
    STAND("stand"),
    WANDER("wander"),
    PATROL("patrol");

    private final String value;

    EnemyMovementType(String value) {
        this.value = value;
    }

    @JsonValue
    public String getValue() {
        return value;
    }

    @JsonCreator
    public static EnemyMovementType fromValue(String value) {
        for (EnemyMovementType type : values()) {
            if (type.value.equals(value)) return type;
        }
        throw new IllegalArgumentException("Unknown movement: " + value);
    }
}
