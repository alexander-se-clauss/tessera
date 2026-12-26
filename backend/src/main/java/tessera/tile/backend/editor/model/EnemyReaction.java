package tessera.tile.backend.editor.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

/** What an enemy does when it notices the player. */
public enum EnemyReaction {
    TURN("turn"),
    FOLLOW("follow");

    private final String value;

    EnemyReaction(String value) {
        this.value = value;
    }

    @JsonValue
    public String getValue() {
        return value;
    }

    @JsonCreator
    public static EnemyReaction fromValue(String value) {
        for (EnemyReaction reaction : values()) {
            if (reaction.value.equals(value)) return reaction;
        }
        throw new IllegalArgumentException("Unknown reaction: " + value);
    }
}
