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
