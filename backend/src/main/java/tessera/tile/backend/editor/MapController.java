package tessera.tile.backend.editor;

import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tessera.tile.backend.editor.EditorDtos.AssignMapToGroupRequest;
import tessera.tile.backend.editor.EditorDtos.MusicRequest;
import tessera.tile.backend.editor.MapDtos.MapCreateRequest;
import tessera.tile.backend.editor.MapDtos.MapResponse;
import tessera.tile.backend.editor.MapDtos.MapUpdateRequest;

@RestController
@RequestMapping("/api")
public class MapController {

    private final MapService mapService;
    private final MapGroupService mapGroupService;

    public MapController(MapService mapService, MapGroupService mapGroupService) {
        this.mapService = mapService;
        this.mapGroupService = mapGroupService;
    }

    @GetMapping("/projects/{projectId}/maps")
    public List<MapResponse> listMaps(@PathVariable Long projectId, Principal principal) {
        return mapService.listMaps(projectId, principal.getName());
    }

    @PostMapping("/projects/{projectId}/maps")
    @ResponseStatus(HttpStatus.CREATED)
    public MapResponse createMap(
            @PathVariable Long projectId, Principal principal, @Valid @RequestBody MapCreateRequest request) {
        return mapService.createMap(projectId, principal.getName(), request);
    }

    @GetMapping("/maps/{mapId}")
    public MapResponse getMap(@PathVariable Long mapId, Principal principal) {
        return mapService.getMap(mapId, principal.getName());
    }

    @PutMapping("/maps/{mapId}")
    public MapResponse updateMap(
            @PathVariable Long mapId, Principal principal, @Valid @RequestBody MapUpdateRequest request) {
        return mapService.updateMap(mapId, principal.getName(), request);
    }

    @DeleteMapping("/maps/{mapId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMap(@PathVariable Long mapId, Principal principal) {
        mapService.deleteMap(mapId, principal.getName());
    }

    @PutMapping("/maps/{mapId}/group")
    public MapResponse assignMapToGroup(
            @PathVariable Long mapId, Principal principal, @Valid @RequestBody AssignMapToGroupRequest request) {
        return mapGroupService.assignMapToGroup(mapId, principal.getName(), request);
    }

    @PutMapping("/maps/{mapId}/music")
    public MapResponse updateMapMusic(@PathVariable Long mapId, Principal principal, @RequestBody MusicRequest request) {
        return mapService.updateMapMusic(mapId, principal.getName(), request.music());
    }

    @PutMapping("/maps/{mapId}/fight-music")
    public MapResponse updateMapFightMusic(@PathVariable Long mapId, Principal principal, @RequestBody MusicRequest request) {
        return mapService.updateMapFightMusic(mapId, principal.getName(), request.music());
    }
}
