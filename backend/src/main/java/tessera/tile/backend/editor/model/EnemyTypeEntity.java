package tessera.tile.backend.editor.model;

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
import java.util.UUID;
import org.hibernate.annotations.ColumnTransformer;

/** Template for the enemies on the maps of a project. */
@Entity
@Table(name = "enemy_type")
public class EnemyTypeEntity extends TimestampedEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private ProjectEntity project;

    @Column(name = "sprite_id", nullable = false)
    private Long spriteId;

    @Column(nullable = false, length = 120)
    private String name;

    @Convert(converter = EnemyConfigJsonConverter.class)
    @Column(nullable = false, columnDefinition = "jsonb")
    @ColumnTransformer(write = "?::jsonb")
    private EnemyConfigData config;

    public UUID getId() { return id; }

    public ProjectEntity getProject() { return project; }
    public void setProject(ProjectEntity project) { this.project = project; }

    public Long getSpriteId() { return spriteId; }
    public void setSpriteId(Long spriteId) { this.spriteId = spriteId; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public EnemyConfigData getConfig() { return config; }
    public void setConfig(EnemyConfigData config) { this.config = config; }
}
