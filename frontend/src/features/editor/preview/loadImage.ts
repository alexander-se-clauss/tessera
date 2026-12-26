export class ImageLoadError extends Error {}

/** `name` says in the error message which image is missing. */
export function loadImage(src: string, name: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new ImageLoadError(`The image of "${name}" could not be loaded.`))
    img.src = src
  })
}
