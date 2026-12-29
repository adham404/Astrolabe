/** WGS-84 equatorial radius (km). One scene unit in @repo/globe equals this length. */
export const EARTH_RADIUS_KM = 6378.137;
export const EARTH_FLATTENING = 1 / 298.257223563;
/** Eccentricity squared of the WGS-84 ellipsoid. */
export const EARTH_E2 = EARTH_FLATTENING * (2 - EARTH_FLATTENING);
/** Earth's gravitational parameter (km^3/s^2), WGS-72 as used by SGP4. */
export const MU_KM3_S2 = 398600.8;

export const MS_PER_HOUR = 3_600_000;
export const DEG = Math.PI / 180;
