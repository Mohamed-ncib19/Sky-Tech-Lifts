import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral';

// "Machine Room" (docs/REDESIGN_STRATEGY.md §3): a cool steel page, white
// working surfaces, an ink-navy rail, one Hoist blue accent for what can be
// clicked or is selected, and amber (the warning colour) for "waiting on you".
// Colours, type, shape and density change here and nowhere else; run
// `pnpm theme:build` after an edit.
//
// Every colour is a [light, dark] pair. Dark mode keeps the same navy family
// instead of a neutral grey, so both modes read as one product. Status colours
// (success, error, info) are the neutral theme's, which are contrast-checked.

// Shaft ink: the rail, page titles, primary text on light ground.
const INK = '#14213d';
// Hoist blue: primary buttons, links, selection, focus.
const BLUE = '#1f5fd1';
const BLUE_DARK_MODE = '#7fa8ff';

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
    // Accent: one blue, for interaction only. White on it is 5.7:1.
    '--color-accent': [BLUE, BLUE_DARK_MODE],
    '--color-accent-muted': ['#e7eefb', '#1c2a45'],
    '--color-on-accent': ['#ffffff', '#0b1220'],
    // Links are a step darker than buttons so body-size text clears 4.5:1 on steel.
    '--color-text-accent': ['#1a53b8', '#9dbcff'],
    '--color-icon-accent': [BLUE, BLUE_DARK_MODE],

    // Text: ink for reading; secondary clears 4.5:1 on white and on steel.
    '--color-text-primary': [INK, '#e8edf4'],
    '--color-text-secondary': ['#526071', '#a0abba'],
    '--color-icon-primary': [INK, '#e8edf4'],
    '--color-icon-secondary': ['#5b6878', '#97a3b3'],

    // Ground and surfaces: a cool blue-grey ground, white cards that sit on it
    // with a soft shadow and rounded corners (the dashboard mockup).
    '--color-background-body': ['#eef2f8', '#0f141c'],
    '--color-background-surface': ['#ffffff', '#161d28'],
    '--color-background-card': ['#ffffff', '#1a2230'],
    '--color-background-popover': ['#ffffff', '#1d2633'],
    '--color-background-muted': ['#e9eef4', '#222b38'],
    '--color-border': ['#dbe1e9', '#ffffff1a'],
    '--color-border-emphasized': ['#c2cbd6', '#3a4658'],

    // Call amber: a fill with ink on it, a 4 px edge or a dot; never text on white.
    '--color-warning': ['#e8a317', '#f0b93f'],
    '--color-on-warning': [INK, '#0b1220'],

    // Cards: rounder than the controls, lifted by a soft navy-tinted shadow.
    '--radius-container': '14px',
    '--shadow-low': ['0 1px 2px rgba(20, 33, 61, 0.04), 0 6px 20px rgba(20, 33, 61, 0.07)', '0 1px 2px rgba(0, 0, 0, 0.3), 0 6px 20px rgba(0, 0, 0, 0.25)'],
  },
  components: {
    // The rail is ink navy in both modes (it is drawn in this theme's dark mode).
    'side-nav': {
      base: {
        backgroundColor: INK,
        backgroundImage: 'linear-gradient(180deg, #1b2d55 0%, #14213d 55%, #101a31 100%)',
        borderInlineEnd: '1px solid #ffffff14',
        height: '100%',
      },
    },
    // The page you are on: a filled Hoist-blue pill, white text.
    'side-nav-item': {
      selected: {
        fontWeight: '600',
        backgroundColor: BLUE,
        color: '#ffffff',
      },
    },
    // The top bar sits on the page ground, without a line under it.
    'top-nav': {
      base: {
        backgroundColor: 'var(--color-background-body)',
        borderBottom: 'none',
      },
    },
    // Every card: no hairline, the soft shadow instead.
    card: {
      'variant:default': {
        borderColor: 'transparent',
        boxShadow: 'var(--shadow-low)',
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
