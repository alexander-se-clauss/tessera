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
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class MapGroupService {

    private final ProjectRepository projectRepository;
    private final GameMapRepository gameMapRepository;
    private final MapGroupRepository mapGroupRepository;
    private final EditorAccessService editorAccessService;

    public MapGroupService(
            ProjectRepository projectRepository,
            GameMapRepository gameMapRepository,
            MapGroupRepository mapGroupRepository,
            EditorAccessService editorAccessService
    ) {
        this.projectRepository = projectRepository;
        this.gameMapRepository = gameMapRepository;
        this.mapGroupRepository = mapGroupRepository;
        this.editorAccessService = editorAccessService;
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
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This project already has a group marked as overworld.");
        }
        MapGroupEntity group = new MapGroupEntity();
        group.setProject(project);
        group.setName(normalizeName(request.name()));
        group.setType(type.getValue());
        group.setOverworld(request.isOverworld());
        group.setMinCols(request.minCols() != null ? request.minCols() : 4);
        group.setMinRows(request.minRows() != null ? request.minRows() : 4);
        MapGroupEntity saved = mapGroupRepository.save(group);
        if (request.isOverworld()) {
            project.setOverworldGroupId(saved.getId());
            projectRepository.save(project);
        }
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
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This project already has a group marked as overworld.");
        }
        group.setName(normalizeName(request.name()));
        group.setType(type.getValue());
        if (request.minCols() != null) group.setMinCols(request.minCols());
        if (request.minRows() != null) group.setMinRows(request.minRows());
        boolean wasOverworld = group.isOverworld();
        group.setOverworld(request.isOverworld());
        MapGroupEntity saved = mapGroupRepository.save(group);
        if (!wasOverworld && request.isOverworld()) {
            ProjectEntity project = group.getProject();
            project.setOverworldGroupId(saved.getId());
            projectRepository.save(project);
        } else if (wasOverworld && !request.isOverworld()) {
            ProjectEntity project = group.getProject();
            if (groupId.equals(project.getOverworldGroupId())) {
                project.setOverworldGroupId(null);
                projectRepository.save(project);
            }
        }
        return EditorMapper.toMapGroupResponse(saved);
    }

    @Transactional
    public void deleteMapGroup(Long groupId, String username) {
        MapGroupEntity group = editorAccessService.requireOwnedMapGroup(groupId, username);
        Long projectId = group.getProject().getId();
        gameMapRepository.findByProjectIdOrderByUpdatedAtDesc(projectId).stream()
                .filter(m -> groupId.equals(m.getMapGroupId()))
                .forEach(m -> {
                    m.setMapGroupId(null);
                    m.setGridCol(null);
                    m.setGridRow(null);
                    gameMapRepository.save(m);
                });
        if (group.isOverworld()) {
            ProjectEntity project = group.getProject();
            project.setOverworldGroupId(null);
            projectRepository.save(project);
        }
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
                boolean occupied = gameMapRepository.findByProjectIdOrderByUpdatedAtDesc(projectId).stream()
                        .filter(m -> !m.getId().equals(mapId))
                        .filter(m -> request.mapGroupId().equals(m.getMapGroupId()))
                        .anyMatch(m -> request.gridCol().equals(m.getGridCol())
                                && request.gridRow().equals(m.getGridRow()));
                if (occupied) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                            "Another map already occupies position (%d, %d) in this group."
                                    .formatted(request.gridCol(), request.gridRow()));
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
        return EditorMapper.toMapResponse(gameMapRepository.save(map));
    }

    @Transactional(readOnly = true)
    public GroupNeighborsResponse getGroupNeighbors(Long groupId, String username, int col, int row) {
        MapGroupEntity group = editorAccessService.requireOwnedMapGroup(groupId, username);
        List<GameMapEntity> groupMaps = gameMapRepository
                .findByProjectIdOrderByUpdatedAtDesc(group.getProject().getId()).stream()
                .filter(m -> groupId.equals(m.getMapGroupId()))
                .filter(m -> m.getGridCol() != null && m.getGridRow() != null)
                .toList();
        Map<Long, String> nameById = groupMaps.stream()
                .collect(Collectors.toMap(GameMapEntity::getId, GameMapEntity::getName));
        return new GroupNeighborsResponse(
                resolveNeighbor(groupMaps, col, row - 1, nameById),
                resolveNeighbor(groupMaps, col, row + 1, nameById),
                resolveNeighbor(groupMaps, col + 1, row, nameById),
                resolveNeighbor(groupMaps, col - 1, row, nameById)
        );
    }

    private GroupNeighborCell resolveNeighbor(List<GameMapEntity> maps, int col, int row, Map<Long, String> names) {
        return maps.stream()
                .filter(m -> col == m.getGridCol() && row == m.getGridRow())
                .findFirst()
                .map(m -> new GroupNeighborCell(m.getId(), names.getOrDefault(m.getId(), "Unknown"), col, row))
                .orElse(null);
    }
}
