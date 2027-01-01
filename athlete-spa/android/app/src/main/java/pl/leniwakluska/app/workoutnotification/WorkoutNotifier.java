package pl.leniwakluska.app.workoutnotification;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import pl.leniwakluska.app.R;
import pl.leniwakluska.app.locale.AppLocale;
import pl.leniwakluska.app.widget.SessionWidgetProvider;

import org.json.JSONException;
import org.json.JSONObject;

import java.text.DateFormat;
import java.util.Date;

import app.capgo.widgetkit.CapgoWidgetKit;

/**
 * The notification of a workout in progress: the next set with a button to
 * complete it, or the rest countdown with skip and +30 s. A watch paired
 * through its phone app (Galaxy Wearable for a Galaxy Watch, Wear OS) mirrors
 * it with the buttons, so sets can be completed from the wrist; when a rest
 * ends it is posted afresh, and the watch buzzes.
 *
 * It draws the same "active-session" the home-screen widget does (fed by
 * src/lib/live-widget.ts) and redraws on every change of that store, and its
 * buttons send the widget's commands. It is deliberately not ongoing: phone
 * apps of watches don't pass ongoing notifications on.
 *
 * Two channels, so the athlete can tune the alert on its own: a silent one
 * the notification lives in, and "rest over", which only the post at the end
 * of a rest uses. Everything runs on the main thread.
 */
public final class WorkoutNotifier {

    private static final String CHANNEL_LIVE = "workout_live";
    private static final String CHANNEL_REST_OVER = "workout_rest_over";
    private static final int NOTIFICATION_ID = 4713;
    private static final String PREFS = "workout_notification";
    private static final String KEY_ENABLED = "enabled";
    /**
     * A rest that ends within this much counts as over. The rest-over task
     * runs on the dot, and the app's countdown may not have reached zero yet.
     */
    private static final long REST_TOLERANCE_MS = 500;
    /** Mirrors VIBRATION_PATTERN in CuePlayer.java: the phone feels the same rest end either way. */
    private static final long[] REST_OVER_VIBRATION = {0, 500, 200, 500, 200, 900};

    // Above the widget's request codes (10–30), so no PendingIntent is shared with it.
    private static final int REQUEST_CONTENT = 40;
    private static final int REQUEST_ACTION = 41;
    private static final int REQUEST_COMPLETE_SET = 42;
    private static final int REQUEST_SKIP_REST = 43;
    private static final int REQUEST_EXTEND_REST = 44;

    /**
     * What the posted notification shows; null while none is up. The same
     * content isn't posted twice: a watch could take each post as a new one.
     */
    private static String postedSignature;
    /** setsDone when the last rest ended: the set it announced, shown as "rest over" until it is done. */
    private static int restOverSetsDone = -1;

    private WorkoutNotifier() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** On unless the athlete switched it off in the app's settings. */
    public static boolean isEnabled(Context context) {
        return prefs(context).getBoolean(KEY_ENABLED, true);
    }

    static void setEnabled(Context context, boolean enabled) {
        prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply();
        update(context);
    }

    /** Redraws from the session store; called whenever it changes. */
    public static void update(Context context) {
        render(context, false);
    }

    /** The rest just ended. With {@code alert} the notification is posted afresh, which is what makes a watch buzz. */
    static void restOver(Context context, boolean alert) {
        JSONObject state = workoutState(context);
        if (state != null) restOverSetsDone = state.optInt("setsDone");
        render(context, alert && state != null && state.optBoolean("interactive"));
    }

    private static void render(Context context, boolean alert) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        JSONObject state = isEnabled(context) ? workoutState(context) : null;
        if (state == null || !canPost(context)) {
            manager.cancel(NOTIFICATION_ID);
            postedSignature = null;
            restOverSetsDone = -1;
            return;
        }

        Context localized = AppLocale.localized(context);

        String workoutTitle = state.optString("title");
        if (workoutTitle.isEmpty()) workoutTitle = localized.getString(R.string.widget_workout);
        String exercise = state.optString("line1");
        String detail = state.optString("line2");
        String openPath = state.optString("openPath", "/athlete");
        boolean interactive = state.optBoolean("interactive");
        int setsTotal = Math.max(0, state.optInt("setsTotal"));
        int setsDone = Math.min(Math.max(0, state.optInt("setsDone")), setsTotal);
        long now = System.currentTimeMillis();
        long restEndsAt = state.optLong("restEndsAt");
        boolean resting = interactive && restEndsAt - now > REST_TOLERANCE_MS;
        // A new rest leaves the last one behind (also after a set was unticked and ticked again).
        if (resting) restOverSetsDone = -1;
        long startedAt = state.optLong("sampledAt", now) - state.optLong("elapsedMs");

        NotificationCompat.Builder builder =
            new NotificationCompat.Builder(context, alert ? CHANNEL_REST_OVER : CHANNEL_LIVE)
                .setSmallIcon(R.drawable.ic_stat_notification)
                .setColor(ContextCompat.getColor(context, R.color.widget_accent))
                .setCategory(NotificationCompat.CATEGORY_WORKOUT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(!alert)
                .setContentIntent(SessionWidgetProvider.openApp(context, openPath, REQUEST_CONTENT));
        StringBuilder signature = new StringBuilder();

        String title;
        String text;
        String subText = setsTotal > 0 ? workoutTitle + " · " + setsDone + "/" + setsTotal : workoutTitle;
        if (!interactive) {
            // The workout screen is closed; only it can complete a set.
            title = workoutTitle;
            text = join(exercise, detail);
            subText = null;
            addAction(builder, signature, localized.getString(R.string.widget_open),
                SessionWidgetProvider.openApp(context, openPath, REQUEST_ACTION));
        } else if (resting) {
            DateFormat time = DateFormat.getTimeInstance(DateFormat.MEDIUM, AppLocale.locale(context));
            // The end time is for watches, which don't run the countdown.
            title = localized.getString(R.string.notification_workout_rest, time.format(new Date(restEndsAt)));
            text = localized.getString(R.string.notification_workout_next, join(exercise, detail));
            addAction(builder, signature, localized.getString(R.string.widget_skip),
                command(context, SessionWidgetProvider.COMMAND_SKIP_REST, REQUEST_SKIP_REST));
            addAction(builder, signature, "+" + SessionWidgetProvider.REST_EXTENSION_MS / 1000 + " s",
                command(context, SessionWidgetProvider.COMMAND_EXTEND_REST, REQUEST_EXTEND_REST));
        } else if (setsTotal > 0 && setsDone >= setsTotal) {
            title = workoutTitle;
            text = detail;
            subText = setsDone + "/" + setsTotal;
            addAction(builder, signature, localized.getString(R.string.widget_finish),
                SessionWidgetProvider.openApp(context, state.optString("finishPath", openPath), REQUEST_ACTION));
        } else if (setsDone == restOverSetsDone) {
            title = localized.getString(R.string.notification_workout_rest_over);
            text = join(exercise, detail);
            addAction(builder, signature, localized.getString(R.string.notification_workout_complete_set),
                command(context, SessionWidgetProvider.COMMAND_COMPLETE_SET, REQUEST_COMPLETE_SET));
        } else {
            title = exercise.isEmpty() ? workoutTitle : exercise;
            text = detail;
            addAction(builder, signature, localized.getString(R.string.notification_workout_complete_set),
                command(context, SessionWidgetProvider.COMMAND_COMPLETE_SET, REQUEST_COMPLETE_SET));
        }

        builder.setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setSubText(subText)
            .setShowWhen(true)
            .setUsesChronometer(true);
        if (resting) {
            builder.setWhen(restEndsAt).setChronometerCountDown(true);
        } else {
            builder.setWhen(startedAt);
            if (interactive && setsTotal > 0) builder.setProgress(setsTotal, setsDone, false);
        }
        signature.append(title).append('\n').append(text).append('\n').append(subText).append('\n')
            .append(resting ? "rest:" + restEndsAt / 1000 : "clock:" + startedAt / 1000)
            .append('\n').append(interactive ? setsDone + "/" + setsTotal : "-");

        String content = signature.toString();
        if (alert) {
            // Gone first, so the watch gets a new notification rather than an update it may show quietly.
            manager.cancel(NOTIFICATION_ID);
        } else if (content.equals(postedSignature)) {
            return;
        }
        ensureChannels(localized, manager);
        manager.notify(NOTIFICATION_ID, builder.build());
        postedSignature = content;
    }

    private static void addAction(NotificationCompat.Builder builder, StringBuilder signature, String label, PendingIntent intent) {
        builder.addAction(0, label, intent);
        signature.append(label).append('\n');
    }

    /** An action that sends `name` to the workout screen as a widget command. Extras don't tell PendingIntents apart, hence a requestCode each. */
    private static PendingIntent command(Context context, String name, int requestCode) {
        Intent intent = new Intent(context, WorkoutNotificationReceiver.class)
            .setAction(WorkoutNotificationReceiver.ACTION_COMMAND)
            .putExtra(WorkoutNotificationReceiver.EXTRA_COMMAND, name);
        return PendingIntent.getBroadcast(
            context, requestCode, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static String join(String first, String second) {
        if (first.isEmpty()) return second;
        if (second.isEmpty()) return first;
        return first + " · " + second;
    }

    /** The state of the workout in progress, or null when there is none (nothing going on, or a run). */
    private static JSONObject workoutState(Context context) {
        try {
            JSONObject session = new CapgoWidgetKit(context).getWidgetSession(SessionWidgetProvider.SESSION_ID);
            if (session == null || !"active".equals(session.optString("status"))) return null;
            JSONObject state = session.optJSONObject("state");
            return state != null && "workout".equals(state.optString("activity")) ? state : null;
        } catch (JSONException e) {
            return null;
        }
    }

    private static boolean canPost(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        return manager != null && manager.areNotificationsEnabled();
    }

    /** Creating a channel again only renames it, so both follow the app's language. Sound and vibration are set once, at creation. */
    private static void ensureChannels(Context localized, NotificationManager manager) {
        String liveName = localized.getString(R.string.notification_channel_workout);
        NotificationChannel live = manager.getNotificationChannel(CHANNEL_LIVE);
        if (live == null || !liveName.contentEquals(live.getName())) {
            // Default importance, though silent: a watch app may skip what ranks lower.
            NotificationChannel channel = new NotificationChannel(CHANNEL_LIVE, liveName, NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription(localized.getString(R.string.notification_channel_workout_description));
            channel.setSound(null, null);
            channel.enableVibration(false);
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            manager.createNotificationChannel(channel);
        }

        String restOverName = localized.getString(R.string.notification_channel_rest_over);
        NotificationChannel restOver = manager.getNotificationChannel(CHANNEL_REST_OVER);
        if (restOver == null || !restOverName.contentEquals(restOver.getName())) {
            // No sound: the app plays the athlete's own rest-over cue.
            NotificationChannel channel = new NotificationChannel(CHANNEL_REST_OVER, restOverName, NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription(localized.getString(R.string.notification_channel_rest_over_description));
            channel.setSound(null, null);
            channel.enableVibration(true);
            channel.setVibrationPattern(REST_OVER_VIBRATION);
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            manager.createNotificationChannel(channel);
        }
    }
}
