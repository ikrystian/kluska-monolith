import * as polyline from 'polyline-encoded';
import { simplifyRoute, type GeoPoint } from './geo';

/** Bends smaller than this are GPS wobble, not worth drawing. */
const TOLERANCE_M = 1.5;

/**
 * A run's route as the encoded line maps draw. Only the line is simplified: the
 * run's `points` keep every time and altitude, which splits and pace need.
 */
export const encodeRoute = (points: GeoPoint[]): string =>
  polyline.encode(simplifyRoute(points, TOLERANCE_M).map(p => [p.lat, p.lng]));
