import type { SpriteStateTag } from '../../model/sprite'

export { getSpriteFrameSourceRect } from '../../model/sprite'
export type { SpriteCategory, SpriteDefinition, SpriteFrame, SpriteState, SpriteStateTag } from '../../model/sprite'

export const TAG_COLORS: Record<SpriteStateTag, string> = {
  idle: '#388bfd',
  walk: '#3d8a4e',
  run: '#7ab648',
  jump: '#C0DD97',
  fall: '#8b949e',
  attack: '#e84b4a',
  hurt: '#e8a832',
  die: '#6a0000',
  drown: '#2b7f8c',
  swim: '#1a5a9a',
  climb: '#5c3e1a',
  push: '#6e5628',
  carry: '#323248',
  sit: '#6d5d8c',
  sleep: '#465a7a',
  custom: '#6a737d',
}
