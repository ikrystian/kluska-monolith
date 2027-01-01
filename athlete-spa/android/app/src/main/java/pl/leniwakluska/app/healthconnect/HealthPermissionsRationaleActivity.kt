package pl.leniwakluska.app.healthconnect

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Log
import pl.leniwakluska.app.R

/**
 * The "privacy policy" link of the Health Connect permission screen.
 *
 * Health Connect starts this activity directly on Android 13 and older
 * (`androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE`) and through the
 * `ViewPermissionUsageActivity` alias on Android 14+ (see AndroidManifest.xml).
 * It has no screen of its own: it opens the policy in the browser and closes.
 */
class HealthPermissionsRationaleActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        try {
            val policy = Uri.parse(getString(R.string.health_privacy_policy_url))
            startActivity(Intent(Intent.ACTION_VIEW, policy).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (e: RuntimeException) {
            // No browser on the phone, or it refused the link.
            Log.w("HealthConnect", "Cannot open the privacy policy: ${e.javaClass.simpleName}")
        } finally {
            finish()
        }
    }
}
