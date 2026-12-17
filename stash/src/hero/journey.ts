// Shared constants for the long scroll journey (scene + audio + landing agree on these).

// Butterfly progress (0..1 along the route) at which each stash receives a coin.
// 1 hollow bamboo bank, 2 mossy stump by the stream, 3 hanging lantern in the canopy,
// 4 stone shrine under the torii, 5 the home cabin (coin drop -> magic door open).
export const STASH_SB = [0.14, 0.32, 0.52, 0.72, 0.90] as const;

// The butterfly flies this far ahead of the camera along the route.
export const SB_LEAD = 0.045;

// Scroll length of the journey in viewport heights (extra-long mobile thumb-scroll).
export const SCROLL_VH_DESKTOP = 1800;
export const SCROLL_VH_MOBILE = 2200;
