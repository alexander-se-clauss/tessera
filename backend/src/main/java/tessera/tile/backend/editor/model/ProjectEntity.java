package tessera.tile.backend.editor.model;

import tessera.tile.backend.auth.UserAccount;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.Map;
import org.hibernate.annotations.ColumnTransformer;
import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.Formula;

/** Updates only changed columns, so that parallel changes of different settings do not overwrite each other. */
@Entity
@DynamicUpdate
@Table(name = "project")
public class ProjectEntity extends TimestampedEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private UserAccount owner;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Convert(converter = EntryPointJsonConverter.class)
    @Column(name = "entry_point", columnDefinition = "jsonb")
    @ColumnTransformer(write = "?::jsonb")
    private EntryPointData entryPoint;

    @Convert(converter = PlayerConfigJsonConverter.class)
    @Column(name = "player_config", columnDefinition = "jsonb")
    @ColumnTransformer(write = "?::jsonb")
    private PlayerConfigData playerConfig;

    @Convert(converter = EquipmentJsonConverter.class)
    @Column(name = "equipment", columnDefinition = "jsonb")
    @ColumnTransformer(write = "?::jsonb")
    private EquipmentData equipment;

    @Convert(converter = HudSettingsJsonConverter.class)
    @Column(name = "hud_settings", columnDefinition = "jsonb")
    @ColumnTransformer(write = "?::jsonb")
    private HudSettingsData hudSettings;

    @Convert(converter = SoundsJsonConverter.class)
    @Column(name = "sounds", nullable = false, columnDefinition = "jsonb")
    @ColumnTransformer(write = "?::jsonb")
    private Map<String, String> sounds = Map.of();

    @Convert(converter = StoryJsonConverter.class)
    @Column(name = "story", columnDefinition = "jsonb")
    @ColumnTransformer(write = "?::jsonb")
    private StoryData story;

    @Formula("(select min(g.id) from map_groups g where g.project_id = id and g.is_overworld)")
    private Long overworldGroupId;

    public Long getId() { return id; }

    public UserAccount getOwner() { return owner; }
    public void setOwner(UserAccount owner) { this.owner = owner; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public EntryPointData getEntryPoint() { return entryPoint; }
    public void setEntryPoint(EntryPointData entryPoint) { this.entryPoint = entryPoint; }

    public PlayerConfigData getPlayerConfig() { return playerConfig; }
    public void setPlayerConfig(PlayerConfigData playerConfig) { this.playerConfig = playerConfig; }

    /** Never null. */
    public EquipmentData getEquipment() { return equipment == null ? EquipmentData.EMPTY : equipment; }
    public void setEquipment(EquipmentData equipment) { this.equipment = equipment; }

    /** Null if the project uses the built-in HUD. */
    public HudSettingsData getHudSettings() { return hudSettings; }
    public void setHudSettings(HudSettingsData hudSettings) { this.hudSettings = hudSettings; }

    /** The sound of each cue, see {@code SoundReferences}. A cue without an entry is not set. */
    public Map<String, String> getSounds() { return sounds; }
    public void setSounds(Map<String, String> sounds) { this.sounds = sounds; }

    /** Never null. */
    public StoryData getStory() { return story == null ? StoryData.EMPTY : story; }
    public void setStory(StoryData story) { this.story = story; }

    public Long getOverworldGroupId() { return overworldGroupId; }
}
