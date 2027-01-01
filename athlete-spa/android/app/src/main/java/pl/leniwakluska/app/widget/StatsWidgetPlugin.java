package pl.leniwakluska.app.widget;

import android.content.Context;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** JS bridge feeding the motivational stats widget (StatsWidgetProvider) — see src/lib/stats-widget.ts. */
@CapacitorPlugin(name = "StatsWidget")
public class StatsWidgetPlugin extends Plugin {

    @PluginMethod
    public void publish(PluginCall call) {
        Context context = getContext();
        JSObject state = call.getObject("state");
        StatsWidgetProvider.saveState(context, state == null ? null : state.toString());
        StatsWidgetProvider.refresh(context);
        call.resolve();
    }
}
