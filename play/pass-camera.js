// The disc sighting contains two pixel-centre bearings, rounded to a whole
// milliradian of separation. Compare two sightings at the worst resolution
// in the view (on axis), allowing half a pixel on each axis at each rim.
export const pixels = { width: 1280, height: 720 };
export const verticalFov = 90;
const focal = pixels.height / (2 * Math.tan((verticalFov * Math.PI) / 360));
export const growthMargin = 1 + (4 * 1000 * Math.SQRT1_2) / focal;
