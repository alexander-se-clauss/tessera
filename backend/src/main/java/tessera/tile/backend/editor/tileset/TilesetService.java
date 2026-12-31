package tessera.tile.backend.editor.tileset;

import static tessera.tile.backend.editor.EditorValidation.normalizeName;

import tessera.tile.backend.editor.AfterCommit;
import tessera.tile.backend.editor.AssetAccessService;
import tessera.tile.backend.editor.DropValidation;
import tessera.tile.backend.editor.EditorAccessService;
import tessera.tile.backend.editor.EditorMapper;
import tessera.tile.backend.editor.EnemyTypeUsage;
import tessera.tile.backend.editor.ObjectTypeRepository;
import tessera.tile.backend.editor.ObjectTypeUsage;
import tessera.tile.backend.editor.SourceImageService;
import tessera.tile.backend.editor.SoundReferences;
import tessera.tile.backend.editor.SpriteReferences;
import tessera.tile.backend.editor.TileGroupRepository;
import tessera.tile.backend.editor.TilesetImageStorage;
import tessera.tile.backend.editor.TilesetRepository;
import tessera.tile.backend.editor.TilesetTileRepository;
import tessera.tile.backend.common.NotFoundException;
import tessera.tile.backend.editor.tileset.TilesetDtos.AddTilesResponse;
import tessera.tile.backend.editor.tileset.TilesetDtos.AddedTileResponse;
import tessera.tile.backend.editor.tileset.TilesetDtos.MoveTileRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;
import tessera.tile.backend.editor.EditorDtos.TilesetResponse;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetGroupRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileRegionRequest;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.PlayerConfigData;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.SpriteActionData;
import tessera.tile.backend.editor.model.SpriteCategory;
import tessera.tile.backend.editor.model.SpriteStateData;
import tessera.tile.backend.editor.model.TileGroupEntity;
import tessera.tile.backend.editor.model.TilesetEntity;
import tessera.tile.backend.editor.model.TilesetTileEntity;
import java.awt.image.BufferedImage;
import java.util.List;
import java.util.Map;
import java.util.Set;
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
    private final SourceImageService sourceImageService;
    private final SpriteReferences spriteReferences;
    private final EnemyTypeUsage enemyTypeUsage;
    private final NpcUsage npcUsage;
    private final SoundReferences soundReferences;
    private final DestructionEffects destructionEffects;
    private final SpritePartUsage spritePartUsage;

    public TilesetService(
            TilesetRepository tilesetRepository,
            TilesetTileRepository tilesetTileRepository,
            TileGroupRepository tileGroupRepository,
            EditorAccessService editorAccessService,
            TilesetImageStorage tilesetImageStorage,
            AssetAccessService assetAccessService,
            ObjectTypeRepository objectTypeRepository,
            ObjectTypeUsage objectTypeUsage,
            SourceImageService sourceImageService,
            SpriteReferences spriteReferences,
            EnemyTypeUsage enemyTypeUsage,
            NpcUsage npcUsage,
            SoundReferences soundReferences,
            DestructionEffects destructionEffects,
            SpritePartUsage spritePartUsage
    ) {
        this.tilesetRepository = tilesetRepository;
        this.tilesetTileRepository = tilesetTileRepository;
        this.tileGroupRepository = tileGroupRepository;
        this.editorAccessService = editorAccessService;
        this.tilesetImageStorage = tilesetImageStorage;
        this.assetAccessService = assetAccessService;
        this.objectTypeRepository = objectTypeRepository;
        this.objectTypeUsage = objectTypeUsage;
        this.sourceImageService = sourceImageService;
        this.spriteReferences = spriteReferences;
        this.enemyTypeUsage = enemyTypeUsage;
        this.npcUsage = npcUsage;
        this.soundReferences = soundReferences;
        this.destructionEffects = destructionEffects;
        this.spritePartUsage = spritePartUsage;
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
            tileset.setEditorGroups(List.of());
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
        enemyTypeUsage.requireSpriteUnused(tileset);
        npcUsage.requireSpriteUnused(tileset);
        destructionEffects.requireSpriteUnused(tileset);
        spritePartUsage.requireSpriteUnused(tileset);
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

        TileSourceReader source = new TileSourceReader(sourceImageService, tileset.getProject().getId(), sourceImage);

        TilesetComposer.AddedTiles added = TilesetComposer.addTiles(readSheet(tileset), regions, source::region);
        ComposedSheet sheet = added.sheet();
        tileset.setComposedHeight(sheet.height());
        tileset.setRows(sheet.rows());
        tileset.setColumns(sheet.columns());
        tileset.setTileMap(sheet.tileMap());
        replaceImage(tileset, sheet.image());
        tilesetRepository.save(tileset);
        return new AddTilesResponse(tileset.getId(), tileset.getImageUrl(), added.tiles(), tileset.getComposedHeight(), tileset.getRows());
    }

    @Transactional
    public TilesetResponse removeTile(Long tilesetId, int col, int row, String username) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        TilesetComposer.RemovedTile removed = TilesetComposer.removeTile(readSheet(tileset), col, row);
        removed.freedSlots().forEach(slot -> removeGroupSlot(tileset, slot));
        tileset.setTileMap(removed.sheet().tileMap());
        replaceImage(tileset, removed.sheet().image());
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional
    public TilesetResponse restitchTile(Long tilesetId, int col, int row, String username, MultipartFile sourceImage, TileRegionRequest region) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        TileSourceReader source = new TileSourceReader(sourceImageService, tileset.getProject().getId(), sourceImage);
        applySheet(tileset, TilesetComposer.restitchTile(readSheet(tileset), col, row, region, source::region));
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional
    public TilesetResponse updateTilesetGroups(Long tilesetId, String username, List<Map<String, Object>> groups) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        changeGroups(tileset, groups == null ? List.of() : groups);
        tileset.setTileMap(TilePixelSettings.fromGroups(tileset.getEditorGroups(), tileset.getTileMap()));
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional
    public TilesetResponse createTilesetGroup(Long tilesetId, String username, TilesetGroupRequest request) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        List<Map<String, Object>> groups = TilesetGroups.create(tileset.getEditorGroups(), UUID.randomUUID().toString(), request);
        requireValidSettings(tileset, groups);
        tileset.setEditorGroups(groups);
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional
    public TilesetResponse updateTilesetGroup(Long tilesetId, String groupId, String username, TilesetGroupRequest request) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        changeGroups(tileset, TilesetGroups.update(tileset.getEditorGroups(), groupId, request));
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    @Transactional
    public TilesetResponse deleteTilesetGroup(Long tilesetId, String groupId, String username) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        changeGroups(tileset, TilesetGroups.delete(tileset.getEditorGroups(), groupId));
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
        tileset.setEditorGroups(TilesetGroups.addSlot(tileset.getEditorGroups(), groupId, slot));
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
        requireTileInGroup(sourceTileset, sourceGroupId, sourceSlot);
        requireGroup(targetTileset, request.targetGroupId());
        if (sourceTileset.getId().equals(targetTileset.getId()) && !Boolean.TRUE.equals(request.duplicate())) {
            return moveBetweenGroups(sourceTileset, sourceGroupId, request.targetGroupId(), sourceSlot);
        }

        ComposedSheet sourceSheet = readSheet(sourceTileset);
        ComposedSheet targetSheet = readSheet(targetTileset);
        TilesetComposer.CopiedTile copied =
                TilesetComposer.copyTile(sourceSheet, sourceTilesetId, sourceCol, sourceRow, targetSheet);
        applySheet(targetTileset, copied.sheet());
        targetTileset.setEditorGroups(TilesetGroups.addSlot(targetTileset.getEditorGroups(), request.targetGroupId(), copied.slot()));

        if (!Boolean.TRUE.equals(request.duplicate())) {
            TilesetComposer.RemovedTile removed = TilesetComposer.removeTile(sourceSheet, sourceCol, sourceRow);
            sourceTileset.setTileMap(removed.sheet().tileMap());
            replaceImage(sourceTileset, removed.sheet().image());
            removed.freedSlots().forEach(slot -> removeGroupSlot(sourceTileset, slot));
            tilesetRepository.save(sourceTileset);
        }

        return toTilesetResponse(tilesetRepository.save(targetTileset));
    }

    private static Map<String, Object> requireGroup(TilesetEntity tileset, String groupId) {
        return TilesetGroups.find(tileset.getEditorGroups(), groupId)
                .orElseThrow(() -> new NotFoundException(
                        "The tile group no longer exists in tileset \"%s\".".formatted(tileset.getName())));
    }

    private static void requireTileInGroup(TilesetEntity tileset, String groupId, String slot) {
        if (tileset.getTileMap() == null || !tileset.getTileMap().containsKey(slot)) {
            throw new NotFoundException("The tile no longer exists in tileset \"%s\".".formatted(tileset.getName()));
        }
        Map<String, Object> group = requireGroup(tileset, groupId);
        if (!TilesetGroups.containsSlot(group, slot)) {
            throw new NotFoundException("The tile no longer belongs to the group \"%s\".".formatted(group.get("name")));
        }
    }

    /** The tile keeps its slot, so that its pixels and the map cells that use it stay valid. */
    private TilesetResponse moveBetweenGroups(TilesetEntity tileset, String sourceGroupId, String targetGroupId, String slot) {
        changeGroups(tileset, TilesetGroups.moveSlot(tileset.getEditorGroups(), sourceGroupId, targetGroupId, slot));
        return toTilesetResponse(tilesetRepository.save(tileset));
    }

    private ComposedSheet readSheet(TilesetEntity tileset) {
        return new ComposedSheet(
                tilesetImageStorage.read(tileset.getImageUrl()),
                tileset.getTileMap() == null ? Map.of() : tileset.getTileMap(),
                tileset.getComposedWidth(), tileset.getTileWidth(), tileset.getTileHeight());
    }

    private void applySheet(TilesetEntity tileset, ComposedSheet sheet) {
        tileset.setTileMap(sheet.tileMap());
        tileset.setComposedHeight(Math.max(tileset.getComposedHeight(), sheet.height()));
        tileset.setRows(sheet.rows());
        replaceImage(tileset, sheet.image());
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
        Map<String, Object> metadata = request.metadata() == null ? Map.of() : request.metadata();
        AssetType assetType = request.assetType() == null ? AssetType.ENVIRONMENT : request.assetType();
        destructionEffects.requireNoUsedStateLost(tileset, assetType, metadata);
        if (assetType == AssetType.CHARACTER) requireCategoryAllowed(tileset, SpriteCategory.fromMetadata(metadata));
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
        tileset.setAssetType(assetType);
        tileset.setType(normalizeTilesetType(request.type()));
        tileset.setTileWidth(request.tileWidth() == null ? 16 : request.tileWidth());
        tileset.setTileHeight(request.tileHeight() == null ? 16 : request.tileHeight());
        tileset.setColumns(request.columns() == null ? Math.max(1, 256 / tileset.getTileWidth()) : request.columns());
        tileset.setRows(request.rows() == null ? 1 : request.rows());
        tileset.setComposedWidth(256);
        tileset.setComposedHeight(Math.max(1, tileset.getRows()) * tileset.getTileHeight());
        tileset.setMargin(request.margin() == null ? 0 : request.margin());
        tileset.setSpacing(request.spacing() == null ? 0 : request.spacing());
        SpriteStateValidation.validate(metadata);
        validateSpriteParts(tileset, metadata);
        tileset.setMetadata(metadata);
    }

    /** Another category must not make the references to the sprite invalid. Call it before the change. */
    private void requireCategoryAllowed(TilesetEntity sprite, SpriteCategory category) {
        if (sprite.getId() == null || sprite.getAssetType() != AssetType.CHARACTER || SpriteCategory.of(sprite) == category) return;
        if (category == SpriteCategory.CHARACTER) {
            destructionEffects.requireSpriteUnused(sprite);
            return;
        }
        PlayerConfigData player = sprite.getProject().getPlayerConfig();
        if (player != null && sprite.getId().equals(player.spriteId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Sprite \"%s\" is still used by the player. Choose another sprite in Configure player first.".formatted(sprite.getName()));
        }
        enemyTypeUsage.requireSpriteUnused(sprite);
        npcUsage.requireSpriteUnused(sprite);
    }

    private void validateSpriteParts(TilesetEntity tileset, Map<String, Object> metadata) {
        SpriteActionValidation.validate(SpriteActionData.fromMetadata(metadata));
        SpritePartValidation.validateStates(SpriteStateData.fromMetadata(metadata));
        spriteReferences.requireValid(
                tileset.getProject(),
                SpritePartValidation.spriteIds(metadata),
                SpritePartValidation.spriteIds(tileset.getMetadata()));
    }

    private String normalizeTilesetType(String type) {
        if ("object".equalsIgnoreCase(type)) return "object";
        return "background";
    }

    private void requireValidSettings(TilesetEntity tileset, List<Map<String, Object>> groups) {
        ContactReactionValidation.requireValid(groups);
        DropValidation.requireValidTiles(groups);
        destructionEffects.requireValid(tileset.getProject(), groups, tileset.getEditorGroups());
        Set<String> sounds = TransitionSounds.of(groups);
        if (!sounds.isEmpty()) soundReferences.requireValid(tileset.getProject().getId(), sounds, TransitionSounds.of(tileset.getEditorGroups()));
    }

    private void changeGroups(TilesetEntity tileset, List<Map<String, Object>> groups) {
        requireValidSettings(tileset, groups);
        objectTypeUsage.requireNoRemovedTileStateInUse(tileset, groups);
        tileset.setEditorGroups(groups);
    }

    private void removeGroupSlot(TilesetEntity tileset, String slot) {
        if (tileset.getEditorGroups() == null) return;
        changeGroups(tileset, TilesetGroups.removeSlot(tileset.getEditorGroups(), slot));
    }

    private TilesetResponse toTilesetResponse(TilesetEntity tileset) {
        List<TilesetTileEntity> tiles = tilesetTileRepository.findByTilesetIdOrderByTileIndexAsc(tileset.getId());
        List<TileGroupEntity> groups = tileset.getSourceImport() == null
                ? List.of()
                : tileGroupRepository.findByAssetImportIdOrderByOrderIndexAsc(tileset.getSourceImport().getId());
        return EditorMapper.toTilesetResponse(tileset, tiles, groups);
    }
}
