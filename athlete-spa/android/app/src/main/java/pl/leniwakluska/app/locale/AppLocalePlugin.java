package pl.leniwakluska.app.locale;

import android.content.Context;

import pl.leniwakluska.app.widget.PetWidgetProvider;
import pl.leniwakluska.app.widget.SessionWidgetProvider;
import pl.leniwakluska.app.widget.StatsWidgetProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * JS bridge telling native code which language the app is in — see
 * src/i18n/index.ts, which calls it on every start. The widgets and the
 * notifications read it through AppLocale.
 */
@CapacitorPlugin(name = "AppLocale")
public class AppLocalePlugin extends Plugin {

    @PluginMethod
    public void setLanguage(PluginCall call) {
        String language = call.getString("language");
        if (!AppLocale.isSupported(language)) {
            call.reject("Unsupported language: " + language);
            return;
        }

        Context context = getContext();
        if (AppLocale.setLanguage(context, language)) {
            // The placed widgets hold texts in the old language until they are drawn again.
            getBridge().executeOnMainThread(() -> {
                SessionWidgetProvider.refresh(context);
                PetWidgetProvider.refresh(context);
                StatsWidgetProvider.refresh(context);
            });
        }
        call.resolve();
    }
}
