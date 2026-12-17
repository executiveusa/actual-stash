// Shared constants for the long scroll journey (scene + audio + landing agree on these).

// Butterfly progress (0..1 along the route) at which each stash receives a coin.
// 1 bamboo bank, 2 stump bank by the stream, 3 hanging lantern in the canopy,
// 4 stone shrine under the torii, 5 the home cabin.
export const STASH_SB = [0.15, 0.35, 0.57, 0.77, 0.95] as const;

// The butterfly flies this far ahead of the camera along the route.
export const SB_LEAD = 0.05;

// Scroll length of the journey in viewport heights.
export const SCROLL_VH_DESKTOP = 1200;
export const SCROLL_VH_MOBILE = 1000;
