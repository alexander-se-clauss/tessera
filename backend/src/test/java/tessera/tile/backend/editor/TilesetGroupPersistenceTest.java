package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import tessera.tile.backend.editor.tileset.DestructionEffects;
import tessera.tile.backend.editor.tileset.NpcUsage;
import tessera.tile.backend.editor.tileset.SpritePartUsage;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.editor.tileset.TilesetDtos.MoveTileRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileRegionRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetGroupRequest;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.TilesetEntity;

/** The exact JSON of the groups after each change, including the order of the keys. */
class TilesetGroupPersistenceTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private final TilesetEntity sheet = new TilesetEntity();
    private final TilesetRepository repository = mock();
    private final TilesetImageStorage storage = mock();
    private final EditorAccessService access = mock();
    private final ObjectTypeUsage usage = mock();
    private final TilesetService service = new TilesetService(
            repository, mock(), mock(), access, storage, mock(), mock(), usage, mock(), new SpriteReferences(repository), mock(EnemyTypeUsage.class), mock(NpcUsage.class), mock(SoundReferences.class), mock(DestructionEffects.class), mock(SpritePartUsage.class));
    private final TileRegionRequest region =
            new TileRegionRequest("tile", 0, 0, 1, 1, null, null, false, null, null, null);
    private MockMultipartFile png;

    @BeforeEach
    void setUp() throws IOException {
        var project = new ProjectEntity();
        ReflectionTestUtils.setField(project, "id", 7L);
        ReflectionTestUtils.setField(sheet, "id", 1L);
        sheet.setProject(project);
        sheet.setName("Sheet");
        sheet.setImageUrl("/sheet");
        sheet.setTileWidth(1);
        sheet.setTileHeight(1);
        sheet.setComposedWidth(4);
        sheet.setComposedHeight(1);
        sheet.setColumns(4);
        sheet.setRows(1);
        when(access.requireOwnedTileset(1L, "alex")).thenReturn(sheet);
        when(repository.save(any())).thenAnswer(call -> call.getArgument(0));
        var image = new BufferedImage(4, 1, BufferedImage.TYPE_INT_ARGB);
        when(storage.read(any())).thenReturn(image);
        when(storage.writeImage(any(), any(), any())).thenReturn("/next");
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(image, "png", bytes);
        png = new MockMultipartFile("source", bytes.toByteArray());
    }

    /** Single quotes stand for double quotes. */
    private void given(String groups, String... slots) {
        Map<String, Object> tileMap = new LinkedHashMap<>();
        for (String slot : slots) tileMap.put(slot, Map.of());
        sheet.setTileMap(tileMap);
        try {
            sheet.setEditorGroups(JSON.readValue(groups.replace('\'', '"'), new TypeReference<>() {}));
        } catch (JsonProcessingException exception) {
            throw new IllegalArgumentException(exception);
        }
    }

    private void assertGroups(String expected) throws JsonProcessingException {
        assertThat(JSON.writeValueAsString(sheet.getEditorGroups())).isEqualTo(expected.replace('\'', '"'));
    }

    private void assign(String group) {
        service.assignTileToTilesetGroup(1L, group, "alex", png, region);
    }

    private void remove(int col) {
        service.removeTile(1L, col, 0, "alex");
    }

    private void move(String from, int col, String to) {
        service.moveTileToTilesetGroup(1L, from, col, 0, "alex", new MoveTileRequest(1L, to, false));
    }

    @Test
    void appendAddsAMissingListOfTiles() throws Exception {
        given("[{'id':'a','name':'A'},{'id':'b','tiles':['0,0']}]", "0,0");
        assign("a");
        assertGroups("[{'id':'a','name':'A','tiles':['1,0']},{'id':'b','tiles':['0,0']}]");
    }

    @Test
    void appendRemembersTheSlotsOfPairedReferences() throws Exception {
        given("[{'id':'a','tiles':['0,0'],'tileRefs':[{'tileId':1}]}]", "0,0");
        assign("a");
        assertGroups("[{'id':'a','tiles':['0,0','1,0'],'tileRefs':[{'tileId':1}],'tileRefSlots':['0,0']}]");
        assign("a");
        assertGroups("[{'id':'a','tiles':['0,0','1,0','2,0'],'tileRefs':[{'tileId':1}],'tileRefSlots':['0,0']}]");
    }

    @Test
    void appendToAnEmptyLayoutRemembersThatNoTileHasAReference() throws Exception {
        given("[{'id':'a','tiles':[],'tileRefs':[]}]");
        assign("a");
        assertGroups("[{'id':'a','tiles':['0,0'],'tileRefs':[],'tileRefSlots':[]}]");
    }

    @Test
    void appendDoesNotPairReferencesOfAnotherLength() throws Exception {
        given("[{'id':'a','tiles':['0,0'],'tileRefs':[{'tileId':1},{'tileId':2}]}]", "0,0");
        assign("a");
        assertGroups("[{'id':'a','tiles':['0,0','1,0'],'tileRefs':[{'tileId':1},{'tileId':2}]}]");
    }

    @Test
    void appendKeepsAStoredPairingAndDoesNotRepeatTheSlot() throws Exception {
        given("[{'id':'a','tiles':['0,0','1,0'],'tileRefSlots':['1,0','0,0'],'tileRefs':[{'tileId':1},{'tileId':2}]}]", "0,0");
        assign("a");
        assertGroups("[{'id':'a','tiles':['0,0','1,0'],'tileRefSlots':['1,0','0,0'],'tileRefs':[{'tileId':1},{'tileId':2}]}]");
    }

    @Test
    void appendChangesAllGroupsWithTheSameId() throws Exception {
        given("[{'id':1,'tiles':[]},{'id':'1','tiles':[]},{'id':2,'tiles':[]}]");
        assign("1");
        assertGroups("[{'id':1,'tiles':['0,0']},{'id':'1','tiles':['0,0']},{'id':2,'tiles':[]}]");
    }

    @Test
    void appendAndCreateDoNotCheckUsedStates() {
        given("[{'id':'a','tiles':[]}]");
        assign("a");
        service.createTilesetGroup(1L, "alex", new TilesetGroupRequest(null, null, null, null, null, null));
        verify(usage, never()).requireNoRemovedTileStateInUse(any(), any());
    }

    @Test
    void removalDeletesTheReferenceAndTheSettingsOfTheTile() throws Exception {
        given("[{'id':'a','tiles':['0,0','1,0'],'tileRefs':[{'tileId':8},{'tileId':9}],"
                + "'metadata':{'width':2,'tileOverrides':{'8':{'solid':true},'9':{'solid':false}},'tileType':'wall'}}]", "0,0", "1,0");
        remove(0);
        assertGroups("[{'id':'a','tiles':['1,0'],'tileRefs':[{'tileId':9}],"
                + "'metadata':{'width':2,'tileOverrides':{'9':{'solid':false}},'tileType':'wall'}}]");
    }

    @Test
    void removalUsesTheStoredPairingInsteadOfTheOrderOfTheTiles() throws Exception {
        given("[{'id':'a','tiles':['0,0','1,0'],'tileRefSlots':['1,0','0,0'],'tileRefs':[{'tileId':8},{'tileId':9}],"
                + "'metadata':{'tileOverrides':{'8':{},'9':{}}}}]", "0,0", "1,0");
        remove(0);
        assertGroups("[{'id':'a','tiles':['1,0'],'tileRefSlots':['1,0'],'tileRefs':[{'tileId':8}],"
                + "'metadata':{'tileOverrides':{'8':{}}}}]");
    }

    @Test
    void removalOfATileWithoutAReferenceKeepsAllSettings() throws Exception {
        given("[{'id':'a','tiles':['0,0','1,0'],'tileRefSlots':['0,0'],'tileRefs':[{'tileId':8}],"
                + "'metadata':{'tileOverrides':{'8':{}}}}]", "0,0", "1,0");
        remove(1);
        assertGroups("[{'id':'a','tiles':['0,0'],'tileRefSlots':['0,0'],'tileRefs':[{'tileId':8}],"
                + "'metadata':{'tileOverrides':{'8':{}}}}]");
    }

    @Test
    void removalRetiresAllSettingsIfTheTileIsUnknown() throws Exception {
        given("[{'id':'a','tiles':['0,0','1,0'],"
                + "'metadata':{'tileOverrides':{'1':{'solid':true},'2':{}},'width':2}}]", "0,0", "1,0");
        remove(0);
        assertGroups("[{'id':'a','tiles':['1,0'],'metadata':{'tileOverrides':{},'width':2,"
                + "'unresolvedTileOverrides':{'1':{'solid':true},'2':{}}}}]");
    }

    @Test
    void removalAddsToTheSettingsThatWereRetiredBefore() throws Exception {
        given("[{'id':'a','tiles':['0,0'],'tileRefs':[],'metadata':{"
                + "'unresolvedTileOverrides':{'5':{'solid':true},'1':{'old':true}},'tileOverrides':{'1':{'new':true},'2':{}}}}]", "0,0");
        remove(0);
        assertGroups("[{'id':'a','tiles':[],'tileRefs':[],'metadata':{"
                + "'unresolvedTileOverrides':{'5':{'solid':true},'1':{'new':true},'2':{}},'tileOverrides':{}}}]");
    }

    @Test
    void removalTreatsAnEmptyReferenceAsUnknownTile() throws Exception {
        given("[{'id':'a','tiles':['0,0','1,0'],'tileRefs':[null,{'tileId':2}],'metadata':{'tileOverrides':{'2':{}}}}]", "0,0", "1,0");
        remove(0);
        assertGroups("[{'id':'a','tiles':['1,0'],'tileRefs':[{'tileId':2}],"
                + "'metadata':{'tileOverrides':{},'unresolvedTileOverrides':{'2':{}}}}]");
    }

    @Test
    void removalKeepsTheSettingsIfTheReferenceHasNoTileId() throws Exception {
        given("[{'id':'a','tiles':['0,0'],'tileRefs':[{'x':0}],'metadata':{'tileOverrides':{'2':{}}}}]", "0,0");
        remove(0);
        assertGroups("[{'id':'a','tiles':[],'tileRefs':[],'metadata':{'tileOverrides':{'2':{}}}}]");
    }

    @Test
    void removalLeavesReferencesOfAnotherLengthAlone() throws Exception {
        given("[{'id':'a','tiles':['0,0','1,0'],'tileRefSlots':['0,0'],'tileRefs':[{'tileId':1},{'tileId':2}],"
                + "'metadata':{'tileOverrides':{}}}]", "0,0", "1,0");
        remove(0);
        assertGroups("[{'id':'a','tiles':['1,0'],'tileRefSlots':[],'tileRefs':[{'tileId':1},{'tileId':2}],"
                + "'metadata':{'tileOverrides':{}}}]");
    }

    @Test
    void removalCleansEveryGroupWithTheSlotOnly() throws Exception {
        given("[{'id':'a','tiles':['0,0'],'tileRefs':[{'tileId':1}],'metadata':{'tileOverrides':{'1':{}}}},"
                + "{'id':'b','tiles':['0,0','0,0','1,0']},"
                + "{'id':'c','tiles':['1,0'],'tileRefSlots':['0,0'],'metadata':{'tileOverrides':{'1':{}}}},{'id':'d'}]", "0,0", "1,0");
        remove(0);
        assertGroups("[{'id':'a','tiles':[],'tileRefs':[],'metadata':{'tileOverrides':{}}},"
                + "{'id':'b','tiles':['1,0']},"
                + "{'id':'c','tiles':['1,0'],'tileRefSlots':['0,0'],'metadata':{'tileOverrides':{'1':{}}}},{'id':'d'}]");
    }

    @Test
    void aReusedSlotGetsNoReferenceOrSettings() throws Exception {
        given("[{'id':'a','tiles':['0,0','1,0'],'tileRefs':[{'tileId':1},{'tileId':2}],"
                + "'metadata':{'tileOverrides':{'1':{'solid':true},'2':{}}}}]", "0,0", "1,0");
        remove(0);
        assign("a");
        assertGroups("[{'id':'a','tiles':['1,0','0,0'],'tileRefs':[{'tileId':2}],"
                + "'metadata':{'tileOverrides':{'2':{}}},'tileRefSlots':['1,0']}]");
    }

    @Test
    void movingChangesTheSourceAndTheTargetGroup() throws Exception {
        given("[{'id':'a','tiles':['0,0'],'tileRefs':[{'tileId':1}],'metadata':{'tileOverrides':{'1':{'solid':true}}}},"
                + "{'id':'b','tiles':['1,0'],'tileRefs':[{'tileId':2}]},{'id':'c','tiles':['0,0']}]", "0,0", "1,0");
        move("a", 0, "b");
        assertGroups("[{'id':'a','tiles':[],'tileRefs':[],'metadata':{'tileOverrides':{}}},"
                + "{'id':'b','tiles':['1,0','0,0'],'tileRefs':[{'tileId':2}],'tileRefSlots':['1,0']},{'id':'c','tiles':['0,0']}]");
    }

    @Test
    void movingIntoTheSameGroupOnlyRemembersThePairing() throws Exception {
        given("[{'id':'a','tiles':['0,0'],'tileRefs':[{'tileId':1}],'metadata':{'tileOverrides':{'1':{}}}}]", "0,0");
        move("a", 0, "a");
        assertGroups("[{'id':'a','tiles':['0,0'],'tileRefs':[{'tileId':1}],'metadata':{'tileOverrides':{'1':{}}},'tileRefSlots':['0,0']}]");
    }

    @Test
    void usedStatesStopTheChangeOfTheGroups() throws Exception {
        String groups = "[{'id':'a','tiles':['0,0']}]";
        var conflict = new IllegalStateException();
        doThrow(conflict).when(usage).requireNoRemovedTileStateInUse(any(), any());
        given(groups, "0,0");
        List<org.assertj.core.api.ThrowableAssert.ThrowingCallable> changes = List.of(
                () -> remove(0), () -> move("a", 0, "a"),
                () -> service.updateTilesetGroups(1L, "alex", null),
                () -> service.updateTilesetGroup(1L, "a", "alex", new TilesetGroupRequest("B", null, null, null, null, null)),
                () -> service.deleteTilesetGroup(1L, "a", "alex"));
        for (var change : changes) {
            assertThatThrownBy(change).isSameAs(conflict);
            assertGroups(groups);
        }
        verify(usage, times(changes.size())).requireNoRemovedTileStateInUse(any(), any());
        verify(storage, never()).writeImage(any(), any(), any());
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void createFillsMissingValues(boolean blank) throws Exception {
        given("[{'id':'a'}]");
        String text = blank ? " " : null;
        service.createTilesetGroup(1L, "alex", new TilesetGroupRequest(text, blank ? 0 : null, null, text, null, null));
        var id = sheet.getEditorGroups().getLast().get("id");
        assertThat(id).asString().hasSize(36);
        assertGroups("[{'id':'a'},{'id':'" + id + "','name':'Group','type':'floor','orderIndex':1,"
                + "'metadata':{'width':1,'height':1,'tileType':'floor'},'tiles':[]}]");
    }

    @Test
    void createReplacesTheReservedMetadata() throws Exception {
        given("[]");
        service.createTilesetGroup(1L, "alex", new TilesetGroupRequest(" Walls ", 3, -2, "wall", 7,
                JSON.readValue("{\"width\":9,\"note\":\"x\"}", new TypeReference<>() {})));
        assertGroups("[{'id':'" + sheet.getEditorGroups().getLast().get("id") + "','name':'Walls','type':'wall','orderIndex':7,"
                + "'metadata':{'width':3,'note':'x','height':1,'tileType':'wall'},'tiles':[]}]");
    }

    @Test
    void updateChangesOnlyTheGivenValues() throws Exception {
        given("[{'id':'a','name':'A','tiles':['0,0'],'metadata':{'width':2,'note':'x'}},{'id':'b'}]");
        service.updateTilesetGroup(1L, "a", "alex", new TilesetGroupRequest(" ", null, null, "", null, null));
        assertGroups("[{'id':'a','name':'A','tiles':['0,0'],'metadata':{'width':2,'note':'x'}},{'id':'b'}]");

        service.updateTilesetGroup(1L, "a", "alex",
                new TilesetGroupRequest(" New ", 0, 4, "wall", 5, Map.of("width", 9)));
        service.updateTilesetGroup(1L, "b", "alex", new TilesetGroupRequest(null, null, null, null, null, null));
        service.updateTilesetGroup(1L, "missing", "alex", new TilesetGroupRequest("C", null, null, null, null, null));
        assertGroups("[{'id':'a','name':'New','tiles':['0,0'],'metadata':{'width':1,'note':'x','height':4,'tileType':'wall'},"
                + "'type':'wall','orderIndex':5},{'id':'b','metadata':{}}]");
    }

    @Test
    void deleteRemovesTheGroupButKeepsItsTiles() throws Exception {
        given("[{'id':'a','tiles':['0,0']},{'id':'b'}]", "0,0");
        service.deleteTilesetGroup(1L, "missing", "alex");
        service.deleteTilesetGroup(1L, "a", "alex");
        assertGroups("[{'id':'b'}]");
        assertThat(sheet.getTileMap()).containsOnlyKeys("0,0");
    }
}
