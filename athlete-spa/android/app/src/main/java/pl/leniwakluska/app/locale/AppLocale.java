package pl.leniwakluska.app.locale;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.os.LocaleList;

import java.util.Locale;

/**
 * The language the athlete picked in the app (src/i18n/index.ts hands it over
 * through AppLocalePlugin). Home-screen widgets and notifications are drawn by
 * native code, outside the WebView, so they follow this rather than the
 * phone's language: read their texts with
 * {@code localized(context).getString(R.string.x)}.
 *
 * Polish is the source language (res/values), English and German have their
 * own res/values-xx folders.
 */
public final class AppLocale {

    public static final String PL = "pl";
    public static final String EN = "en";
    public static final String DE = "de";

    private static final String PREFS = "app_locale";
    private static final String KEY_LANGUAGE = "language";

    private AppLocale() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean isSupported(String language) {
        return PL.equals(language) || EN.equals(language) || DE.equals(language);
    }

    /** "pl", "en" or "de": the stored choice, or — until the app has told us one — what {@link #fromDevice} makes of the phone's languages. */
    public static String language(Context context) {
        String stored = prefs(context).getString(KEY_LANGUAGE, null);
        return isSupported(stored) ? stored : fromDevice();
    }

    /** The first of the phone's languages the app speaks, else English — the same rule as the app's own. */
    private static String fromDevice() {
        LocaleList locales = Resources.getSystem().getConfiguration().getLocales();
        for (int i = 0; i < locales.size(); i++) {
            String language = locales.get(i).getLanguage();
            if (isSupported(language)) return language;
        }
        return EN;
    }

    /** Remembers the choice; true when the language in effect is now another one. */
    static boolean setLanguage(Context context, String language) {
        String before = language(context);
        SharedPreferences prefs = prefs(context);
        if (!language.equals(prefs.getString(KEY_LANGUAGE, null))) prefs.edit().putString(KEY_LANGUAGE, language).apply();
        return !language.equals(before);
    }

    /** For formatting numbers and dates the way the app's language writes them. */
    public static Locale locale(Context context) {
        return Locale.forLanguageTag(language(context));
    }

    /**
     * A context whose resources are in the app's language on every API level,
     * whatever the phone is set to: its getString and getQuantityString read
     * res/values-xx for it.
     */
    public static Context localized(Context context) {
        Configuration configuration = new Configuration(context.getResources().getConfiguration());
        configuration.setLocale(locale(context));
        return context.createConfigurationContext(configuration);
    }
}
