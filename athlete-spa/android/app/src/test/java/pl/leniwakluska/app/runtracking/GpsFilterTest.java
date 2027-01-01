package pl.leniwakluska.app.runtracking;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** The rules themselves are covered by tests/gps-filter.test.ts; this checks that Java follows them. */
public class GpsFilterTest {

    private static final double LAT = 52;
    private static final double M_LAT = 1 / 111_195.0;
    private static final double M_LNG = M_LAT / Math.cos(Math.toRadians(LAT));
    private static final long START = 1_700_000_000_000L;

    private final GpsFilter filter = new GpsFilter();
    private int points;
    private double distance;

    /** A fix `second` seconds into the run, so many metres east and north of the start. */
    private GpsFilter.Step add(int second, double east, double north, double accuracy) {
        GpsFilter.Step step = filter.add(LAT + north * M_LAT, 21 + east * M_LNG, accuracy, START + second * 1000L);
        if (step != null) {
            points++;
            distance += step.metres;
        }
        return step;
    }

    /** The same trail as in gps-filter.test.ts: wobble, a glitch, a weak signal, a stop and a turn. */
    @Test
    public void matchesTheWebRecorderOnTheSharedTrail() {
        for (int i = 0; i < 600; i++) {
            double moved = 3 * (i < 400 ? i : Math.max(400, i - 60));
            double east = Math.min(moved, 900) + 4 * Math.sin(i * 0.7) + (i == 200 ? 500 : 0);
            double north = Math.max(0, moved - 900) + 3 * Math.sin(i * 0.45);
            add(i, east, north, i >= 300 && i <= 310 ? 60 : 8 + 4 * Math.sin(i / 9.0));
        }
        assertEquals(181, points);
        assertEquals(1697.208, distance, 0.01);
    }

    @Test
    public void addsNothingWhileStandingStill() {
        for (int i = 0; i < 300; i++) add(i, 4 * Math.sin(i / 7.0), 4 * Math.cos(i / 11.0), 10);
        assertEquals(1, points);
        assertEquals(0, distance, 0);
    }

    @Test
    public void takesSlightlyWorseFixesOnlyOnceNothingBetterComes() {
        add(0, 0, 0, 5);
        for (int i = 1; i < 10; i++) assertNull(add(i, i * 3, 0, 24));
        for (int i = 10; i < 30; i++) add(i, i * 3, 0, 24);
        assertTrue(points > 1);
    }

    @Test
    public void startsANewSegmentAfterAPause() {
        for (int i = 0; i < 30; i++) add(i, i * 3, 0, 5);
        filter.startSegment();
        GpsFilter.Step step = add(300, 500, 0, 5);
        assertNotNull(step);
        assertEquals(0, step.metres, 0);
    }
}
