package pl.leniwakluska.app.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Resources;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import pl.leniwakluska.app.R;
import pl.leniwakluska.app.locale.AppLocale;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Home-screen widget that cheers the athlete on: the streak, a message that
 * goes with the day (Motivation), this week's challenges and the way to the
 * next level.
 *
 * The app hands the numbers over through StatsWidgetPlugin
 * (src/lib/stats-widget.ts). The streak and the message follow the calendar
 * on their own, so an app left closed never leaves a stale streak behind.
 */
public class StatsWidgetProvider extends AppWidgetProvider {

    private static final String PREFS = "stats_widget";
    private static final String KEY_STATE = "state";

    private static final String GOALS_PATH = "/athlete/goals";
    private static final String WORKOUTS_PATH = "/athlete/workouts";

    /** The backend's day boundary (APP_TZ). */
    private static final ZoneId APP_TZ = ZoneId.of("Europe/Warsaw");

    /** From this width the widget lays out sideways, with the message next to the streak. */
    private static final int WIDE_MIN_DP = 240;
    private static final int DEFAULT_WIDTH_DP = 250;
    private static final int DEFAULT_HEIGHT_DP = 110;

    // Approximate row heights, used to drop rows on a short widget.
    private static final int PADDING_DP = 28;
    private static final int LINE_DP = 20;
    private static final int LINE_EXTRA_DP = 18;
    private static final int QUESTS_DP = 41;
    private static final int LEVEL_DP = 19;
    private static final int ACTION_DP = 56;
    private static final int SMALL_PADDING_DP = 24;
    private static final int SMALL_STREAK_DP = 40;
    private static final int SMALL_CAPTION_DP = 17;
    private static final int SMALL_QUESTS_DP = 11;
    private static final int SMALL_LINE_DP = 16;
    private static final int SMALL_LINES_MAX = 3;

    // ---------- Store, shared with StatsWidgetPlugin ----------

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Replaces the numbers shown; null means nobody is signed in. */
    static void saveState(Context context, String stateJson) {
        SharedPreferences.Editor editor = prefs(context).edit();
        if (stateJson == null) editor.remove(KEY_STATE);
        else editor.putString(KEY_STATE, stateJson);
        editor.apply();
    }

    /** Re-renders every placed stats widget. */
    public static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, StatsWidgetProvider.class));
        for (int id : ids) manager.updateAppWidget(id, render(context, manager, id));
    }

    // ---------- Widget ----------

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) manager.updateAppWidget(id, render(context, manager, id));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int appWidgetId, Bundle newOptions) {
        // The layout and its rows depend on the size.
        manager.updateAppWidget(appWidgetId, render(context, manager, appWidgetId));
    }

    private static RemoteViews render(Context context, AppWidgetManager manager, int appWidgetId) {
        Bundle options = manager.getAppWidgetOptions(appWidgetId);
        // Portrait reports min width and max height.
        int widthDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, DEFAULT_WIDTH_DP);
        int heightDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, DEFAULT_HEIGHT_DP);
        if (widthDp <= 0) widthDp = DEFAULT_WIDTH_DP;
        if (heightDp <= 0) heightDp = DEFAULT_HEIGHT_DP;
        boolean wide = widthDp >= WIDE_MIN_DP;

        // Read in the app's language; the launcher would inflate the layout's own texts in the phone's.
        Context localized = AppLocale.localized(context);
        RemoteViews views = new RemoteViews(context.getPackageName(), wide ? R.layout.widget_stats : R.layout.widget_stats_small);
        views.setOnClickPendingIntent(R.id.stats_widget_root, SessionWidgetProvider.openApp(context, GOALS_PATH, 50));

        JSONObject state = parse(prefs(context).getString(KEY_STATE, null));
        if (state == null) {
            renderNoData(localized, views, wide);
            return views;
        }

        JSONArray quests = state.optJSONArray("quests");
        JSONObject workouts = quest(quests, "workouts");
        int workoutsLeft = workouts == null ? 0 : Math.max(0, workouts.optInt("target") - workouts.optInt("progress"));
        Motivation motivation = Motivation.of(
            LocalDate.now(APP_TZ),
            state.isNull("lastActiveDay") ? null : state.optString("lastActiveDay"),
            state.optInt("streakDays"), state.optInt("longestStreakDays"),
            state.optString("questWeek"), workoutsLeft, allDone(quests));

        renderScore(localized, views, motivation, state.optInt("trainings"));
        views.setTextViewText(R.id.stats_widget_line, line(localized, motivation, workoutsLeft));
        boolean hasQuests = quests != null && quests.length() > 0;
        views.setViewVisibility(R.id.stats_widget_quests, hasQuests ? View.VISIBLE : View.GONE);
        renderQuest(views, R.id.stats_widget_workouts, workouts, motivation.questsOutdated);
        renderQuest(views, R.id.stats_widget_volume, quest(quests, "volume"), motivation.questsOutdated);
        renderQuest(views, R.id.stats_widget_days, quest(quests, "active_days"), motivation.questsOutdated);

        if (!wide) {
            int left = heightDp - SMALL_PADDING_DP - SMALL_STREAK_DP - (hasQuests ? SMALL_QUESTS_DP : 0);
            // Most messages take two lines; the caption makes room for them.
            boolean caption = left - SMALL_CAPTION_DP >= 2 * SMALL_LINE_DP;
            if (!caption) views.setViewVisibility(R.id.stats_widget_caption, View.GONE);
            else left -= SMALL_CAPTION_DP;
            int lines = Math.min(SMALL_LINES_MAX, left / SMALL_LINE_DP);
            views.setViewVisibility(R.id.stats_widget_line, lines > 0 ? View.VISIBLE : View.GONE);
            views.setInt(R.id.stats_widget_line, "setMaxLines", Math.max(1, lines));
            return views;
        }

        renderQuestLabels(context, localized, views, quests, motivation.questsOutdated);

        int level = state.optInt("level", 1);
        int xpLeft = Math.max(0, state.optInt("xpForNextLevel") - state.optInt("currentXP"));
        views.setTextViewText(R.id.stats_widget_level, localized.getString(R.string.stats_level, level, xpLeft));

        // After today's workout the next one can wait; what is left of the week is the thing to look at.
        views.setTextViewText(
            R.id.stats_widget_action,
            localized.getString(motivation.activeToday ? R.string.stats_action_goals : R.string.stats_action_workout));
        views.setOnClickPendingIntent(
            R.id.stats_widget_action,
            SessionWidgetProvider.openApp(context, motivation.activeToday ? GOALS_PATH : WORKOUTS_PATH, 51));

        // The message and the challenges always show; the rest by what the height leaves.
        int budgetDp = heightDp - PADDING_DP - LINE_DP - (hasQuests ? QUESTS_DP : 0);
        boolean twoLines = budgetDp >= LINE_EXTRA_DP;
        views.setInt(R.id.stats_widget_line, "setMaxLines", twoLines ? 2 : 1);
        if (twoLines) budgetDp -= LINE_EXTRA_DP;
        budgetDp = fitRow(views, R.id.stats_widget_level, budgetDp, LEVEL_DP);
        fitRow(views, R.id.stats_widget_action, budgetDp, ACTION_DP);
        return views;
    }

    /** Nothing handed over yet, or signed out: ask to open the app. */
    private static void renderNoData(Context localized, RemoteViews views, boolean wide) {
        views.setImageViewResource(R.id.stats_widget_icon, R.drawable.ic_widget_streak);
        views.setViewVisibility(R.id.stats_widget_number, View.GONE);
        views.setViewVisibility(R.id.stats_widget_caption, View.GONE);
        views.setViewVisibility(R.id.stats_widget_quests, View.GONE);
        views.setTextViewText(R.id.stats_widget_line, localized.getString(R.string.widget_stats_empty));
        views.setInt(R.id.stats_widget_line, "setMaxLines", 3);
        if (!wide) return;
        views.setViewVisibility(R.id.stats_widget_level, View.GONE);
        views.setViewVisibility(R.id.stats_widget_action, View.GONE);
    }

    /** The big number: the streak, or — a zero cheers nobody on — everything trained so far. */
    private static void renderScore(Context localized, RemoteViews views, Motivation motivation, int trainings) {
        Resources resources = localized.getResources();
        boolean streak = motivation.streakDays > 0;
        int number = streak ? motivation.streakDays : trainings;
        views.setImageViewResource(R.id.stats_widget_icon, streak ? R.drawable.ic_widget_streak : R.drawable.ic_widget_training);
        int visibility = number > 0 ? View.VISIBLE : View.GONE;
        views.setViewVisibility(R.id.stats_widget_number, visibility);
        views.setViewVisibility(R.id.stats_widget_caption, visibility);
        views.setTextViewText(R.id.stats_widget_number, String.valueOf(number));
        views.setTextViewText(
            R.id.stats_widget_caption,
            resources.getQuantityString(streak ? R.plurals.stats_streak_caption : R.plurals.stats_trainings_caption, number));
    }

    private static String line(Context localized, Motivation motivation, int workoutsLeft) {
        switch (motivation.line) {
            case FIRST: return localized.getString(R.string.stats_line_first);
            case TODAY_RECORD: return localized.getString(R.string.stats_line_today_record);
            case TODAY_ALL_QUESTS: return localized.getString(R.string.stats_line_today_all_quests);
            case TODAY_WORKOUTS_LEFT:
                return localized.getResources().getQuantityString(R.plurals.stats_line_today_workouts_left, workoutsLeft, workoutsLeft);
            case BEAT_RECORD: return localized.getString(R.string.stats_line_beat_record);
            case KEEP_STREAK: return localized.getString(R.string.stats_line_keep_streak, motivation.streakDays + 1);
            case SECOND_DAY: return localized.getString(R.string.stats_line_second_day);
            case NEW_WEEK: return localized.getString(R.string.stats_line_new_week);
            case WORKOUTS_LEFT:
                return localized.getResources().getQuantityString(R.plurals.stats_line_workouts_left, workoutsLeft, workoutsLeft);
            case NEW_STREAK: return localized.getString(R.string.stats_line_new_streak);
            case COMEBACK: return localized.getString(R.string.stats_line_comeback);
            default: return localized.getString(R.string.stats_line_today_done);
        }
    }

    // ---------- This week's challenges ----------

    /** A bar for the challenge; a new week starts it over. */
    private static void renderQuest(RemoteViews views, int barId, JSONObject quest, boolean outdated) {
        int target = quest == null ? 0 : quest.optInt("target");
        int progress = quest == null || outdated ? 0 : quest.optInt("progress");
        views.setProgressBar(barId, Math.max(1, target), Math.min(progress, target), false);
    }

    private static void renderQuestLabels(Context context, Context localized, RemoteViews views, JSONArray quests, boolean outdated) {
        views.setTextViewText(R.id.stats_widget_workouts_label, localized.getString(R.string.stats_quest_workouts));
        views.setTextViewText(R.id.stats_widget_volume_label, localized.getString(R.string.stats_quest_volume));
        views.setTextViewText(R.id.stats_widget_days_label, localized.getString(R.string.stats_quest_days));

        // Rounded down, so a challenge never reads as done before it is.
        DecimalFormat tonnes = new DecimalFormat("0.#", DecimalFormatSymbols.getInstance(AppLocale.locale(context)));
        tonnes.setRoundingMode(RoundingMode.DOWN);
        DecimalFormat whole = new DecimalFormat("0");
        views.setTextViewText(R.id.stats_widget_workouts_value, score(quest(quests, "workouts"), outdated, 1, whole));
        views.setTextViewText(R.id.stats_widget_volume_value, score(quest(quests, "volume"), outdated, 1000, tonnes));
        views.setTextViewText(R.id.stats_widget_days_value, score(quest(quests, "active_days"), outdated, 1, whole));
    }

    /** "2/3"; a dash while the new week's target isn't known yet. */
    private static String score(JSONObject quest, boolean outdated, int unit, DecimalFormat format) {
        if (quest == null || outdated) return "–";
        double target = quest.optDouble("target", 0);
        double progress = Math.min(quest.optDouble("progress", 0), target);
        return format.format(progress / unit) + "/" + format.format(target / unit);
    }

    private static JSONObject quest(JSONArray quests, String id) {
        for (int i = 0; quests != null && i < quests.length(); i++) {
            JSONObject quest = quests.optJSONObject(i);
            if (quest != null && id.equals(quest.optString("id"))) return quest;
        }
        return null;
    }

    private static boolean allDone(JSONArray quests) {
        if (quests == null || quests.length() == 0) return false;
        for (int i = 0; i < quests.length(); i++) {
            JSONObject quest = quests.optJSONObject(i);
            if (quest == null || quest.optInt("progress") < quest.optInt("target")) return false;
        }
        return true;
    }

    /** Shows the row if it fits in what is left of the height; once one doesn't, neither do the rows after it. */
    private static int fitRow(RemoteViews views, int viewId, int budgetDp, int rowDp) {
        boolean fits = budgetDp >= rowDp;
        views.setViewVisibility(viewId, fits ? View.VISIBLE : View.GONE);
        return fits ? budgetDp - rowDp : 0;
    }

    private static JSONObject parse(String json) {
        if (json == null) return null;
        try {
            return new JSONObject(json);
        } catch (JSONException e) {
            return null;
        }
    }
}
