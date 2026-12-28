import { createContext } from 'react'
import type { HudIconImages } from '../preview/engine/hudIcons'

/** The custom HUD icons of the project. Without them, the built-in ones are drawn, as in the game. */
export const HudArtContext = createContext<HudIconImages>({})
