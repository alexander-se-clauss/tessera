import type { PixelArt } from './pixelArt'

/** `m` is the main color and `h` the highlight, as letters of `drawPixelArt`. */
const TUNIC = [
  '..ooo..ooo..',
  '.ohmmoommmo.',
  'ohmmmmmmmmmo',
  'ommommmmommo',
  'ommohmmmommo',
  '.oo.hmmm.oo.',
  '...ohmmmo...',
  '...oaaaao...',
  '...ohmmmo...',
  '..ohmmmmmo..',
  '..ohmmmmmo..',
  '..oooooooo..',
]

const BOOTS = [
  '.oooo..oooo.',
  '.ohhho.ohhho',
  '.ommmo.ommmo',
  '.ohmmo.ohmmo',
  '.ohmmo.ohmmo',
  '.ohmmo.ohmmo',
  'oohmmoohmmo.',
  'ohmmmohmmmo.',
  'ommmmommmmo.',
  'oooooooooo..',
]

const colored = (art: string[], main: string, highlight: string): PixelArt => (
  art.map((row) => row.replaceAll('m', main).replaceAll('h', highlight))
)

export const tunicArt = (main: string, highlight: string) => colored(TUNIC, main, highlight)
export const bootsArt = (main: string, highlight: string) => colored(BOOTS, main, highlight)

export const CHECK_ART: PixelArt = [
  'ooooooooo',
  'ogggggglo',
  'oggggglgo',
  'oglggglgo',
  'ogglglggo',
  'ogggllggo',
  'ogggggggo',
  'ooooooooo',
]

export const LOCK_ART: PixelArt = [
  '..ooo..',
  '.o...o.',
  '.o...o.',
  'ooooooo',
  'oyyoyyo',
  'oyyoyao',
  'oyyyyao',
  'ooooooo',
]
