package com.example.miniapp

import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.view.View
import android.view.Window
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.graphics.ColorUtils
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.updateLayoutParams
import com.example.miniapp.bridge.WebOrigin

internal fun WebView.fitSystemBars(window: Window, host: String): View {
    val backdrop = if (Build.VERSION.SDK_INT >= 35) View(context) else null
    if (WebOrigin.supported()) {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        val rgb = Regex("[0-9a-f]{6}")
        WebOrigin.listen(this, "MiniAppsStatusBar", host) { value ->
            if (!rgb.matches(value)) return@listen
            val color = Color.BLACK or value.toInt(16)
            if (backdrop != null) backdrop.setBackgroundColor(color)
            else setLegacyStatusBarColor(window, color)
            controller.isAppearanceLightStatusBars = ColorUtils.calculateLuminance(color) > 0.179
        }
    }
    if (backdrop == null) return this

    val container = FrameLayout(context)
    container.addView(backdrop, FrameLayout.LayoutParams.MATCH_PARENT, 0)
    val webView = this
    container.addView(webView, FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
    val types = WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
    var appliedInsets = Insets.NONE
    ViewCompat.setOnApplyWindowInsetsListener(container) { _, windowInsets ->
        val insets = windowInsets.getInsets(types)
        if (insets != appliedInsets) {
            appliedInsets = insets
            backdrop.updateLayoutParams<FrameLayout.LayoutParams> { height = insets.top }
            webView.updateLayoutParams<FrameLayout.LayoutParams> {
                setMargins(insets.left, insets.top, insets.right, insets.bottom)
            }
        }
        // Forward changes such as keyboard visibility without applying the bar insets twice.
        WindowInsetsCompat.Builder(windowInsets).setInsets(types, Insets.NONE).build()
    }
    return container
}

@Suppress("DEPRECATION") // Android 15 and newer draw the backdrop behind the transparent system bar.
private fun setLegacyStatusBarColor(window: Window, color: Int) {
    window.statusBarColor = color
}

internal open class StatusBarWebViewClient(private val host: String) : WebViewClient() {
    private var statusBarScript: String? = null

    override fun onPageCommitVisible(view: WebView, url: String) {
        if (!WebOrigin.matches(Uri.parse(url), host) || !WebOrigin.supported()) return
        val script = statusBarScript ?: view.context.assets.open("android-status-bar.js")
            .bufferedReader().use { it.readText() }.also { statusBarScript = it }
        view.evaluateJavascript(script, null)
    }
}
