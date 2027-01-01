package pl.leniwakluska.app.workoutnotification;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import pl.leniwakluska.app.widget.SessionWidgetProvider;

import app.capgo.widgetkit.CapgoWidgetKitConstants;

/**
 * Redraws the workout notification when the widget's session store changes,
 * and hands its buttons (tapped on the phone or on a watch) to the workout
 * screen as widget commands.
 */
public class WorkoutNotificationReceiver extends BroadcastReceiver {

    static final String ACTION_COMMAND = "pl.leniwakluska.app.workoutnotification.COMMAND";
    static final String EXTRA_COMMAND = "command";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (CapgoWidgetKitConstants.ACTION_NATIVE_WIDGET_BRIDGE_CHANGED.equals(action)) {
            WorkoutNotifier.update(context);
        } else if (ACTION_COMMAND.equals(action)) {
            String command = intent.getStringExtra(EXTRA_COMMAND);
            // The store change it causes redraws the notification.
            if (command != null) SessionWidgetProvider.sendCommand(context, command);
        }
    }
}
