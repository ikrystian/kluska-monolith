package pl.leniwakluska.app.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import pl.leniwakluska.app.widget.Motivation.Line;

import org.junit.Test;

import java.time.LocalDate;

public class MotivationTest {

    private static final String MONDAY = "2026-12-28";
    private static final LocalDate THURSDAY = LocalDate.parse("2026-12-31");

    private static Motivation on(LocalDate today, String lastActiveDay, int streak, int longest, int workoutsLeft, boolean allDone) {
        return Motivation.of(today, lastActiveDay, streak, longest, MONDAY, workoutsLeft, allDone);
    }

    @Test
    public void nothingLoggedYet() {
        Motivation motivation = on(THURSDAY, null, 0, 0, 2, false);
        assertEquals(Line.FIRST, motivation.line);
        assertEquals(0, motivation.streakDays);
    }

    @Test
    public void activeToday() {
        assertEquals(Line.TODAY_RECORD, on(THURSDAY, "2026-12-31", 5, 5, 1, false).line);
        assertEquals(Line.TODAY_WORKOUTS_LEFT, on(THURSDAY, "2026-12-31", 4, 9, 1, false).line);
        assertEquals(Line.TODAY_ALL_QUESTS, on(THURSDAY, "2026-12-31", 4, 9, 0, true).line);
        assertEquals(Line.TODAY_DONE, on(THURSDAY, "2026-12-31", 4, 9, 0, false).line);
        // Two days in a row are a beginner's "record"; no fuss about it yet.
        assertEquals(Line.TODAY_DONE, on(THURSDAY, "2026-12-31", 2, 2, 0, false).line);
        assertTrue(on(THURSDAY, "2026-12-31", 4, 9, 0, false).activeToday);
    }

    @Test
    public void activeYesterdayKeepsTheStreak() {
        Motivation motivation = on(THURSDAY, "2026-12-30", 4, 9, 1, false);
        assertEquals(Line.KEEP_STREAK, motivation.line);
        assertEquals(4, motivation.streakDays);
        assertFalse(motivation.activeToday);
        assertEquals(Line.BEAT_RECORD, on(THURSDAY, "2026-12-30", 9, 9, 1, false).line);
        assertEquals(Line.SECOND_DAY, on(THURSDAY, "2026-12-30", 1, 9, 1, false).line);
    }

    @Test
    public void aMissedDayEndsTheStreak() {
        Motivation motivation = on(THURSDAY, "2026-12-29", 9, 9, 2, false);
        assertEquals(0, motivation.streakDays);
        assertEquals(Line.WORKOUTS_LEFT, motivation.line);
        assertEquals(Line.NEW_STREAK, on(THURSDAY, "2026-12-29", 9, 9, 0, false).line);
        assertEquals(Line.COMEBACK, on(THURSDAY, "2026-12-24", 9, 9, 2, false).line);
    }

    @Test
    public void lastWeeksChallengesNoLongerCount() {
        LocalDate nextMonday = LocalDate.parse("2027-01-04");
        assertFalse(on(LocalDate.parse("2027-01-03"), "2027-01-03", 4, 9, 1, false).questsOutdated);
        Motivation motivation = on(nextMonday, "2027-01-02", 4, 9, 1, false);
        assertTrue(motivation.questsOutdated);
        assertEquals(Line.NEW_WEEK, motivation.line);
        assertEquals(Line.TODAY_DONE, on(nextMonday, "2027-01-04", 4, 9, 0, true).line);
    }

    @Test
    public void aPhoneClockBehindTheServerCountsAsToday() {
        assertEquals(Line.TODAY_DONE, on(THURSDAY, "2027-01-01", 4, 9, 0, false).line);
    }
}
