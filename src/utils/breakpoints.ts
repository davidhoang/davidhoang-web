/**
 * Canonical viewport bands — keep in sync with design.md and variables.css comments.
 * CSS cannot use these in @media; duplicate pixel values in stylesheets.
 */
export const BREAKPOINT_COMPACT_MAX = 480;
/** Bar nav + swipe deck end here; unfolded foldables (640–767px) get the floating pill + card fan. */
export const BREAKPOINT_NAV_BAR_MAX = 639;
export const BREAKPOINT_PHONE_MAX = 767;
export const BREAKPOINT_TABLET_MIN = 768;
export const BREAKPOINT_TABLET_MAX = 1024;

export const MQ_PHONE_MAX = `(max-width: ${BREAKPOINT_PHONE_MAX}px)` as const;

/** Short touch windows can be tablet-wide without room for a desktop hero. */
export const MQ_STACKED_FAN = `${MQ_PHONE_MAX}, (pointer: coarse) and (max-width: ${BREAKPOINT_TABLET_MAX}px) and (max-height: ${BREAKPOINT_PHONE_MAX}px)`;
