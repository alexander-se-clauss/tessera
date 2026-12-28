package tessera.tile.backend.editor.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;

/** Music or a sound effect that was uploaded to a project. Only its name can change. */
@Entity
@Table(name = "audio_clip")
public class AudioClipEntity extends TimestampedEntity {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private ProjectEntity project;

    @Column(nullable = false, length = 120)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private AudioKind kind;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 8)
    private AudioFormat format;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    @Column(name = "audio_url", nullable = false, columnDefinition = "TEXT")
    private String audioUrl;

    protected AudioClipEntity() {
    }

    /** The ID is set here, because the name of the file contains it. */
    public AudioClipEntity(
            UUID id, ProjectEntity project, String name, AudioKind kind, AudioFormat format, long sizeBytes, String audioUrl) {
        this.id = id;
        this.project = project;
        this.name = name;
        this.kind = kind;
        this.format = format;
        this.sizeBytes = sizeBytes;
        this.audioUrl = audioUrl;
    }

    public UUID getId() { return id; }

    public ProjectEntity getProject() { return project; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public AudioKind getKind() { return kind; }

    public AudioFormat getFormat() { return format; }

    public long getSizeBytes() { return sizeBytes; }

    public String getAudioUrl() { return audioUrl; }

    /** How settings refer to this clip. */
    public String getReference() { return "custom:" + id; }
}
