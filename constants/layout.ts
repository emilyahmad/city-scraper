// Floating tab bar: ~62px tall, sitting `max(bottom inset - 6, 6)` above the screen edge
export const TAB_BAR_HEIGHT = 62;
// Space between the tab bar and the Explore card stack; the Undo button is centred in it
export const GAP_ABOVE_TAB_BAR = 48;
// How far a settings sheet's scrolling content runs past its box, under the save button and the sheet's bottom padding,
// so it scrolls to the sheet's edge instead of being cut off above the button. Pair it with a matching negative margin
// and content padding, which keep the sheet's height and the content's resting position unchanged.
export const SHEET_SAVE_OVERLAP = 112;
// Widest the floating tab bar gets; on tablets and desktop it stays centered instead of spanning the screen
export const TAB_BAR_MAX_WIDTH = 420;
// Widest a card can be (matches .tab-screen__content and .event-detail__card in global.css). Swipe distances are
// measured against this instead of the window, so a swipe on an iPad takes the same drag as on a phone.
export const CONTENT_MAX_WIDTH = 640;
