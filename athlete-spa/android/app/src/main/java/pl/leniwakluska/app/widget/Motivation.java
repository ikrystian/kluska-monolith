package pl.leniwakluska.app.widget;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;

/**
 * What the stats widget cheers the athlete on with today. Worked out from the
 * numbers the app last handed over and today's date, so the message moves on
 * (streak to save, streak over, new week) while the app stays closed.
 */
final class Motivation {

    enum Line {
        /** Nothing logged yet. */
        FIRST,
        /** Active today. */
        TODAY_RECORD, TODAY_ALL_QUESTS, TODAY_WORKOUTS_LEFT, TODAY_DONE,
        /** Active yesterday, not yet today: the streak can still grow. */
        BEAT_RECORD, KEEP_STREAK, SECOND_DAY,
        /** No streak running. */
        NEW_WEEK, WORKOUTS_LEFT, NEW_STREAK, COMEBACK,
    }

    /** Below this, "your longest streak ever" is no news to a beginner. */
    private static final int RECORD_MIN_DAYS = 3;
    /** From this many idle days on, the message welcomes back rather than pushes. */
    private static final int COMEBACK_DAYS = 7;

    final Line line;
    /** Days in a row now; 0 once a whole day was missed (effectiveStreak in the backend's streaks.ts). */
    final int streakDays;
    final boolean activeToday;
    /** The weekly challenges belong to an earlier week; the new ones come with the app's next start. */
    final boolean questsOutdated;

    private Motivation(Line line, int streakDays, boolean activeToday, boolean questsOutdated) {
        this.line = line;
        this.streakDays = streakDays;
        this.activeToday = activeToday;
        this.questsOutdated = questsOutdated;
    }

    /**
     * @param today           in the backend's time zone
     * @param lastActiveDay   `YYYY-MM-DD`, or null when nothing was logged yet
     * @param sampledStreak   the streak ending on lastActiveDay
     * @param questWeek       the Monday the challenges are for, `YYYY-MM-DD`
     * @param workoutsLeft    workouts missing to this week's challenge
     * @param allQuestsDone   false also when there are no challenges
     */
    static Motivation of(
        LocalDate today, String lastActiveDay, int sampledStreak, int longestStreak,
        String questWeek, int workoutsLeft, boolean allQuestsDone
    ) {
        LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate week = parse(questWeek);
        boolean outdated = week != null && week.isBefore(monday);

        LocalDate last = parse(lastActiveDay);
        if (last == null) return new Motivation(Line.FIRST, 0, false, outdated);

        // A phone's clock may run behind the server's: a "future" day counts as today.
        long idleDays = Math.max(0, ChronoUnit.DAYS.between(last, today));
        int streak = idleDays <= 1 ? sampledStreak : 0;
        boolean record = streak >= RECORD_MIN_DAYS && streak >= longestStreak;

        Line line;
        if (idleDays == 0) {
            if (record) line = Line.TODAY_RECORD;
            else if (!outdated && allQuestsDone) line = Line.TODAY_ALL_QUESTS;
            else if (!outdated && workoutsLeft > 0) line = Line.TODAY_WORKOUTS_LEFT;
            else line = Line.TODAY_DONE;
        } else if (idleDays == 1) {
            if (record) line = Line.BEAT_RECORD;
            else line = streak >= 2 ? Line.KEEP_STREAK : Line.SECOND_DAY;
        } else if (idleDays >= COMEBACK_DAYS) line = Line.COMEBACK;
        else if (outdated) line = Line.NEW_WEEK;
        else line = workoutsLeft > 0 ? Line.WORKOUTS_LEFT : Line.NEW_STREAK;

        return new Motivation(line, streak, idleDays == 0, outdated);
    }

    private static LocalDate parse(String day) {
        if (day == null) return null;
        try {
            return LocalDate.parse(day);
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
