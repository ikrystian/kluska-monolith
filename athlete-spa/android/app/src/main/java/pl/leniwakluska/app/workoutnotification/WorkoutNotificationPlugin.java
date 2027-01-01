package pl.leniwakluska.app.workoutnotification;

import android.content.Context;

import pl.leniwakluska.app.cueaudio.CuePlayer;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * JS bridge for the workout notification (WorkoutNotifier); see
 * src/lib/workout-notification.ts. The notification draws itself from the
 * widget's session store; the app only switches it on or off and schedules
 * its rest-over alert. Its buttons come back as widget commands, announced
 * through the "commandQueued" event.
 */
@CapacitorPlugin(name = "WorkoutNotification")
public class WorkoutNotificationPlugin extends Plugin {

    /** The plugin of the running WebView; null when there is none to carry out a command. */
    private static volatile WorkoutNotificationPlugin current;

    @Override
    public void load() {
        current = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (current == this) current = null;
    }

    /** Whether a WebView is up to act on widget commands. A tap that restarted the process finds none. */
    public static boolean isAppRunning() {
        return current != null;
    }

    /** Tells the workout screen a command is waiting, so it doesn't wait for its next poll. */
    public static void notifyCommandQueued() {
        WorkoutNotificationPlugin plugin = current;
        if (plugin != null) plugin.notifyListeners("commandQueued", new JSObject());
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        Boolean enabled = call.getBoolean("enabled");
        if (enabled == null) {
            call.reject("enabled is required");
            return;
        }
        getBridge().executeOnMainThread(() -> {
            WorkoutNotifier.setEnabled(getContext(), enabled);
            call.resolve();
        });
    }

    /**
     * At {@code at} (epoch ms) the notification turns to "rest over" and, with
     * {@code alert}, posts afresh so a watch buzzes. Kept alive like a rest cue.
     */
    @PluginMethod
    public void scheduleRestOver(PluginCall call) {
        String id = call.getString("id");
        // Epoch ms arrives as a Long, which getDouble() rejects; optDouble takes any Number.
        double at = call.getData().optDouble("at", Double.NaN);
        boolean alert = call.getBoolean("alert", true);
        if (id == null || Double.isNaN(at)) {
            call.reject("id and at are required");
            return;
        }
        // The task may outlive the activity.
        Context context = getContext().getApplicationContext();
        getBridge().executeOnMainThread(() -> {
            CuePlayer.get(context).scheduleTask(id, (long) at, true, () -> WorkoutNotifier.restOver(context, alert));
            call.resolve();
        });
    }

    @PluginMethod
    public void cancelRestOver(PluginCall call) {
        String id = call.getString("id");
        if (id == null) {
            call.reject("id is required");
            return;
        }
        getBridge().executeOnMainThread(() -> {
            CuePlayer.get(getContext()).cancel(id);
            call.resolve();
        });
    }
}
