package pl.leniwakluska.app;

import android.os.Bundle;

import androidx.core.splashscreen.SplashScreen;

import pl.leniwakluska.app.cueaudio.CueAudioPlugin;
import pl.leniwakluska.app.healthconnect.HealthConnectPlugin;
import pl.leniwakluska.app.instagram.InstagramSharePlugin;
import pl.leniwakluska.app.keepawake.KeepAwakePlugin;
import pl.leniwakluska.app.locale.AppLocalePlugin;
import pl.leniwakluska.app.proximity.ProximityPlugin;
import pl.leniwakluska.app.runtracking.RunTrackingPlugin;
import pl.leniwakluska.app.widget.PetWidgetPlugin;
import pl.leniwakluska.app.widget.StatsWidgetPlugin;
import pl.leniwakluska.app.workoutnotification.WorkoutNotificationPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(CueAudioPlugin.class);
        registerPlugin(RunTrackingPlugin.class);
        registerPlugin(InstagramSharePlugin.class);
        registerPlugin(PetWidgetPlugin.class);
        registerPlugin(StatsWidgetPlugin.class);
        registerPlugin(AppLocalePlugin.class);
        registerPlugin(HealthConnectPlugin.class);
        registerPlugin(KeepAwakePlugin.class);
        registerPlugin(WorkoutNotificationPlugin.class);
        registerPlugin(ProximityPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
