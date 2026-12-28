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

## Preview

The bar above the game has the volume of the music, the volume of the effects and **Mute**. They work at once and are stored in the browser, not in the project.

- One song plays at a time and repeats. Effects overlap up to a limit, and a further one replaces the oldest. They never restart the music.
- Pausing the preview or hiding its tab holds the sound. Restart and closing end it.
- Browsers can block sound until the user presses a key or clicks. The music then starts with the next key or click.
- A clip that is missing or cannot be played stays silent. The game never waits for sound.
- Music repeats without a gap if the file has none. MP3 files usually contain a short silence at their start and end, so WAV or Ogg is better for loops.

See [sound in the preview engine](../architecture/preview-engine.md#sound).
