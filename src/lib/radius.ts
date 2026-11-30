// Search radius limits, shared by the filters panel (client) and the search validator (server).

export const DEFAULT_RADIUS_MILES = 25;
/** The largest radius typed as a number; past this the search has no distance limit. */
export const MAX_RADIUS_MILES = 500;
/** "500+ mi": farther than any two points on Earth, so nothing is left out by distance. */
export const ANY_RADIUS_MILES = 12_500;
/** Quick picks shown as chips next to the slider. */
export const RADIUS_OPTIONS = [5, 10, 25, 50, 100, 200, 300, 500];
/** Slider stops: fine steps nearby, coarser ones far away, then "500+". */
export const RADIUS_STOPS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 125, 150, 175, 200, 250, 300, 350, 400, 450, 500, ANY_RADIUS_MILES];

export const isAnyRadius = (miles: number) => miles > MAX_RADIUS_MILES;
/** URL value for a radius: "any" for no limit. */
export const radiusParam = (miles: number) => (isAnyRadius(miles) ? "any" : String(miles));
/** Short label: "25 mi" or "500+ mi". */
export const radiusLabel = (miles: number) => (isAnyRadius(miles) ? `${MAX_RADIUS_MILES}+ mi` : `${miles} mi`);
