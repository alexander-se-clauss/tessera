package tessera.tile.backend.editor;

import static tessera.tile.backend.editor.EquipmentValidation.requireId;
import static tessera.tile.backend.editor.EquipmentValidation.requireName;
import static tessera.tile.backend.editor.EquipmentValidation.requireRange;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import tessera.tile.backend.editor.model.EnemyAttackData;
import tessera.tile.backend.editor.model.EnemyAttackData.Entry;
import tessera.tile.backend.editor.model.SpriteActionData;
import tessera.tile.backend.editor.model.SpriteActionData.Step;

/** Rules for the attacks of an enemy type. */
final class EnemyAttackValidation {

    private static final int MAX_ATTACKS = 20;
    private static final int MAX_ENTRIES = 50;
    private static final double MIN_RANGE = 0.1;
    private static final double MAX_RANGE = 20;
    private static final int MAX_COOLDOWN = 60_000;
    private static final int MAX_PAUSE = 10_000;
    /** Half hearts, as for the damage on touch. */
    private static final int MAX_DAMAGE = 40;

    private EnemyAttackValidation() {
    }

    /** Returns the attacks without values that do not belong to the type of an entry. */
    static List<EnemyAttackData> normalize(List<EnemyAttackData> attacks) {
        if (attacks.size() > MAX_ATTACKS) throw new IllegalArgumentException("An enemy can have at most %d attacks.".formatted(MAX_ATTACKS));
        Set<String> ids = new HashSet<>();
        return attacks.stream().map(attack -> normalize(attack, ids)).toList();
    }

    private static EnemyAttackData normalize(EnemyAttackData attack, Set<String> ids) {
        if (attack == null) throw new IllegalArgumentException("Attack is missing.");
        requireId(attack.id(), "Attack", ids);
        requireName(attack.name(), "Attack");
        if (!(attack.range() >= MIN_RANGE && attack.range() <= MAX_RANGE)) {
            throw new IllegalArgumentException("The range of an attack must be from 0.1 to 20.");
        }
        requireRange(attack.cooldown(), 0, MAX_COOLDOWN, "Cooldown");
        List<Entry> sequence = attack.sequence() == null ? List.of() : attack.sequence();
        if (sequence.size() > MAX_ENTRIES) {
            throw new IllegalArgumentException("Attack '%s' can have at most %d entries.".formatted(attack.name(), MAX_ENTRIES));
        }
        List<Entry> entries = sequence.stream().map(entry -> normalize(entry, attack.name())).toList();
        if (entries.stream().noneMatch(EnemyAttackValidation::isAction)) {
            throw new IllegalArgumentException("Attack '%s' needs at least one action.".formatted(attack.name()));
        }
        return new EnemyAttackData(attack.id(), attack.name(), attack.range(), attack.cooldown(), entries);
    }

    private static Entry normalize(Entry entry, String attackName) {
        if (entry != null && EnemyAttackData.PAUSE.equals(entry.type())) {
            if (entry.duration() == null) throw new IllegalArgumentException("A pause of attack '%s' needs a duration.".formatted(attackName));
            requireRange(entry.duration(), 1, MAX_PAUSE, "Pause");
            return Entry.pause(entry.duration());
        }
        if (entry == null || !isAction(entry)) {
            throw new IllegalArgumentException("Attack '%s' has an unknown entry.".formatted(attackName));
        }
        requireId(entry.spriteActionId(), "Sprite action", new HashSet<>());
        if (entry.damage() == null) throw new IllegalArgumentException("An action of attack '%s' needs a damage.".formatted(attackName));
        requireRange(entry.damage(), 0, MAX_DAMAGE, "Damage of an attack");
        EquipmentValidation.validateContactAreas(entry.contactAreas(), "Attack '%s'".formatted(attackName));
        return Entry.action(entry.spriteActionId(), entry.damage(), entry.contactAreas());
    }

    /** A link that the same attack already had can be broken, for example after another sprite was chosen. */
    static void requireLinks(List<EnemyAttackData> attacks, List<EnemyAttackData> stored, List<SpriteActionData> actions) {
        Map<String, Set<String>> stepsByAction = actions.stream()
                .collect(Collectors.toMap(SpriteActionData::id, EnemyAttackValidation::stepIds));
        Set<Link> known = links(stored);
        for (EnemyAttackData attack : attacks) {
            for (Link link : links(List.of(attack))) {
                Set<String> steps = stepsByAction.get(link.spriteActionId());
                boolean exists = steps != null && (link.stepId() == null || steps.contains(link.stepId()));
                if (!exists && !known.contains(link)) {
                    throw new IllegalArgumentException(link.stepId() == null
                            ? "Attack '%s' uses an animation that the sprite does not have.".formatted(attack.name())
                            : "Attack '%s' has a contact area for a step that does not exist.".formatted(attack.name()));
                }
            }
        }
    }

    /** From an attack to a sprite action, or to one of its steps. */
    private record Link(String attackId, String spriteActionId, String stepId) {
    }

    private static Set<Link> links(List<EnemyAttackData> attacks) {
        Set<Link> links = new HashSet<>();
        for (EnemyAttackData attack : attacks) {
            for (Entry entry : attack.sequence()) {
                if (!isAction(entry)) continue;
                links.add(new Link(attack.id(), entry.spriteActionId(), null));
                entry.contactAreas().keySet().forEach(stepId -> links.add(new Link(attack.id(), entry.spriteActionId(), stepId)));
            }
        }
        return links;
    }

    private static Set<String> stepIds(SpriteActionData action) {
        if (action.sequences() == null) return Set.of();
        return action.sequences().values().stream()
                .filter(sequence -> sequence.steps() != null)
                .flatMap(sequence -> sequence.steps().stream())
                .map(Step::id)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
    }

    private static boolean isAction(Entry entry) {
        return EnemyAttackData.ACTION.equals(entry.type());
    }
}
