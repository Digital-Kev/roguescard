import { createContext } from 'react';
import { THEMES, type ThemeSpec } from '../themes/themes';

/** Theme for cards and holograms below this point (the gallery nests one per tile). */
export const ThemeCtx = createContext<ThemeSpec>(THEMES[0]);

/** The player's choice: 3D hologram battles, or flat card battles for older devices. */
export const Battles3dCtx = createContext(true);
