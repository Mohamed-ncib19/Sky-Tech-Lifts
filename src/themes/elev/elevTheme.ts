import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral';

// The product's look (specification §6): light page, white surfaces, one blue
// accent, and a dark navy navigation rail. Colours, type and density are changed
// here and nowhere else; run `pnpm theme:build` after an edit.
//
// Each colour is a [light, dark] pair. The application runs in light mode; the
// navigation rail is rendered in dark mode, so the dark values are the navy rail.
const NAVY = '#0f1d3a';

export const elevTheme = defineTheme({
  name: 'elev',
  extends: neutralTheme,
  typography: {
    body: {family: 'var(--font-plex)', fallbacks: 'system-ui, sans-serif'},
    heading: {family: 'var(--font-plex)', fallbacks: 'system-ui, sans-serif'},
  },
  tokens: {
    '--color-accent': ['#1f5fd1', '#8ab4ff'],
    '--color-on-accent': ['#ffffff', NAVY],
    '--color-text-accent': ['#1f5fd1', '#8ab4ff'],
    '--color-background-body': ['#f3f5f9', NAVY],
    '--color-background-surface': ['#ffffff', NAVY],
  },
  components: {
    // The rail paints its own ground, so it is navy wherever the shell puts it.
    'side-nav': {base: {backgroundColor: 'var(--color-background-body)', height: '100%'}},
  },
});
