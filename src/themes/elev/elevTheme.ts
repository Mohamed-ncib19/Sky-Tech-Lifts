import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral';

// "Machine Room" (docs/DESIGN_SYSTEM.md §3–4): cool steel page, white working
// surfaces, an ink-navy rail, one Hoist blue accent, and amber (the warning
// colour) reserved for "waiting on you". Colours, type, shape and density are
// changed here and nowhere else; run `pnpm theme:build` after an edit.
//
// Each colour is a [light, dark] pair supporting full Light and Dark mode across
// the entire application, plus a crisp dark navy navigation rail.
const INK = '#14213d';
const DARK_BODY = '#141414';
const DARK_SURFACE = '#1e1e1e';
const DARK_CARD = '#222222';
const DARK_MUTED = '#2a2a2a';

export const elevTheme = defineTheme({
  name: 'elev',
  extends: neutralTheme,
  typography: {
    scale: {base: 14, ratio: 1.2},
    body: {family: 'var(--font-plex)', fallbacks: 'system-ui, sans-serif'},
    // Titles, references and figures: the condensed width of the same family.
    heading: {family: 'var(--font-plex-condensed)', fallbacks: 'var(--font-plex), system-ui, sans-serif'},
  },
  // Squarer than the neutral theme, like machined panels: 3 / 6 / 9 / 21.
  radius: {base: 4, multiplier: 0.75},
  motion: {character: 'crisp'},
  tokens: {
    '--color-accent': ['#1f2937', '#9ca3af'],
    '--color-on-accent': ['#ffffff', '#0b1220'],
    '--color-text-accent': ['#1f2937', '#d1d5db'],
    '--color-text-primary': [INK, '#f1f5f9'],
    '--color-text-secondary': ['#526071', '#94a3b8'],
    '--color-background-body': ['#eef2f6', DARK_BODY],
    '--color-background-surface': ['#ffffff', DARK_SURFACE],
    '--color-background-card': ['#ffffff', DARK_CARD],
    '--color-background-popover': ['#ffffff', DARK_CARD],
    '--color-background-muted': ['#e6ebf2', DARK_MUTED],
    '--color-border': ['#14213d14', '#ffffff1c'],
    '--color-border-emphasized': ['#cbd5e1', '#334155'],
    // Call amber: a fill with ink on it, never text on white.
    '--color-warning': ['#e8a317', '#f59e0b'],
    '--color-on-warning': [INK, '#0b1220'],
  },
  components: {
    // The rail uses a distinct elevated surface and crisp border edge in both light and dark modes.
    'side-nav': {
      base: {
        backgroundColor: '#1f2937',
        borderInlineEnd: '1px solid #374151',
        height: '100%',
      },
    },
    'side-nav-item': {
      selected: {
        fontWeight: '600',
      },
    },
    'top-nav': {
      base: {
        backgroundColor: 'var(--color-background-surface)',
        borderBottom: '1px solid var(--color-border)',
      },
    },
  },
  // Phones and tablets: larger controls under the thumb (field and portal).
  adaptations: {
    rules: [
      {
        when: {pointer: 'coarse'},
        value: {tokens: {'--size-element-sm': '36px', '--size-element-md': '44px', '--size-element-lg': '48px'}},
      },
    ],
  },
});
