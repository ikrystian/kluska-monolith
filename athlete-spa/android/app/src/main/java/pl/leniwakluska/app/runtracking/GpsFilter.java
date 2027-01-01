package pl.leniwakluska.app.runtracking;

/**
 * Turns raw GPS fixes into route points while a run is recorded: throws out
 * bad fixes, smooths the rest with a Kalman filter and adds a point only once
 * the athlete has really moved.
 *
 * Mirrors the WebView recorder's src/lib/gps-filter.ts, so a run measures the
 * same whichever side recorded it. Both are tested on the same trail; change
 * them together. Not thread-safe: RunRecorder calls it under its lock.
 */
final class GpsFilter {

    /** A route point to add. */
    static final class Step {
        final double lat;
        final double lng;
        /** Metres from the previous route point; 0 for the first one of a segment. */
        final double metres;

        Step(double lat, double lng, double metres) {
            this.lat = lat;
            this.lng = lng;
            this.metres = metres;
        }
    }

    /** Fixes less accurate than this are noise. */
    private static final double MAX_ACCURACY_M = 20;
    /** Under trees or between tall buildings nothing better may come, so after a while this is accepted. */
    private static final double MAX_ACCURACY_POOR_SIGNAL_M = 25;
    private static final long POOR_SIGNAL_AFTER_MS = 10_000;
    /** Faster than any runner; a fix implying more is a glitch. */
    private static final double MAX_SPEED_MPS = 12;
    /** Distance filter: route points are at least this far apart, and further when the fix is less accurate. */
    private static final double MIN_STEP_M = 5;
    /** After a longer gap the old speed says nothing about where the athlete is now. */
    private static final double MAX_PREDICTION_S = 10;
    /** How quickly a runner changes speed or direction, in m/s². Higher follows turns closer, lower smooths more. */
    private static final double ACCELERATION_MPS2 = 0.6;
    /** Phones sometimes claim an accuracy they don't have. */
    private static final double MIN_NOISE_M = 3;
    /** Spread of the unknown speed at the first fix, in m/s. */
    private static final double INITIAL_SPEED_SPREAD_MPS = 3;

    private static final double EARTH_RADIUS_M = 6_371_000;
    private static final double METRES_PER_DEGREE = EARTH_RADIUS_M * Math.PI / 180;

    /** Current estimate: where the athlete is and how fast they move north and east (m/s). */
    private boolean hasEstimate;
    private double lat;
    private double lng;
    private long at;
    private double speedN;
    private double speedE;
    /** Uncertainty of the position, of the speed, and how the two are linked; the same north and east. */
    private double varPos;
    private double varSpeed;
    private double covariance;

    private boolean hasRoutePoint;
    private double routeLat;
    private double routeLng;
    /** When the last fix within MAX_ACCURACY_M came, or the first fix of any kind. */
    private Long preciseAt;

    /** Call on start and after a pause: the next good fix begins a new segment, with no distance to it. */
    void startSegment() {
        hasEstimate = false;
        hasRoutePoint = false;
        preciseAt = null;
    }

    /** The route point this fix adds, or null when it adds none. */
    Step add(double fixLat, double fixLng, double accuracy, long fixAt) {
        if (!isAccurateEnough(accuracy, fixAt)) return null;

        if (hasEstimate) {
            double elapsedS = (fixAt - at) / 1000.0;
            if (elapsedS <= 0) return null;
            if (haversine(lat, lng, fixLat, fixLng) > MAX_SPEED_MPS * Math.max(1, elapsedS)) return null;
            if (elapsedS > MAX_PREDICTION_S) restartAt(fixLat, fixLng, accuracy);
            else update(fixLat, fixLng, accuracy, elapsedS);
        } else {
            restartAt(fixLat, fixLng, accuracy);
        }
        at = fixAt;

        double step = hasRoutePoint ? haversine(routeLat, routeLng, lat, lng) : 0;
        // Closer than the error of the fix means standing still, with GPS wandering around.
        if (hasRoutePoint && step < Math.max(MIN_STEP_M, accuracy)) return null;
        hasRoutePoint = true;
        routeLat = lat;
        routeLng = lng;
        return new Step(lat, lng, step);
    }

    private boolean isAccurateEnough(double accuracy, long fixAt) {
        if (preciseAt == null) preciseAt = fixAt;
        if (accuracy <= MAX_ACCURACY_M) {
            preciseAt = fixAt;
            return true;
        }
        return accuracy <= MAX_ACCURACY_POOR_SIGNAL_M && fixAt - preciseAt >= POOR_SIGNAL_AFTER_MS;
    }

    private void restartAt(double fixLat, double fixLng, double accuracy) {
        hasEstimate = true;
        lat = fixLat;
        lng = fixLng;
        speedN = 0;
        speedE = 0;
        varPos = square(Math.max(MIN_NOISE_M, accuracy));
        varSpeed = square(INITIAL_SPEED_SPREAD_MPS);
        covariance = 0;
    }

    /** One Kalman step: predict from the last position and speed, then lean towards the fix. */
    private void update(double fixLat, double fixLng, double accuracy, double dt) {
        double perLat = METRES_PER_DEGREE;
        double perLng = METRES_PER_DEGREE * Math.cos(Math.toRadians(lat));
        double q = square(ACCELERATION_MPS2);

        double nextLat = lat + speedN * dt / perLat;
        double nextLng = lng + speedE * dt / perLng;
        double nextVarPos = varPos + dt * (2 * covariance + dt * varSpeed) + q * square(square(dt)) / 4;
        double nextCovariance = covariance + dt * varSpeed + q * dt * dt * dt / 2;
        double nextVarSpeed = varSpeed + q * square(dt);

        double noise = square(Math.max(MIN_NOISE_M, accuracy));
        double gainPos = nextVarPos / (nextVarPos + noise);
        double gainSpeed = nextCovariance / (nextVarPos + noise);
        double offN = (fixLat - nextLat) * perLat;
        double offE = (fixLng - nextLng) * perLng;

        lat = nextLat + gainPos * offN / perLat;
        lng = nextLng + gainPos * offE / perLng;
        speedN += gainSpeed * offN;
        speedE += gainSpeed * offE;
        varPos = (1 - gainPos) * nextVarPos;
        covariance = (1 - gainPos) * nextCovariance;
        varSpeed = nextVarSpeed - gainSpeed * nextCovariance;
    }

    private static double square(double x) {
        return x * x;
    }

    private static double haversine(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double h = square(Math.sin(dLat / 2))
            + square(Math.sin(dLng / 2)) * Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2));
        return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
    }
}
