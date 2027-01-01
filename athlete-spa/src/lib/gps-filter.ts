import { haversine, type GeoPoint } from './geo';

/**
 * Turns raw GPS fixes into route points while a run is recorded: throws out
 * bad fixes, smooths the rest with a Kalman filter and adds a point only once
 * the athlete has really moved.
 *
 * Mirrored by the Android recorder (GpsFilter.java), so a run measures the same
 * whichever side recorded it. Both are tested on the same trail; change them
 * together.
 */

/** Fixes less accurate than this are noise. */
export const MAX_ACCURACY_M = 20;
/** Under trees or between tall buildings nothing better may come, so after a while this is accepted. */
const MAX_ACCURACY_POOR_SIGNAL_M = 25;
const POOR_SIGNAL_AFTER_S = 10;
/** Faster than any runner; a fix implying more is a glitch. */
const MAX_SPEED_MPS = 12;
/** Distance filter: route points are at least this far apart, and further when the fix is less accurate. */
const MIN_STEP_M = 5;
/** After a longer gap the old speed says nothing about where the athlete is now. */
const MAX_PREDICTION_S = 10;
/** How quickly a runner changes speed or direction, in m/s². Higher follows turns closer, lower smooths more. */
const ACCELERATION_MPS2 = 0.6;
/** Phones sometimes claim an accuracy they don't have. */
const MIN_NOISE_M = 3;
/** Spread of the unknown speed at the first fix, in m/s. */
const INITIAL_SPEED_SPREAD_MPS = 3;

const METRES_PER_DEGREE = (6_371_000 * Math.PI) / 180;

export interface GpsFix {
  lat: number;
  lng: number;
  /** Estimated error in metres. */
  accuracy: number;
  /** Epoch ms. */
  at: number;
}

export interface FilteredStep {
  lat: number;
  lng: number;
  /** Metres from the previous route point; 0 for the first one of a segment. */
  step: number;
}

export class GpsFilter {
  /** Current estimate: where the athlete is and how fast they move north and east (m/s). */
  private estimate: GeoPoint | null = null;
  private speedN = 0;
  private speedE = 0;
  /** Uncertainty of the position, of the speed, and how the two are linked; the same north and east. */
  private varPos = 0;
  private varSpeed = 0;
  private covariance = 0;

  private routePoint: GeoPoint | null = null;
  /** When the last fix within MAX_ACCURACY_M came, or the first fix of any kind. */
  private preciseAt: number | null = null;

  /** Call on start and after a pause: the next good fix begins a new segment, with no distance to it. */
  startSegment(): void {
    this.estimate = null;
    this.routePoint = null;
    this.preciseAt = null;
  }

  /** The route point this fix adds, or null when it adds none. */
  add(fix: GpsFix): FilteredStep | null {
    if (!this.isAccurateEnough(fix)) return null;

    const last = this.estimate;
    if (last) {
      const elapsedS = (fix.at - last.at) / 1000;
      if (elapsedS <= 0) return null;
      if (haversine(last, fix) > MAX_SPEED_MPS * Math.max(1, elapsedS)) return null;
      if (elapsedS > MAX_PREDICTION_S) this.restartAt(fix);
      else this.update(last, fix, elapsedS);
    } else {
      this.restartAt(fix);
    }

    const { lat, lng } = this.estimate!;
    const step = this.routePoint ? haversine(this.routePoint, this.estimate!) : 0;
    // Closer than the error of the fix means standing still, with GPS wandering around.
    if (this.routePoint && step < Math.max(MIN_STEP_M, fix.accuracy)) return null;
    this.routePoint = { lat, lng, at: fix.at };
    return { lat, lng, step };
  }

  private isAccurateEnough({ accuracy, at }: GpsFix): boolean {
    this.preciseAt ??= at;
    if (accuracy <= MAX_ACCURACY_M) {
      this.preciseAt = at;
      return true;
    }
    return accuracy <= MAX_ACCURACY_POOR_SIGNAL_M && at - this.preciseAt >= POOR_SIGNAL_AFTER_S * 1000;
  }

  private restartAt(fix: GpsFix): void {
    this.estimate = { lat: fix.lat, lng: fix.lng, at: fix.at };
    this.speedN = 0;
    this.speedE = 0;
    this.varPos = Math.max(MIN_NOISE_M, fix.accuracy) ** 2;
    this.varSpeed = INITIAL_SPEED_SPREAD_MPS ** 2;
    this.covariance = 0;
  }

  /** One Kalman step: predict from the last position and speed, then lean towards the fix. */
  private update(last: GeoPoint, fix: GpsFix, dt: number): void {
    const perLat = METRES_PER_DEGREE;
    const perLng = METRES_PER_DEGREE * Math.cos((last.lat * Math.PI) / 180);
    const q = ACCELERATION_MPS2 ** 2;

    const lat = last.lat + (this.speedN * dt) / perLat;
    const lng = last.lng + (this.speedE * dt) / perLng;
    const varPos = this.varPos + dt * (2 * this.covariance + dt * this.varSpeed) + (q * dt ** 4) / 4;
    const covariance = this.covariance + dt * this.varSpeed + (q * dt ** 3) / 2;
    const varSpeed = this.varSpeed + q * dt ** 2;

    const noise = Math.max(MIN_NOISE_M, fix.accuracy) ** 2;
    const gainPos = varPos / (varPos + noise);
    const gainSpeed = covariance / (varPos + noise);
    const offN = (fix.lat - lat) * perLat;
    const offE = (fix.lng - lng) * perLng;

    this.estimate = { lat: lat + (gainPos * offN) / perLat, lng: lng + (gainPos * offE) / perLng, at: fix.at };
    this.speedN += gainSpeed * offN;
    this.speedE += gainSpeed * offE;
    this.varPos = (1 - gainPos) * varPos;
    this.covariance = (1 - gainPos) * covariance;
    this.varSpeed = varSpeed - gainSpeed * covariance;
  }
}
