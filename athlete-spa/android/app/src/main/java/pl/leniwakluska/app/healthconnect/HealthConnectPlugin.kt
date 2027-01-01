package pl.leniwakluska.app.healthconnect

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.RemoteException
import android.util.Log
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.IOException
import java.time.LocalDate
import java.time.format.DateTimeParseException
import java.time.temporal.ChronoUnit
import kotlin.coroutines.cancellation.CancellationException

/**
 * JS bridge to Health Connect — see src/lib/health-connect.ts.
 *
 * Read only: the app asks for the ten read permissions of [HealthPermissions]
 * and nothing else. Reading happens while the app is open; there is no
 * background work here.
 *
 * A call that cannot be served is rejected with a short machine code (also
 * the message): `unavailable`, `update_required`, `permission_denied`,
 * `rate_limited`, `remote_error`, `io_error`, `invalid_window`, `failed`.
 * Nothing Health Connect throws reaches the app as a crash.
 */
@CapacitorPlugin(name = "HealthConnect")
class HealthConnectPlugin : Plugin() {

    private val scope = CoroutineScope(
        SupervisorJob() + Dispatchers.IO + CoroutineExceptionHandler { _, e ->
            Log.e(TAG, "Unhandled failure: ${e.javaClass.simpleName}")
        }
    )

    /** One read at a time: Health Connect limits the number of calls an app may make. */
    private val readLock = Mutex()

    private val permissionContract by lazy { PermissionController.createRequestPermissionResultContract(PROVIDER_PACKAGE) }

    override fun handleOnDestroy() {
        scope.cancel()
        super.handleOnDestroy()
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val result = JSObject()
        result.put("availability", availability())
        result.put("sdkInt", Build.VERSION.SDK_INT)
        result.put("model", (Build.MODEL ?: "").take(MAX_MODEL_LENGTH))
        call.resolve(result)
    }

    @PluginMethod
    fun getGrantedPermissions(call: PluginCall) {
        // Without Health Connect nothing is granted; that is an answer, not an error.
        if (availability() != AVAILABLE) {
            call.resolve(permissionsResult(emptyList()))
            return
        }
        launch(call) {
            call.resolve(permissionsResult(grantedPermissions(client())))
        }
    }

    /**
     * Opens Health Connect's permission screen for the ten read permissions and
     * resolves with the ones granted afterwards. Android 14+ stops showing the
     * screen after the user has declined twice; the call then resolves at once
     * and the way on is [openSettings].
     */
    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        if (rejectIfUnavailable(call)) return
        launch(call) {
            val granted = grantedPermissions(client())
            if (granted.size == HealthPermissions.ALL.size) {
                call.resolve(permissionsResult(granted))
                return@launch
            }
            val intent = permissionContract.createIntent(context, HealthPermissions.ALL.toSet())
            withContext(Dispatchers.Main) {
                startActivityForResult(call, intent, "permissionsRequested")
            }
        }
    }

    @Suppress("unused", "UNUSED_PARAMETER") // Called by Capacitor through reflection.
    @ActivityCallback
    private fun permissionsRequested(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        // What the screen reports is not used: the permissions are asked for again, as the source of truth.
        launch(call) {
            call.resolve(permissionsResult(grantedPermissions(client())))
        }
    }

    /**
     * Opens Health Connect where the user can change what this app may read: the
     * app's own permission page on Android 14+, otherwise (or when that page
     * is closed to apps) Health Connect's home screen, and its data screen as
     * the last resort.
     */
    @PluginMethod
    fun openSettings(call: PluginCall) {
        val opened = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE && open {
            Intent(ACTION_MANAGE_HEALTH_PERMISSIONS).putExtra(Intent.EXTRA_PACKAGE_NAME, context.packageName)
        }) ||
            open { Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS) } ||
            open { HealthConnectClient.getHealthConnectManageDataIntent(context, PROVIDER_PACKAGE) }
        if (opened) call.resolve() else call.reject(UNAVAILABLE, UNAVAILABLE)
    }

    /** The Health Connect app in Google Play (Android 13 and older), to install or update it. */
    @PluginMethod
    fun openInstall(call: PluginCall) {
        val details = "details?id=$PROVIDER_PACKAGE&url=healthconnect%3A%2F%2Fonboarding"
        val opened = open {
            Intent(Intent.ACTION_VIEW, Uri.parse("market://$details"))
                .setPackage("com.android.vending")
                .putExtra("overlay", true)
                .putExtra("callerId", context.packageName)
        } || open { Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/$details")) }
        if (opened) call.resolve() else call.reject(UNAVAILABLE, UNAVAILABLE)
    }

    /**
     * Reads `[start of from, start of the day after to)` in the phone's time
     * zone — see [HealthConnectReader] for what comes back.
     */
    @PluginMethod
    fun readWindow(call: PluginCall) {
        val from = parseDate(call.getString("from"))
        val to = parseDate(call.getString("to"))
        if (from == null || to == null || to.isBefore(from) ||
            ChronoUnit.DAYS.between(from, to) + 1 > HealthConnectReader.MAX_WINDOW_DAYS
        ) {
            call.reject(INVALID_WINDOW, INVALID_WINDOW)
            return
        }
        if (rejectIfUnavailable(call)) return
        launch(call) {
            val client = client()
            val result = readLock.withLock {
                HealthConnectReader(client).readWindow(from, to, grantedPermissions(client))
            }
            call.resolve(result)
        }
    }

    // -----------------------------------------------------------------------

    private fun availability(): String = try {
        when (HealthConnectClient.getSdkStatus(context, PROVIDER_PACKAGE)) {
            HealthConnectClient.SDK_AVAILABLE -> AVAILABLE
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> UPDATE_REQUIRED
            else -> UNAVAILABLE
        }
    } catch (e: RuntimeException) {
        UNAVAILABLE
    }

    /** Rejects the call, and returns true, when Health Connect is missing or has to be updated first. */
    private fun rejectIfUnavailable(call: PluginCall): Boolean {
        val availability = availability()
        if (availability == AVAILABLE) return false
        call.reject(availability, availability)
        return true
    }

    private fun client(): HealthConnectClient = try {
        HealthConnectClient.getOrCreate(context, PROVIDER_PACKAGE)
    } catch (e: IllegalStateException) {
        // "Service not available": Health Connect disappeared since the availability check.
        throw UnsupportedOperationException(e.message)
    }

    /** The granted ones among the ten the app uses, in the order of [HealthPermissions.ALL]. */
    private suspend fun grantedPermissions(client: HealthConnectClient): List<String> {
        val granted = client.permissionController.getGrantedPermissions()
        return HealthPermissions.ALL.filter { it in granted }
    }

    private fun permissionsResult(permissions: List<String>): JSObject =
        JSObject().put("permissions", JSArray(permissions))

    /** Starts the activity `intent` builds; false when the phone has none for it. */
    private fun open(intent: () -> Intent): Boolean = try {
        activity.startActivity(intent())
        true
    } catch (e: RuntimeException) {
        // ActivityNotFoundException, or a SecurityException from a screen that is not open to apps.
        false
    }

    /** Runs `block` off the main thread and turns anything it throws into a rejection of `call`. */
    private fun launch(call: PluginCall, block: suspend () -> Unit) {
        scope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                // The activity is gone, and the WebView that asked with it.
                throw e
            } catch (e: Exception) {
                val code = errorCode(e)
                // Class and message of the error only: never a reading.
                Log.w(TAG, "${call.methodName} failed ($code): ${e.javaClass.simpleName}: ${e.message}")
                call.reject(code, code)
            }
        }
    }

    private fun errorCode(e: Exception): String = when (e) {
        is SecurityException -> "permission_denied"
        // Android 14+ reports a used-up call quota this way (and, rarely, an internal fault of its own).
        is IllegalStateException -> "rate_limited"
        is RemoteException -> "remote_error"
        is IOException -> "io_error"
        // The Health Connect app went missing, was switched off or needs an update; or its screen is not there.
        is UnsupportedOperationException, is ActivityNotFoundException -> UNAVAILABLE
        else -> "failed"
    }

    private fun parseDate(value: String?): LocalDate? {
        if (value == null || !DATE_KEY.matches(value)) return null
        return try {
            LocalDate.parse(value)
        } catch (e: DateTimeParseException) {
            null
        }
    }

    private companion object {
        const val TAG = "HealthConnect"

        /** The Health Connect app of Android 13 and older; on Android 14+ Health Connect is part of the system. */
        const val PROVIDER_PACKAGE = "com.google.android.apps.healthdata"

        /** `HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS` of Android 14+. */
        const val ACTION_MANAGE_HEALTH_PERMISSIONS = "android.health.connect.action.MANAGE_HEALTH_PERMISSIONS"

        const val AVAILABLE = "available"
        const val UPDATE_REQUIRED = "update_required"
        const val UNAVAILABLE = "unavailable"
        const val INVALID_WINDOW = "invalid_window"

        /** The server stores at most this much of the phone's model name. */
        const val MAX_MODEL_LENGTH = 80

        val DATE_KEY = Regex("""\d{4}-\d{2}-\d{2}""")
    }
}
