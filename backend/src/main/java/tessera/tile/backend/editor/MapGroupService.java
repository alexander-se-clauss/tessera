package tessera.tile.backend.editor;

import static tessera.tile.backend.editor.EditorValidation.normalizeName;

import tessera.tile.backend.editor.EditorDtos.AssignMapToGroupRequest;
import tessera.tile.backend.editor.EditorDtos.GroupNeighborCell;
import tessera.tile.backend.editor.EditorDtos.GroupNeighborsResponse;
import tessera.tile.backend.editor.EditorDtos.MapGroupRequest;
import tessera.tile.backend.editor.EditorDtos.MapGroupResponse;
import tessera.tile.backend.editor.EditorDtos.MapResponse;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.MapGroupEntity;
import tessera.tile.backend.editor.model.MapGroupType;
import tessera.tile.backend.editor.model.ProjectEntity;
import java.util.List;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class MapGroupService {

    private final GameMapRepository gameMapRepository;
    private final MapGroupRepository mapGroupRepository;
    private final EditorAccessService editorAccessService;
    private final SoundReferences soundReferences;

    public MapGroupService(
            GameMapRepository gameMapRepository,
            MapGroupRepository mapGroupRepository,
            EditorAccessService editorAccessService,
            SoundReferences soundReferences
    ) {
        this.gameMapRepository = gameMapRepository;
        this.mapGroupRepository = mapGroupRepository;
        this.editorAccessService = editorAccessService;
        this.soundReferences = soundReferences;
    }

    @Transactional(readOnly = true)
    public List<MapGroupResponse> listMapGroups(Long projectId, String username) {
        editorAccessService.requireOwnedProject(projectId, username);
        return mapGroupRepository.findByProjectIdOrderByCreatedAtAsc(projectId).stream()
                .map(EditorMapper::toMapGroupResponse)
                .toList();
    }

    @Transactional
    public MapGroupResponse createMapGroup(Long projectId, String username, MapGroupRequest request) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        MapGroupType type = MapGroupType.fromValue(request.type());
        if (request.isOverworld() && mapGroupRepository.existsByProjectIdAndIsOverworldTrue(projectId)) {
            throw overworldConflict();
        }
        MapGroupEntity group = new MapGroupEntity();
        group.setProject(project);
        group.setName(normalizeName(request.name()));
        group.setType(type.getValue());
        group.setOverworld(request.isOverworld());
        group.setMinCols(request.minCols() != null ? request.minCols() : 4);
        group.setMinRows(request.minRows() != null ? request.minRows() : 4);
        MapGroupEntity saved = saveGroup(group);
        return EditorMapper.toMapGroupResponse(saved);
    }

    @Transactional(readOnly = true)
    public MapGroupResponse getMapGroup(Long groupId, String username) {
        return EditorMapper.toMapGroupResponse(editorAccessService.requireOwnedMapGroup(groupId, username));
    }

    @Transactional
    public MapGroupResponse updateMapGroup(Long groupId, String username, MapGroupRequest request) {
        MapGroupEntity group = editorAccessService.requireOwnedMapGroup(groupId, username);
        Long projectId = group.getProject().getId();
        MapGroupType type = MapGroupType.fromValue(request.type());
        if (request.isOverworld() && !group.isOverworld()
                && mapGroupRepository.existsByProjectIdAndIsOverworldTrue(projectId)) {
            throw overworldConflict();
        }
        group.setName(normalizeName(request.name()));
        group.setType(type.getValue());
        if (request.minCols() != null) group.setMinCols(request.minCols());
        if (request.minRows() != null) group.setMinRows(request.minRows());
        group.setOverworld(request.isOverworld());
        MapGroupEntity saved = saveGroup(group);
        return EditorMapper.toMapGroupResponse(saved);
    }

    @Transactional
    public MapGroupResponse updateGroupMusic(Long groupId, String username, String music) {
        MapGroupEntity group = editorAccessService.requireOwnedMapGroup(groupId, username);
        soundReferences.requireValid(group.getProject().getId(), music, group.getMusic());
        group.setMusic(music);
        return EditorMapper.toMapGroupResponse(saveGroup(group));
    }

    @Transactional
    public void deleteMapGroup(Long groupId, String username) {
        MapGroupEntity group = editorAccessService.requireOwnedMapGroup(groupId, username);
        gameMapRepository.findByMapGroupIdOrderByUpdatedAtDesc(groupId).forEach(m -> {
            m.setMapGroupId(null);
            m.setGridCol(null);
            m.setGridRow(null);
            gameMapRepository.save(m);
        });
        mapGroupRepository.delete(group);
    }

    @Transactional
    public MapResponse assignMapToGroup(Long mapId, String username, AssignMapToGroupRequest request) {
        GameMapEntity map = editorAccessService.requireOwnedMap(mapId, username);
        Long projectId = map.getProject().getId();
        if (request.mapGroupId() != null) {
            mapGroupRepository.findById(request.mapGroupId())
                    .filter(g -> g.getProject().getId().equals(projectId))
                    .orElseThrow(() -> new IllegalArgumentException("Map group not found in this project."));
            map.setMapGroupId(request.mapGroupId());
            if (request.gridCol() != null && request.gridRow() != null) {
                boolean occupied = gameMapRepository.existsByMapGroupIdAndGridColAndGridRowAndIdNot(
                        request.mapGroupId(), request.gridCol(), request.gridRow(), mapId);
                if (occupied) {
                    throw cellConflict(request);
                }
                map.setGridCol(request.gridCol());
                map.setGridRow(request.gridRow());
            } else {
                map.setGridCol(null);
                map.setGridRow(null);
            }
        } else {
            map.setMapGroupId(null);
            map.setGridCol(null);
            map.setGridRow(null);
        }
        try {
            return EditorMapper.toMapResponse(gameMapRepository.saveAndFlush(map));
        } catch (DataIntegrityViolationException exception) {
            throw violates(exception, "game_map_one_per_cell") ? cellConflict(request) : exception;
        }
    }

    @Transactional(readOnly = true)
    public GroupNeighborsResponse getGroupNeighbors(Long groupId, String username, int col, int row) {
        editorAccessService.requireOwnedMapGroup(groupId, username);
        List<GroupNeighborCell> cells = gameMapRepository.findNeighborCells(
                groupId, col, row, List.of(col - 1, col + 1), List.of(row - 1, row + 1));
        return new GroupNeighborsResponse(
                firstAt(cells, col, row - 1),
                firstAt(cells, col, row + 1),
                firstAt(cells, col + 1, row),
                firstAt(cells, col - 1, row)
        );
    }

    // The checks above cannot see simultaneous requests. The unique indexes of the database stop those when the change
    // is flushed.

    private MapGroupEntity saveGroup(MapGroupEntity group) {
        try {
            return mapGroupRepository.saveAndFlush(group);
        } catch (DataIntegrityViolationException exception) {
            throw violates(exception, "map_groups_one_overworld") ? overworldConflict() : exception;
        }
    }

    private static boolean violates(DataIntegrityViolationException exception, String index) {
        return exception.getCause() instanceof ConstraintViolationException cause && index.equals(cause.getConstraintName());
    }

    private static ResponseStatusException overworldConflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "This project already has a group marked as overworld.");
    }

    private static ResponseStatusException cellConflict(AssignMapToGroupRequest request) {
        return new ResponseStatusException(HttpStatus.CONFLICT,
                "Another map already occupies position (%d, %d) in this group."
                        .formatted(request.gridCol(), request.gridRow()));
    }

    private static GroupNeighborCell firstAt(List<GroupNeighborCell> cells, int col, int row) {
        return cells.stream()
                .filter(cell -> cell.col() == col && cell.row() == row)
                .findFirst()
                .orElse(null);
    }
}
