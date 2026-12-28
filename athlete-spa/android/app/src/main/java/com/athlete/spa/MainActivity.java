package com.athlete.spa;

import android.os.Bundle;

import androidx.core.splashscreen.SplashScreen;

import com.athlete.spa.cueaudio.CueAudioPlugin;
import com.athlete.spa.healthconnect.HealthConnectPlugin;
import com.athlete.spa.instagram.InstagramSharePlugin;
import com.athlete.spa.keepawake.KeepAwakePlugin;
import com.athlete.spa.locale.AppLocalePlugin;
import com.athlete.spa.proximity.ProximityPlugin;
import com.athlete.spa.runtracking.RunTrackingPlugin;
import com.athlete.spa.widget.PetWidgetPlugin;
import com.athlete.spa.widget.StatsWidgetPlugin;
import com.athlete.spa.workoutnotification.WorkoutNotificationPlugin;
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
