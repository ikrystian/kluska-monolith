package pl.leniwakluska.app.cueaudio;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

import pl.leniwakluska.app.R;
import pl.leniwakluska.app.locale.AppLocale;

/**
 * Keeps the process running while a cue is scheduled (a rest countdown with
 * the app minimised). Without a foreground service Android freezes a cached
 * app within seconds, and the scheduled Handler in CuePlayer would only run
 * once the athlete reopened the app. CuePlayer starts and stops it.
 */
public class CueAudioService extends Service {

    private static final String CHANNEL_ID = "cue_audio";
    private static final int NOTIFICATION_ID = 4711;

    @Override
    public void onCreate() {
        super.onCreate();
        // In onCreate rather than onStartCommand: startForeground has to land
        // even if a quick stop arrives before the start command is delivered.
        goForeground();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        goForeground();
        return START_NOT_STICKY;
    }

    private void goForeground() {
        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private Notification buildNotification() {
        Context localized = AppLocale.localized(this);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            String channelName = localized.getString(R.string.notification_channel_cues);
            NotificationChannel existing = manager.getNotificationChannel(CHANNEL_ID);
            // Creating a channel again only renames it, so it follows the app's language.
            if (existing == null || !channelName.contentEquals(existing.getName())) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, channelName, NotificationManager.IMPORTANCE_LOW);
                channel.setShowBadge(false);
                manager.createNotificationChannel(channel);
            }
        }

        PendingIntent contentIntent = null;
        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (launch != null) {
            launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            contentIntent = PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_IMMUTABLE);
        }

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            // A system glyph: adaptive launcher icons can't be used as small icons on Android 8.0.
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(localized.getString(R.string.notification_cues_title))
            .setContentText(localized.getString(R.string.notification_cues_text))
            .setOngoing(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setContentIntent(contentIntent)
            .build();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
