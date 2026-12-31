package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import tessera.tile.backend.editor.tileset.DestructionEffects;
import tessera.tile.backend.editor.tileset.NpcUsage;
import tessera.tile.backend.editor.tileset.SpritePartUsage;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileFrameRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileRegionRequest;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.TilesetEntity;

class ComposedSlotsTest {
    private final TilesetEntity tileset = new TilesetEntity();
    private final TilesetRepository repository = mock(TilesetRepository.class);
    private final TilesetImageStorage storage = mock(TilesetImageStorage.class, CALLS_REAL_METHODS);
    private final EditorAccessService access = mock(EditorAccessService.class);
    private final TilesetService service = new TilesetService(repository, mock(TilesetTileRepository.class),
            mock(TileGroupRepository.class),
            access, storage, mock(AssetAccessService.class), mock(ObjectTypeRepository.class), mock(ObjectTypeUsage.class), mock(SourceImageService.class), new SpriteReferences(repository), mock(EnemyTypeUsage.class), mock(NpcUsage.class), mock(SoundReferences.class), mock(DestructionEffects.class), mock(SpritePartUsage.class));
    private MockMultipartFile source;

    @BeforeEach
    void setup() throws IOException {
        tileset.setProject(new ProjectEntity());
        tileset.setImageUrl("/sheet");
        tileset.setTileWidth(1);
        tileset.setTileHeight(1);
        tileset.setComposedWidth(3);
        tileset.setComposedHeight(2);
        tileset.setRows(2);
        when(access.requireOwnedTileset(1L, "owner")).thenReturn(tileset);
        when(repository.save(tileset)).thenReturn(tileset);
        var sheet = new BufferedImage(3, 2, BufferedImage.TYPE_INT_ARGB);
        doReturn(sheet).when(storage).read("/sheet");
        doReturn("/next").when(storage).writeImage(any(), any(), any());
        doReturn(false).when(storage).isComposedImage(any(), any());
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(sheet, "png", bytes);
        source = new MockMultipartFile("source", bytes.toByteArray());
    }

    private TileRegionRequest region(int count) {
        var frame = new TileFrameRequest(0, 0, 1, 1, null, null, null);
        return new TileRegionRequest("tile", 0, 0, 1, 1, null, null, count > 1, 120,
                Collections.nCopies(count, frame), null);
    }

    private Map<String, Integer> slot(int col, int row) {
        return Map.of("col", col, "row", row);
    }

    @Test
    void fillsHolesInRowOrderBeforeGrowing() {
        tileset.setTileMap(Map.of("0,0", Map.of(), "2,0", Map.of(), "1,1", Map.of()));
        var result = service.addTiles(1L, "owner", source, List.of(region(4)));
        assertThat(result.addedTiles().getFirst().frameSlots())
                .containsExactly(slot(1, 0), slot(0, 1), slot(2, 1), slot(0, 2));
        assertThat(result.newRows()).isEqualTo(3);
        assertThat(result.newComposedHeight()).isEqualTo(3);
    }

    @Test
    void restitchFreesExplicitFramesAndReservesBaseBeforeAllocating() {
        tileset.setTileMap(Map.of("0,0", Map.of("frameCount", 2, "frameSlots", List.of(slot(0, 0), slot(2, 1))),
                "1,0", Map.of("keep", true), "2,1", Map.of()));
        var result = service.restitchTile(1L, 0, 0, "owner", source, region(2));
        assertThat(result.tileMap()).containsOnlyKeys("0,0", "1,0", "2,0");
        assertThat(((Map<?, ?>) result.tileMap().get("0,0")).get("frameSlots"))
                .isEqualTo(List.of(slot(0, 0), slot(2, 0)));
    }

    @Test
    void legacyFrameCountStopsAtRowEnd() {
        tileset.setTileMap(Map.of("1,0", Map.of("frameCount", 3), "2,0", Map.of(), "0,1", Map.of()));
        var result = service.restitchTile(1L, 1, 0, "owner", source, region(1));
        assertThat(result.tileMap()).containsOnlyKeys("1,0", "0,1");
    }
}
