type SharedImage = { image: HTMLImageElement; isLoaded: boolean; listeners: Set<() => void> }

const sharedImages = new Map<string, SharedImage>()

/**
 * Loads an image once for everyone who uses it at the same time. `onLoad` runs at once if it is already loaded.
 * Call the returned function when the image is no longer needed.
 */
export function loadSharedImage(url: string, onLoad: (image: HTMLImageElement) => void) {
  let shared = sharedImages.get(url)
  if (!shared) {
    const created: SharedImage = { image: new Image(), isLoaded: false, listeners: new Set() }
    const { image, listeners } = created
    const forget = () => { if (sharedImages.get(url) === created) sharedImages.delete(url) }
    image.onload = () => {
      created.isLoaded = true
      for (const listener of listeners) listener()
    }
    image.onerror = forget
    sharedImages.set(url, created)
    image.src = url
    shared = created
  }
  const { image, isLoaded, listeners } = shared
  const listener = () => onLoad(image)
  listeners.add(listener)
  if (isLoaded) listener()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && sharedImages.get(url)?.image === image) sharedImages.delete(url)
  }
}
