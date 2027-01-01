package pl.leniwakluska.app.proximity;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * JS bridge for the phone's proximity sensor — see src/lib/pushups/proximity.ts.
 *
 * The push-ups trainer counts a rep each time the athlete's chest (or chin)
 * comes down close to the phone lying on the floor, the same sensor that
 * blanks the screen during a call. Readings go out as "change" events with
 * `near`; many sensors only report two values (0 and their maximum range), so
 * "near" means closer than the range, capped at 5 cm.
 *
 * The listener is unregistered while the app is in the background and
 * re-registered on resume, so the sensor never drains the battery behind the
 * athlete's back.
 */
@CapacitorPlugin(name = "Proximity")
public class ProximityPlugin extends Plugin implements SensorEventListener {

    private static final float NEAR_CAP_CM = 5f;

    private SensorManager sensorManager;
    private Sensor sensor;
    private boolean listening = false;
    private Boolean lastNear = null;

    @Override
    public void load() {
        sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            sensor = sensorManager.getDefaultSensor(Sensor.TYPE_PROXIMITY);
        }
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", sensor != null);
        call.resolve(result);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (sensor == null) {
            call.reject("No proximity sensor");
            return;
        }
        listening = true;
        lastNear = null;
        register();
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        listening = false;
        unregister();
        call.resolve();
    }

    private void register() {
        if (sensorManager != null && sensor != null) {
            sensorManager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_GAME);
        }
    }

    private void unregister() {
        if (sensorManager != null) {
            sensorManager.unregisterListener(this);
        }
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        if (listening) unregister();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (listening) register();
    }

    @Override
    protected void handleOnDestroy() {
        unregister();
        super.handleOnDestroy();
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event.values == null || event.values.length == 0) return;
        float distance = event.values[0];
        float threshold = Math.min(sensor.getMaximumRange(), NEAR_CAP_CM);
        boolean near = distance < threshold;
        // Only edges matter to the counter; repeated readings of the same state are noise.
        if (lastNear != null && lastNear == near) return;
        lastNear = near;

        JSObject data = new JSObject();
        data.put("near", near);
        data.put("distance", distance);
        notifyListeners("change", data);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // Not needed: only near/far edges are reported.
    }
}
