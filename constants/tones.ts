import { CATEGORY_STYLES } from '@/constants/categories';
import type { EventItem, EventTone } from '@/types/events';

// Soft pastel gradients, after the shapes in screenshots/design-references/gradients.jpg.
// Each card fades from a pale tint at the top to a deeper pastel at the bottom, with a second hue
// glowing in from the bottom-right corner and a softer glow on the sides (drawn by components/ToneGradient.tsx).
// Every stop stays light enough for the cards' dark text.
type ToneGradient = {
  // Top to bottom: palest to deepest
  vertical: readonly [string, string, string, string];
  // Second hue blooming from the bottom-right corner, as a 6-digit hex (alpha is added when drawn)
  bloom: string;
  // Side glow, as a 6-digit hex
  side: string;
};

export const TONE_GRADIENTS: Record<EventTone, ToneGradient> = {
  // Peach into coral, with a butter-yellow corner
  orange: { vertical: ['#fff0e8', '#ffdccb', '#ffc2a6', '#ffad8f'], bloom: '#ffe49a', side: '#ffb8c6' },
  // Periwinkle with a sky-blue corner
  blue: { vertical: ['#eef2ff', '#d9e2ff', '#c2d1ff', '#b0c3ff'], bloom: '#bfeaff', side: '#d9ccff' },
  // Mint with a lime corner
  green: { vertical: ['#eefbf0', '#d6f4dc', '#bdecc8', '#a8e3b8'], bloom: '#e4ffa8', side: '#bff2e4' },
  // Blush pink into lavender-blue
  pink: { vertical: ['#fff0f6', '#ffdcec', '#ffc4de', '#fbb0d3'], bloom: '#cdc8ff', side: '#ffd0f2' },
  // Butter yellow with a lilac corner
  yellow: { vertical: ['#fffbe6', '#fff2bf', '#fbe7a0', '#f5dc86'], bloom: '#dccfff', side: '#e8f7a8' },
  // Seafoam with a mint corner
  teal: { vertical: ['#ecfbf8', '#d2f3ec', '#b6e9df', '#9fdfd3'], bloom: '#c8f5d0', side: '#c4e8ff' },
  // Lilac with a pink corner
  violet: { vertical: ['#f6efff', '#e9dbff', '#dbc7ff', '#cdb5ff'], bloom: '#ffc8e6', side: '#f2d4ff' },
  // Warm neutral with a peach corner, for events that fit no category
  sand: { vertical: ['#faf6f0', '#f0e8dc', '#e4d8c6', '#d9cab4'], bloom: '#ffdcc8', side: '#ece4ff' },
};

// One solid color per tone, for places that can't draw a gradient (map pins)
export const TONE_COLORS: Record<EventTone, string> = Object.fromEntries(
  Object.entries(TONE_GRADIENTS).map(([tone, { vertical }]) => [tone, vertical[3]]),
) as Record<EventTone, string>;

// An event's color comes from its main category, looked up here rather than read from event.tone, so pinned events
// and responses from an older API build follow the current CATEGORY_STYLES too.
export const eventTone = (event: Pick<EventItem, 'category' | 'tone'>): EventTone =>
  CATEGORY_STYLES[event.category]?.tone ?? (event.tone in TONE_GRADIENTS ? event.tone : 'sand');

// App accent: buttons, selected chips, sliders and progress bars. Pastel mint → aqua → sky blue. Too light for white
// text, so labels on it are dark (.accent-label in global.css).
export const ACCENT_GRADIENT = ['#a6ecc9', '#9edcdf', '#a9c6f5'] as const;
// Light accent for icons, text and borders on the dark background
export const ACCENT_COLOR = '#b8f0e0';
