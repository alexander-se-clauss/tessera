package tessera.tile.backend.editor;

import static tessera.tile.backend.editor.ComposedTilesetSlots.animationFrameSlots;
import static tessera.tile.backend.editor.ComposedTilesetSlots.ownedSlots;
import static tessera.tile.backend.editor.ComposedTilesetSlots.reserveSlots;
import static tessera.tile.backend.editor.EditorValidation.normalizeName;

import tessera.tile.backend.common.NotFoundException;
import tessera.tile.backend.editor.EditorDtos.AddTilesResponse;
import tessera.tile.backend.editor.EditorDtos.AddedTileResponse;
import tessera.tile.backend.editor.EditorDtos.MoveTileRequest;
import tessera.tile.backend.editor.EditorDtos.TilesetRequest;
import tessera.tile.backend.editor.EditorDtos.TilesetResponse;
import tessera.tile.backend.editor.EditorDtos.TilesetGroupRequest;
import tessera.tile.backend.editor.EditorDtos.TileRegionRequest;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.TileGroupEntity;
import tessera.tile.backend.editor.model.TilesetEntity;
import tessera.tile.backend.editor.model.TilesetTileEntity;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class TilesetService {

    private final TilesetRepository tilesetRepository;
    private final TilesetTileRepository tilesetTileRepository;
    private final TileGroupRepository tileGroupRepository;
    private final EditorAccessService editorAccessService;
    private final TilesetImageStorage tilesetImageStorage;
    private final AssetAccessService assetAccessService;
    private final ObjectTypeRepository objectTypeRepository;
    private final ObjectTypeUsage objectTypeUsage;

    public TilesetService(
            TilesetRepository tilesetRepository,
            TilesetTileRepository tilesetTileRepository,
            TileGroupRepository tileGroupRepository,
            EditorAccessService editorAccessService,
            TilesetImageStorage tilesetImageStorage,
            AssetAccessService assetAccessService,
            ObjectTypeRepository objectTypeRepository,
            ObjectTypeUsage objectTypeUsage
    ) {
        this.tilesetRepository = tilesetRepository;
        this.tilesetTileRepository = tilesetTileRepository;
        this.tileGroupRepository = tileGroupRepository;
        this.editorAccessService = editorAccessService;
        this.tilesetImageStorage = tilesetImageStorage;
        this.assetAccessService = assetAccessService;
        this.objectTypeRepository = objectTypeRepository;
        this.objectTypeUsage = objectTypeUsage;
    }

    // ── Tilesets ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<TilesetResponse> listTilesets(Long projectId, String username) {
        editorAccessService.requireOwnedProject(projectId, username);
        return tilesetRepository.findByProjectIdOrderByUpdatedAtDesc(projectId).stream()
                .map(this::toTilesetResponse)
                .toList();
    }

    @Transactional
    public TilesetResponse createTileset(Long projectId, String username, TilesetRequest request) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        TilesetEntity tileset = new TilesetEntity();
        tileset.setProject(project);
        applyTileset(tileset, username, request);
        if (request.imageUrl() == null || request.imageUrl().isBlank()) {
            tileset.setAssetType(AssetType.ENVIRONMENT);
            tileset.setComposedWidth(256);
            tileset.setComposedHeight(tileset.getTileHeight());
            tileset.setColumns(256 / tileset.getTileWidth());
            tileset.setRows(1);
            tileset.setMargin(0);
            tileset.setSpacing(0);
            tileset.setTileMap(Map.of());
            tileset.setEditorGroups(List.of(defaultObjectsGroup()));
            tileset.setImageUrl(tilesetImageStorage.createBlankImage(projectId, tileset.getComposedWidth(), tileset.getComposedHeight()));
        }
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional(readOnly = true)
    public TilesetResponse getTileset(Long tilesetId, String username) {
        return toTilesetResponse(editorAccessService.requireOwnedTileset(tilesetId, username));
    }

    @Transactional
    public TilesetResponse updateTileset(Long tilesetId, String username, TilesetRequest request) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        String previousUrl = tileset.getImageUrl();
        applyTileset(tileset, username, request);
        TilesetEntity saved = tilesetRepository.save(tileset);
        retireImage(saved.getProject().getId(), previousUrl);
        return toTilesetResponse(saved);
    }

    @Transactional
    public void deleteTileset(Long tilesetId, String username) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        // The database deletes the object types of a tileset together with it.
        objectTypeRepository.findByTilesetIdOrderByCreatedAtAsc(tilesetId).forEach(objectTypeUsage::requireUnused);
        ProjectEntity project = tileset.getProject();
        if (project.getPlayerConfig() != null && tilesetId.equals(project.getPlayerConfig().spriteId())) {
            project.setPlayerConfig(null);
        }
        tilesetRepository.delete(tileset);
        retireImage(project.getId(), tileset.getImageUrl());
    }

    @Transactional
    public AddTilesResponse addTiles(Long tilesetId, String username, MultipartFile sourceImage, List<TileRegionRequest> regions) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        if (regions == null || regions.isEmpty()) {
            return new AddTilesResponse(tileset.getId(), tileset.getImageUrl(), List.of(), tileset.getComposedHeight(), tileset.getRows());
        }

        BufferedImage source = PngReader.read(sourceImage);

        int columns = Math.max(1, tileset.getComposedWidth() / tileset.getTileWidth());
        Map<String, Object> tileMap = new LinkedHashMap<>(tileset.getTileMap() == null ? Map.of() : tileset.getTileMap());
        BufferedImage composed = tilesetImageStorage.read(tileset.getImageUrl());
        List<AddedTileResponse> added = new ArrayList<>();

        for (TileRegionRequest region : regions) {
            List<EditorDtos.TileFrameRequest> frames = Boolean.TRUE.equals(region.animated()) && region.frames() != null && !region.frames().isEmpty()
                    ? region.frames()
                    : List.of(new EditorDtos.TileFrameRequest(region.sourceX(), region.sourceY(), region.width(), region.height(), region.blockedColors(), region.deletedPixels()));
            List<int[]> slots = reserveSlots(tileMap, columns, frames.size());
            int requiredRows = slots.stream().mapToInt(slot -> slot[1] + 1).max().orElse(tileset.getRows());
            int requiredHeight = requiredRows * tileset.getTileHeight();
            if (requiredHeight > composed.getHeight()) {
                composed = tilesetImageStorage.grow(composed, tileset.getComposedWidth(), requiredHeight);
            }

            List<Map<String, Integer>> frameSlots = new ArrayList<>();
            List<Map<String, Integer>> frameSlotMetadata = slots.stream()
                    .map(slot -> Map.of("col", slot[0], "row", slot[1]))
                    .toList();
            for (int i = 0; i < frames.size(); i += 1) {
                EditorDtos.TileFrameRequest frame = frames.get(i);
                int[] slot = slots.get(i);
                copyRegion(source, composed, frame.sourceX(), frame.sourceY(), frame.width(), frame.height(), slot[0] * tileset.getTileWidth(), slot[1] * tileset.getTileHeight(), tileset.getTileWidth(), tileset.getTileHeight(), frame.blockedColors(), frame.deletedPixels());
                Map<String, Object> meta = new LinkedHashMap<>();
                meta.put("sourceRef", "upload/" + region.clientId() + "/" + i);
                meta.put("animated", Boolean.TRUE.equals(region.animated()) && i == 0);
                if (Boolean.TRUE.equals(region.animated()) && i == 0) {
                    meta.put("frameCount", frames.size());
                    meta.put("frameDuration", region.frameDuration() != null && region.frameDuration() > 0 ? region.frameDuration() : 120);
                    meta.put("frameSlots", frameSlotMetadata);
                }
                tileMap.put(slot[0] + "," + slot[1], meta);
                frameSlots.add(Map.of("col", slot[0], "row", slot[1]));
            }
            int[] first = slots.get(0);
            added.add(new AddedTileResponse(region.clientId(), first[0], first[1], frameSlots));
        }

        int newRows = Math.max(1, composed.getHeight() / tileset.getTileHeight());
        tileset.setComposedHeight(composed.getHeight());
        tileset.setRows(newRows);
        tileset.setColumns(columns);
        tileset.setTileMap(tileMap);
        replaceImage(tileset, composed);
        tilesetRepository.save(tileset);
        return new AddTilesResponse(tileset.getId(), tileset.getImageUrl(), added, tileset.getComposedHeight(), tileset.getRows());
    }

    @Transactional
    public TilesetResponse removeTile(Long tilesetId, int col, int row, String username) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        BufferedImage composed = tilesetImageStorage.read(tileset.getImageUrl());
        Map<String, Object> tileMap = new LinkedHashMap<>(tileset.getTileMap());
        clearSlots(composed, tileset, tileMap, col, row).forEach(slot -> removeGroupSlot(tileset, slot));
        tileset.setTileMap(tileMap);
        replaceImage(tileset, composed);
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    /** Clears a tile with all its animation frames and returns the freed slots. */
    private List<String> clearSlots(BufferedImage image, TilesetEntity tileset, Map<String, Object> tileMap, int col, int row) {
        int columns = Math.max(1, tileset.getComposedWidth() / tileset.getTileWidth());
        List<String> freed = new ArrayList<>();
        for (int[] slot : ownedSlots(tileMap, col, row, columns)) {
            clearTilePixels(image, tileset, slot[0], slot[1]);
            freed.add(slot[0] + "," + slot[1]);
        }
        freed.forEach(tileMap::remove);
        return freed;
    }

    @Transactional
    public TilesetResponse restitchTile(Long tilesetId, int col, int row, String username, MultipartFile sourceImage, TileRegionRequest region) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        BufferedImage source = PngReader.read(sourceImage);
        int columns = Math.max(1, tileset.getComposedWidth() / tileset.getTileWidth());
        BufferedImage composed = tilesetImageStorage.read(tileset.getImageUrl());
        Map<String, Object> tileMap = new LinkedHashMap<>(tileset.getTileMap() == null ? Map.of() : tileset.getTileMap());
        Map<String, Object> existingMeta = tileMap.get(col + "," + row) instanceof Map<?, ?> rawMeta
                ? new LinkedHashMap<>((Map<String, Object>) rawMeta)
                : new LinkedHashMap<>();
        int frameCount = Boolean.TRUE.equals(region.animated()) && region.frames() != null && !region.frames().isEmpty()
                ? region.frames().size()
                : 1;
        for (int[] oldSlot : animationFrameSlots(existingMeta, col, row, columns)) {
            tileMap.remove(oldSlot[0] + "," + oldSlot[1]);
            clearTilePixels(composed, tileset, oldSlot[0], oldSlot[1]);
        }

        List<EditorDtos.TileFrameRequest> frames = frameCount > 1
                ? region.frames()
                : List.of(new EditorDtos.TileFrameRequest(region.sourceX(), region.sourceY(), region.width(), region.height(), region.blockedColors(), region.deletedPixels()));
        List<int[]> slots = new ArrayList<>();
        slots.add(new int[] { col, row });
        if (frameCount > 1) {
            tileMap.put(col + "," + row, Map.of("reserved", true));
            slots.addAll(reserveSlots(tileMap, columns, frameCount - 1));
            tileMap.remove(col + "," + row);
        }
        int requiredRows = slots.stream().mapToInt(slot -> slot[1] + 1).max().orElse(tileset.getRows());
        int requiredHeight = requiredRows * tileset.getTileHeight();
        if (requiredHeight > composed.getHeight()) {
            composed = tilesetImageStorage.grow(composed, tileset.getComposedWidth(), requiredHeight);
        }
        List<Map<String, Integer>> frameSlotMetadata = slots.stream()
                .map(slot -> Map.of("col", slot[0], "row", slot[1]))
                .toList();
        for (int i = 0; i < frames.size(); i += 1) {
            EditorDtos.TileFrameRequest frame = frames.get(i);
            int[] slot = slots.get(i);
            int targetCol = slot[0];
            int targetRow = slot[1];
            copyRegion(
                    source,
                    composed,
                    frame.sourceX(),
                    frame.sourceY(),
                    frame.width(),
                    frame.height(),
                    targetCol * tileset.getTileWidth(),
                    targetRow * tileset.getTileHeight(),
                    tileset.getTileWidth(),
                    tileset.getTileHeight(),
                    frame.blockedColors(),
                    frame.deletedPixels()
            );
            Map<String, Object> meta = new LinkedHashMap<>();
            meta.put("sourceRef", "restitch/" + region.clientId() + "/" + i);
            meta.put("animated", frameCount > 1 && i == 0);
            if (frameCount > 1 && i == 0) {
                meta.put("frameCount", frameCount);
                meta.put("frameDuration", region.frameDuration() != null && region.frameDuration() > 0 ? region.frameDuration() : 120);
                meta.put("frameSlots", frameSlotMetadata);
            }
            tileMap.put(targetCol + "," + targetRow, meta);
        }
        tileset.setComposedHeight(Math.max(tileset.getComposedHeight(), composed.getHeight()));
        tileset.setRows(Math.max(1, composed.getHeight() / tileset.getTileHeight()));
        tileset.setTileMap(tileMap);
        replaceImage(tileset, composed);
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional
    public TilesetResponse updateTilesetGroups(Long tilesetId, String username, List<Map<String, Object>> groups) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        tileset.setEditorGroups(groups == null ? List.of(defaultObjectsGroup()) : ensureObjectsGroup(groups));
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional
    public TilesetResponse createTilesetGroup(Long tilesetId, String username, TilesetGroupRequest request) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        List<Map<String, Object>> groups = new ArrayList<>(tileset.getEditorGroups() == null ? List.of() : tileset.getEditorGroups());
        groups.add(groupFromRequest(UUID.randomUUID().toString(), request, groups.size(), List.of()));
        tileset.setEditorGroups(ensureObjectsGroup(groups));
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional
    public TilesetResponse updateTilesetGroup(Long tilesetId, String groupId, String username, TilesetGroupRequest request) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        List<Map<String, Object>> groups = new ArrayList<>(tileset.getEditorGroups() == null ? List.of() : tileset.getEditorGroups());
        tileset.setEditorGroups(groups.stream().map(group -> groupId.equals(String.valueOf(group.get("id")))
                ? mergeGroupRequest(group, request)
                : group).toList());
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional
    public TilesetResponse deleteTilesetGroup(Long tilesetId, String groupId, String username) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        List<Map<String, Object>> groups = new ArrayList<>(tileset.getEditorGroups() == null ? List.of() : tileset.getEditorGroups());
        tileset.setEditorGroups(groups.stream()
                .filter(group -> !groupId.equals(String.valueOf(group.get("id"))) || Boolean.TRUE.equals(group.get("system")))
                .toList());
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional
    public TilesetResponse assignTileToTilesetGroup(Long tilesetId, String groupId, String username, MultipartFile sourceImage, TileRegionRequest region) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        requireGroup(tileset, groupId);
        AddTilesResponse response = addTiles(tilesetId, username, sourceImage, List.of(region));
        AddedTileResponse added = response.addedTiles().isEmpty() ? null : response.addedTiles().get(0);
        if (added == null) return toTilesetResponse(tileset);
        String slot = added.col() + "," + added.row();
        List<Map<String, Object>> groups = new ArrayList<>(tileset.getEditorGroups() == null ? List.of() : tileset.getEditorGroups());
        tileset.setEditorGroups(groups.stream().map(group -> groupId.equals(String.valueOf(group.get("id")))
                ? addSlotToGroup(group, slot)
                : group).toList());
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional
    public TilesetResponse removeTileFromTilesetGroup(Long tilesetId, String groupId, int col, int row, String username) {
        requireTileInGroup(editorAccessService.requireOwnedTileset(tilesetId, username), groupId, col + "," + row);
        return removeTile(tilesetId, col, row, username);
    }

    @Transactional
    public TilesetResponse moveTileToTilesetGroup(Long sourceTilesetId, String sourceGroupId, int sourceCol, int sourceRow, String username, MoveTileRequest request) {
        if (request == null || request.targetTilesetId() == null || request.targetGroupId() == null || request.targetGroupId().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Target tileset and group are required.");
        }
        TilesetEntity sourceTileset = editorAccessService.requireOwnedTileset(sourceTilesetId, username);
        TilesetEntity targetTileset = editorAccessService.requireOwnedTileset(request.targetTilesetId(), username);
        if (!sourceTileset.getProject().getId().equals(targetTileset.getProject().getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Target tileset must belong to the same project.");
        }

        String sourceSlot = sourceCol + "," + sourceRow;
        Map<String, Object> sourceTileMap = new LinkedHashMap<>(sourceTileset.getTileMap() == null ? Map.of() : sourceTileset.getTileMap());
        Map<String, Object> sourceMeta = sourceTileMap.get(sourceSlot) instanceof Map<?, ?> rawMeta
                ? new LinkedHashMap<>((Map<String, Object>) rawMeta)
                : new LinkedHashMap<>();
        requireTileInGroup(sourceTileset, sourceGroupId, sourceSlot);
        requireGroup(targetTileset, request.targetGroupId());
        if (sourceTileset.getId().equals(targetTileset.getId()) && !Boolean.TRUE.equals(request.duplicate())) {
            return moveBetweenGroups(sourceTileset, sourceGroupId, request.targetGroupId(), sourceSlot);
        }

        BufferedImage sourceImage = tilesetImageStorage.read(sourceTileset.getImageUrl());
        BufferedImage targetImage = tilesetImageStorage.read(targetTileset.getImageUrl());
        Map<String, Object> targetTileMap = new LinkedHashMap<>(targetTileset.getTileMap() == null ? Map.of() : targetTileset.getTileMap());
        int targetColumns = Math.max(1, targetTileset.getComposedWidth() / targetTileset.getTileWidth());
        int sourceColumns = Math.max(1, sourceTileset.getComposedWidth() / sourceTileset.getTileWidth());
        List<int[]> sourceSlots = new ArrayList<>(animationFrameSlots(sourceMeta, sourceCol, sourceRow, sourceColumns));
        // Older moves kept the slots of the previous tileset, so only the slot of the tile itself is reliable.
        if (!sourceSlots.isEmpty()) sourceSlots.removeFirst();
        sourceSlots.addFirst(new int[] { sourceCol, sourceRow });
        List<int[]> targetSlots = reserveSlots(targetTileMap, targetColumns, sourceSlots.size());
        int requiredRows = targetSlots.stream().mapToInt(slot -> slot[1] + 1).max().orElse(1);
        int requiredHeight = requiredRows * targetTileset.getTileHeight();
        if (requiredHeight > targetImage.getHeight()) {
            targetImage = tilesetImageStorage.grow(targetImage, targetTileset.getComposedWidth(), requiredHeight);
        }

        for (int frame = 0; frame < sourceSlots.size(); frame += 1) {
            int[] from = sourceSlots.get(frame);
            int[] to = targetSlots.get(frame);
            copyRegion(
                    sourceImage,
                    targetImage,
                    from[0] * sourceTileset.getTileWidth(),
                    from[1] * sourceTileset.getTileHeight(),
                    sourceTileset.getTileWidth(),
                    sourceTileset.getTileHeight(),
                    to[0] * targetTileset.getTileWidth(),
                    to[1] * targetTileset.getTileHeight(),
                    targetTileset.getTileWidth(),
                    targetTileset.getTileHeight(),
                    List.of(),
                    List.of()
            );
            Map<String, Object> meta = frame == 0 ? sourceMeta : new LinkedHashMap<>(Map.of("animated", false));
            meta.put("sourceRef", "moved/" + sourceTilesetId + "/" + sourceSlot + "/" + frame);
            targetTileMap.put(to[0] + "," + to[1], meta);
        }
        if (sourceSlots.size() > 1) {
            sourceMeta.put("frameCount", targetSlots.size());
            sourceMeta.put("frameSlots", targetSlots.stream().map(slot -> Map.of("col", slot[0], "row", slot[1])).toList());
        }
        String targetSlotKey = targetSlots.get(0)[0] + "," + targetSlots.get(0)[1];
        targetTileset.setTileMap(targetTileMap);
        targetTileset.setComposedHeight(Math.max(targetTileset.getComposedHeight(), targetImage.getHeight()));
        targetTileset.setRows(Math.max(1, targetImage.getHeight() / targetTileset.getTileHeight()));
        replaceImage(targetTileset, targetImage);
        List<Map<String, Object>> targetGroups = new ArrayList<>(targetTileset.getEditorGroups() == null ? List.of() : targetTileset.getEditorGroups());
        targetTileset.setEditorGroups(ensureObjectsGroup(targetGroups.stream().map(group -> request.targetGroupId().equals(String.valueOf(group.get("id")))
                ? addSlotToGroup(group, targetSlotKey)
                : group).toList()));

        if (!Boolean.TRUE.equals(request.duplicate())) {
            List<String> freed = clearSlots(sourceImage, sourceTileset, sourceTileMap, sourceCol, sourceRow);
            sourceTileset.setTileMap(sourceTileMap);
            replaceImage(sourceTileset, sourceImage);
            freed.forEach(slot -> removeGroupSlot(sourceTileset, slot));
            tilesetRepository.save(sourceTileset);
        }

        return toTilesetResponse(tilesetRepository.save(targetTileset));
    }

    private static Map<String, Object> requireGroup(TilesetEntity tileset, String groupId) {
        List<Map<String, Object>> groups = tileset.getEditorGroups() == null ? List.of() : tileset.getEditorGroups();
        return groups.stream()
                .filter(group -> groupId.equals(String.valueOf(group.get("id"))))
                .findFirst()
                .orElseThrow(() -> new NotFoundException(
                        "The tile group no longer exists in tileset \"%s\".".formatted(tileset.getName())));
    }

    private static void requireTileInGroup(TilesetEntity tileset, String groupId, String slot) {
        if (tileset.getTileMap() == null || !tileset.getTileMap().containsKey(slot)) {
            throw new NotFoundException("The tile no longer exists in tileset \"%s\".".formatted(tileset.getName()));
        }
        Map<String, Object> group = requireGroup(tileset, groupId);
        if (!(group.get("tiles") instanceof List<?> tiles) || !tiles.contains(slot)) {
            throw new NotFoundException("The tile no longer belongs to the group \"%s\".".formatted(group.get("name")));
        }
    }

    /** The tile keeps its slot, so that its pixels and the map cells that use it stay valid. */
    private TilesetResponse moveBetweenGroups(TilesetEntity tileset, String sourceGroupId, String targetGroupId, String slot) {
        List<Map<String, Object>> groups = tileset.getEditorGroups() == null ? List.of() : tileset.getEditorGroups();
        tileset.setEditorGroups(ensureObjectsGroup(groups.stream().map(group -> {
            String groupId = String.valueOf(group.get("id"));
            if (targetGroupId.equals(groupId)) return addSlotToGroup(group, slot);
            return sourceGroupId.equals(groupId) ? removeSlotFromGroup(group, slot) : group;
        }).toList()));
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    /** Every version gets its own file, so that the previous one is still there after a rollback. */
    private void replaceImage(TilesetEntity tileset, BufferedImage image) {
        Long projectId = tileset.getProject().getId();
        String previousUrl = tileset.getImageUrl();
        tileset.setImageUrl(tilesetImageStorage.writeImage(
                projectId, "tileset-" + tileset.getId() + "-" + System.nanoTime() + ".png", image));
        tilesetRepository.save(tileset);
        retireImage(projectId, previousUrl);
    }

    /** Call this after saving the change. Another tileset can use the same image. */
    private void retireImage(Long projectId, String imageUrl) {
        if (!tilesetImageStorage.isComposedImage(projectId, imageUrl) || tilesetRepository.existsByImageUrl(imageUrl)) return;
        AfterCommit.run(() -> tilesetImageStorage.delete(imageUrl));
    }

    private void applyTileset(TilesetEntity tileset, String username, TilesetRequest request) {
        tileset.setName(normalizeName(request.name()));
        if (request.imageUrl() != null && !request.imageUrl().isBlank()) {
            String imageUrl = request.imageUrl().trim();
            // The backend copies pixels out of this image, so it must not belong to another user.
            if (imageUrl.startsWith("/assets/") && !imageUrl.equals(tileset.getImageUrl())
                    && !assetAccessService.canRead(imageUrl, username)) {
                throw new AccessDeniedException("You do not have access to this image.");
            }
            tileset.setImageUrl(imageUrl);
        }
        tileset.setAssetType(request.assetType() == null ? AssetType.ENVIRONMENT : request.assetType());
        tileset.setType(normalizeTilesetType(request.type()));
        tileset.setTileWidth(request.tileWidth() == null ? 16 : request.tileWidth());
        tileset.setTileHeight(request.tileHeight() == null ? 16 : request.tileHeight());
        tileset.setColumns(request.columns() == null ? Math.max(1, 256 / tileset.getTileWidth()) : request.columns());
        tileset.setRows(request.rows() == null ? 1 : request.rows());
        tileset.setComposedWidth(256);
        tileset.setComposedHeight(Math.max(1, tileset.getRows()) * tileset.getTileHeight());
        tileset.setMargin(request.margin() == null ? 0 : request.margin());
        tileset.setSpacing(request.spacing() == null ? 0 : request.spacing());
        tileset.setMetadata(request.metadata() == null ? Map.of() : request.metadata());
    }

    private String normalizeTilesetType(String type) {
        if ("object".equalsIgnoreCase(type)) return "object";
        return "background";
    }

    private void copyRegion(BufferedImage source, BufferedImage target, int sourceX, int sourceY, int sourceW, int sourceH, int targetX, int targetY, int targetW, int targetH, List<String> blockedColors, List<String> deletedPixels) {
        java.util.Set<String> blocked = normalizeBlockedColors(blockedColors);
        java.util.Set<String> deleted = deletedPixels == null ? java.util.Set.of() : new java.util.HashSet<>(deletedPixels);
        for (int y = 0; y < targetH; y += 1) {
            for (int x = 0; x < targetW; x += 1) {
                target.setRGB(targetX + x, targetY + y, 0);
            }
        }
        for (int y = 0; y < targetH; y += 1) {
            for (int x = 0; x < targetW; x += 1) {
                int sx = sourceX + Math.min(sourceW - 1, (x * sourceW) / targetW);
                int sy = sourceY + Math.min(sourceH - 1, (y * sourceH) / targetH);
                if (sx >= 0 && sx < source.getWidth() && sy >= 0 && sy < source.getHeight()) {
                    int rgba = source.getRGB(sx, sy);
                    String pixelKey = x + "," + y;
                    if (deleted.contains(pixelKey) || blocked.contains(rgbHex(rgba))) {
                        target.setRGB(targetX + x, targetY + y, 0);
                    } else {
                        target.setRGB(targetX + x, targetY + y, rgba);
                    }
                }
            }
        }
    }

    private java.util.Set<String> normalizeBlockedColors(List<String> colors) {
        if (colors == null || colors.isEmpty()) {
            return java.util.Set.of();
        }
        java.util.Set<String> normalized = new java.util.HashSet<>();
        for (String color : colors) {
            if (color == null) continue;
            String value = color.trim().toLowerCase();
            if (!value.startsWith("#")) {
                value = "#" + value;
            }
            if (value.matches("#[0-9a-f]{6}")) {
                normalized.add(value);
            }
        }
        return normalized;
    }

    private String rgbHex(int rgba) {
        return String.format("#%02x%02x%02x", (rgba >> 16) & 0xff, (rgba >> 8) & 0xff, rgba & 0xff);
    }

    private Map<String, Object> defaultObjectsGroup() {
        return Map.of("id", "objects", "name", "Objects", "type", "object", "system", true, "tiles", List.of());
    }

    private void clearTilePixels(BufferedImage image, TilesetEntity tileset, int col, int row) {
        int startX = col * tileset.getTileWidth();
        int startY = row * tileset.getTileHeight();
        for (int y = startY; y < startY + tileset.getTileHeight() && y < image.getHeight(); y += 1) {
            for (int x = startX; x < startX + tileset.getTileWidth() && x < image.getWidth(); x += 1) {
                image.setRGB(x, y, 0);
            }
        }
    }

    private Map<String, Object> groupFromRequest(String id, TilesetGroupRequest request, int orderIndex, List<String> tiles) {
        Map<String, Object> metadata = new LinkedHashMap<>(request.metadata() == null ? Map.of() : request.metadata());
        metadata.put("width", request.width() == null ? 1 : Math.max(1, request.width()));
        metadata.put("height", request.height() == null ? 1 : Math.max(1, request.height()));
        metadata.put("tileType", request.type() == null || request.type().isBlank() ? "floor" : request.type());
        Map<String, Object> group = new LinkedHashMap<>();
        group.put("id", id);
        group.put("name", request.name() == null || request.name().isBlank() ? "Group" : request.name().trim());
        group.put("type", request.type() == null || request.type().isBlank() ? "floor" : request.type());
        group.put("orderIndex", request.orderIndex() == null ? orderIndex : request.orderIndex());
        group.put("metadata", metadata);
        group.put("tiles", tiles);
        return group;
    }

    private Map<String, Object> mergeGroupRequest(Map<String, Object> group, TilesetGroupRequest request) {
        Map<String, Object> next = new LinkedHashMap<>(group);
        if (request.name() != null && !request.name().isBlank()) next.put("name", request.name().trim());
        if (request.type() != null && !request.type().isBlank()) next.put("type", request.type());
        if (request.orderIndex() != null) next.put("orderIndex", request.orderIndex());
        Map<String, Object> metadata = new LinkedHashMap<>((Map<String, Object>) next.getOrDefault("metadata", Map.of()));
        if (request.metadata() != null) metadata.putAll(request.metadata());
        if (request.width() != null) metadata.put("width", Math.max(1, request.width()));
        if (request.height() != null) metadata.put("height", Math.max(1, request.height()));
        if (request.type() != null && !request.type().isBlank()) metadata.put("tileType", request.type());
        next.put("metadata", metadata);
        return next;
    }

    private Map<String, Object> addSlotToGroup(Map<String, Object> group, String slot) {
        Map<String, Object> next = new LinkedHashMap<>(group);
        List<String> tiles = new ArrayList<>(((List<?>) next.getOrDefault("tiles", List.of())).stream().map(String::valueOf).toList());
        // Appending a slot does not create an editor layout reference. Keep the
        // original pairing until the editor saves a complete layout again.
        if (group.get("tileRefs") instanceof List<?> refs && refs.size() == tiles.size()) {
            next.putIfAbsent("tileRefSlots", List.copyOf(tiles));
        }
        if (!tiles.contains(slot)) tiles.add(slot);
        next.put("tiles", tiles);
        return next;
    }

    // A deleted sheet slot can be reused before the next editor save. Retire
    // its reference and settings in every group that pointed at those pixels.
    private void removeGroupSlot(TilesetEntity sheet, String slot) {
        if (sheet.getEditorGroups() == null) return;
        sheet.setEditorGroups(sheet.getEditorGroups().stream()
                .map(group -> removeSlotFromGroup(group, slot))
                .toList());
    }

    private Map<String, Object> removeSlotFromGroup(Map<String, Object> group, String slot) {
        if (!(group.get("tiles") instanceof List<?> slots) || !slots.contains(slot)) return group;
        List<?> refSlots = group.get("tileRefSlots") instanceof List<?> saved ? saved : slots;
        int index = refSlots.indexOf(slot);
        Map<String, Object> next = new LinkedHashMap<>(group);
        next.put("tiles", slots.stream().filter(value -> !slot.equals(value)).toList());
        if (index < 0) return next;
        if (group.containsKey("tileRefSlots")) {
            next.put("tileRefSlots", refSlots.stream().filter(value -> !slot.equals(value)).toList());
        }
        String removedId = null;
        if (group.get("tileRefs") instanceof List<?> refs && refs.size() == refSlots.size()) {
            var remaining = new ArrayList<>(refs);
            if (remaining.remove(index) instanceof Map<?, ?> ref) removedId = String.valueOf(ref.get("tileId"));
            next.put("tileRefs", remaining);
        }
        if (group.get("metadata") instanceof Map<?, ?> metadata
                && metadata.get("tileOverrides") instanceof Map<?, ?> overrides && !overrides.isEmpty()) {
            Map<Object, Object> updated = new LinkedHashMap<>(metadata);
            var active = new LinkedHashMap<>(overrides);
            if (removedId != null) {
                active.remove(removedId);
            } else {
                Map<Object, Object> unresolved = new LinkedHashMap<>();
                if (metadata.get("unresolvedTileOverrides") instanceof Map<?, ?> prior) unresolved.putAll(prior);
                unresolved.putAll(active);
                updated.put("unresolvedTileOverrides", unresolved);
                active.clear();
            }
            updated.put("tileOverrides", active);
            next.put("metadata", updated);
        }
        return next;
    }

    private List<Map<String, Object>> ensureObjectsGroup(List<Map<String, Object>> groups) {
        boolean hasObjects = groups.stream().anyMatch(group -> Boolean.TRUE.equals(group.get("system")) || "objects".equals(group.get("id")));
        return hasObjects ? groups : java.util.stream.Stream.concat(groups.stream(), java.util.stream.Stream.of(defaultObjectsGroup())).toList();
    }

    private TilesetResponse toTilesetResponse(TilesetEntity tileset) {
        List<TilesetTileEntity> tiles = tilesetTileRepository.findByTilesetIdOrderByTileIndexAsc(tileset.getId());
        List<TileGroupEntity> groups = tileset.getSourceImport() == null
                ? List.of()
                : tileGroupRepository.findByAssetImportIdOrderByOrderIndexAsc(tileset.getSourceImport().getId());
        return EditorMapper.toTilesetResponse(tileset, tiles, groups);
    }
}
