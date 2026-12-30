# Music and sounds

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

**Assets → Music & Sounds…** lists the clips of the project. Music and effects are separate lists, and a clip stays in the list that it was uploaded to.

| | Music | Effects |
|---|---|---|
| Files | MP3, WAV (PCM, mono or stereo), Ogg (Vorbis or Opus) | The same |
| Size | Up to 10 MB | Up to 2 MB |
| Playback in the editor | Repeats, so that the seam can be checked | Once |

- **Upload.** The content decides about the format, not the file name. The clip gets the name of the file without the extension. The same file can be uploaded more than once.
- **Browser support.** Files are stored unchanged. MP3 and WAV play in all current browsers, but some older versions of Safari cannot play Ogg. The dialog says if the browser cannot play a clip.
- **Listen.** Only one clip plays at a time. It stops when the dialog closes.
- **Rename.** Settings refer to the ID of a clip, so they keep it.
- **Delete.** A clip that a setting uses is kept, and the dialog names the setting.

Settings with a sound use `AudioClipPicker` (`editor:audio`). It offers the clips of the project and the included ones of the matching kind, and plays the selected one. A setting whose clip no longer exists shows "Missing sound" and keeps its value until another one is chosen.

## Sounds of the project

**Project → Configure Sounds…** chooses one sound per cue: music, combat, items, world, menus and outcomes. `project.sounds` stores the choices, and `PUT /api/projects/{id}/sounds` replaces them all. No other endpoint changes them.

| Choice | Stored as | Effect |
|---|---|---|
| Not set | Nothing | Silent. A preset fills it. Projects from before have no sounds |
| Off | `off` | Silent. A preset asks before it changes it |
| A clip | `custom:<id>` or `bundled:<id>` | Plays the clip |

- `SOUND_CUES` in `editor:model/soundCues.ts` is the list of cues. The backend checks only the form of their names. Their IDs are stored, so they must not change.
- **Order.** `resolveSound` decides everywhere: the first local choice that is set wins, then the project, then silence. Off is a choice, too. A clip that no longer exists stays silent and nothing takes its place, so that the mistake can be noticed.
- **Local choices** use `SoundChoiceField`: project default, off or a clip. The project default shows the name of its clip. Choosing it removes the local choice.
- **Presets** (`SOUND_PRESETS`) fill what is not set and replace sounds of other presets. If they would change something that the creator has chosen, the dialog asks whether to keep or replace it.
- A clip that no longer exists marks its section and does not prevent saving.

### Included sounds

Five songs (Village, Overworld, Dungeon, Battle, Boss battle) and one effect for each cue come with the editor. They are offered as "Included" wherever a sound can be chosen.

- **Use “Adventure”** sets every cue. Overworld becomes the exploration music. Village and Dungeon are for map groups and maps. Nothing is set without this button, so existing and new projects are silent until then.
- `SOUND_PACK` in `editor:model/soundPack.ts` lists the IDs, names and cues. Projects store the IDs, so an ID must not change or disappear.
- The files are in `frontend/public/sounds`. [Origin and permitted use](../../frontend/public/sounds/README.md) are next to them.
- To change a sound, edit its notes or settings in `scripts/sound-pack` and run `node scripts/sound-pack/render.mjs [id…]`. It also sets the level: effects can be heard over the music, and several at once do not clip.

## Area music

A song belongs to a region, so that it goes on while the player walks through it.

- **Map group.** "Music" under "Group Properties" in the side panel of the group is saved at once.
- **Map.** "Music" in **Maps → Map Properties…** can replace or silence the music of the group, for example in a house.
- **Order.** `areaMusic` in `editor:model/areaMusic.ts`: the map, its group, then "Exploration" of the project. A map without a group skips the group. The inherited option names the source and the song. Below an own choice, the map says what it replaces.
- `PUT /api/maps/{id}/music` and `PUT /api/map-groups/{id}/music` are the only endpoints that change it. The music does not raise the version of the map.
- In the game, the music changes when the player has arrived, not at the start of a crossing. A warp that fails changes nothing.
- The same song is never started again. Different songs fade into each other within a second. If the player goes back during the fade, the earlier song continues where it is.

## Fights and sound events

`GameSoundtrack` in `editor:preview/audio` decides what plays. The first one that has a song wins:

1. The music of a sound event
2. A boss in the room
3. Another enemy that fights with the player
4. The [area](#area-music)

The song of a fight is the first choice that is set:

| Enemy | Order |
|---|---|
| Ordinary | "Fight music" of the enemy, of its map (**Maps → Map Properties…**), then "Battle" of the project |
| Boss | "Fight music" of the enemy, then "Boss battle" of the project |

- **Keep room music** is the choice `off` for a fight. The song of the room goes on and does not start again. New maps have it. Maps from before have no choice (`game_map.fight_music` is null), so they play "Battle" as always. Map groups have no fight music.
- `PUT /api/maps/{id}/fight-music` is the only endpoint that changes the one of a map. It does not raise the version of the map either.

- **Boss.** The fight of a boss begins when the player enters its room and ends with its defeat, whether or not it has noticed the player.
- **Fight.** Any other placed enemy fights while it has noticed the player, and for 5 s after damage in either direction, because an enemy without [senses](enemies.md#senses) never notices the player. The defeat ends its fight at once.
- **Fight music** and **Boss** are settings of the placed enemy. Among several enemies, the one that has fought the longest decides. Among several bosses in a room, this is the first one in the list of the map that has a song. An enemy without a song, also with "Keep room music", does not change the music.
- **Sound event.** The event "Sound" of the Events tab plays an effect, changes the music (also to silence) or goes back to the usual music. It [runs](objects.md#when-an-event-runs) like other events, for example when it receives a trigger. Going back plays what fits at that moment, which can be a fight.
- **After battle.** The tab Enemies creates a sound event that runs "When all enemies are defeated" (`on_all_defeated`), and leads to the ones that the map already has. All placed enemies count, with or without a trigger ID, also the ones that are added later or by a story phase. The event neither reads nor changes trigger IDs. It runs at the defeat of the last enemy, and again only if enemies have returned and all are defeated once more.
- Fights and the music of sound events end when the player leaves the map and when the run ends or the player respawns. A warp on the same map keeps them. A room whose enemies never return therefore has its usual music on the next visit.

## Combat sounds

| Cue | When | Can be replaced by |
|---|---|---|
| Player attacks | An item action starts, once per use | The item action |
| Attack hits a wall | A strike meets terrain or a solid object | The item action |
| Attack is blocked | A strike meets only immune enemies | The item action |
| Enemy attacks | Each action of an [attack](enemies.md#attacks) starts. Pauses are silent | The enemy type |
| Enemy is hurt, enemy is defeated | Once for each enemy, and never both for one strike | The enemy type |
| Player is hurt | Damage by enemies and hazards that the player survives | – |

- Wall and blocked: at most one of them per action, and only if the action had no effect before.
- A strike that meets an invincible player has no sound of its own.
- "Action sounds" in **Configure Player… → Items & Actions** and "Sounds" in **Configure Enemies…** hold the own sounds. They are stored as `sounds` of the action set and of the enemy configuration, in the same form as `project.sounds`.

## Item sounds

| Cue | When |
|---|---|
| Rupees, key, heart, other item | The player receives rupees, a small key, a heart or a quest item |
| Important reward | The player receives an item of the project, a boss key, a heart container, a dungeon map or a compass |
| Item is used | An object or event needs an item of the project or a quest item, or a dialog takes it without a reward |

- One reward has one sound, whatever its amount and wherever it comes from. If a dialog gives several things at once, the most important one counts: important reward, key, other item, heart, rupees.
- Only what changes the inventory or health can be heard. A heart with full health, rupees at the maximum and an item that the player already owns are silent.
- Paying rupees plays none of these sounds, and keys have [their own](#world-sounds). In a trade, only the reward can be heard.
- "Item sounds" in **Configure Player… → Items & Actions** replaces "Important reward" and "Item is used" for one item. They are stored as `sounds` of the item.

## World sounds

| Cue | When |
|---|---|
| Footstep | After each tile that the player has walked. Not in water, while pushing or against a wall |
| Player bumps into a wall | The player walks into terrain or a solid object |
| Block is pushed | A push starts |
| Locked | An object or event needs an item that the player does not have |
| Lock opens | An object or event uses a small key or a boss key |
| Chest opens | The action key changes the state of an object with loot |
| Door | A change of the state makes an object solid or passable |
| Switch | Any other change of the state, and an object that only sends a trigger |
| Object breaks | An item action removes or defeats an object, or makes it passable |
| Warp, checkpoint | A warp starts, a checkpoint is activated |

- Tiles do not say that they are a door or a chest. The sound follows from what the change does (`worldSounds.ts`).
- One interaction has one sound, also if it goes through several states. "Lock opens" and "Item is used" take the place of the sound for the change. Objects that do the same in the same tick are heard once.
- A bump is heard again only after the player has let go, turned or got away. It is left out if the object has already answered in the same tick, for example as a locked door.
- Each transition in the tab "States" of a tile can have its own sound or none. It is stored as `sound` of the transition in the tile settings. It is used whatever starts the transition, and also for further states of the same interaction.
- State changes that are finished because the player leaves the map are silent.

## Menu and dialog sounds

| Cue | Menu | Dialog |
|---|---|---|
| Menu opens, menu closes | Backspace | – |
| Selection moves | Another item, wearable or page | Another answer |
| Item is equipped | An item goes into a slot, or a wearable is put on | – |
| Cancel | An item is taken out of its slot | – |
| Not possible | A locked wearable, or a slot key without an item | An answer whose conditions are not met |
| Confirm | – | An answer is taken |
| Dialog goes on | – | The next page, the answers or the end |

- A key that changes nothing is silent, for example at the end of a list, while scrolling through a long answer or when it is held.
- Opening a dialog has no sound, because what opens it usually has one.
- The sound of a reward or of an item that is handed over takes the place of "Confirm" and "Dialog goes on".
- The music continues in the menu and in dialogs.

## Endings

| Cue | When |
|---|---|
| Player dies | The lethal damage, if the player has a "die" animation |
| Game over | The dialog opens after a death |
| Victory | An event ends the game |
| Respawn | The player appears again |

- All music fades out when the run ends, and nothing else starts until the next life.
- Without a "die" animation, the death and the dialog are in the same moment. Only "Game over" is heard then, or "Player dies" if "Game over" has no sound.
- The respawn stops the sounds of the ending and starts the music of the map where the player appears.
- A sound never delays the dialog or its buttons.

## Preview

The bar above the game has the volume of the music, the volume of the effects and **Mute**. They work at once and are stored in the browser, not in the project.

- One song plays at a time and repeats. Effects overlap up to a limit, and a further one replaces the oldest. They never restart the music.
- Pausing the preview or hiding its tab holds the sound. Restart and closing end it.
- Browsers can block sound until the user presses a key or clicks. The music then starts with the next key or click.
- A clip that is missing or cannot be played stays silent. The game never waits for sound.
- Music repeats without a gap if the file has none. MP3 files usually contain a short silence at their start and end, so WAV or Ogg is better for loops.

See [sound in the preview engine](../architecture/preview-engine.md#sound).
