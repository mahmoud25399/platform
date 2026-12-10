package com.elhelihey.platform

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var webView: WebView
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var lastBackPressTime: Long = 0L

    companion object {
        private const val START_URL = "https://www.elhelihey.com/app"
        private const val WORK_NAME = "elhelihey_notif_worker"
        private const val REQ_NOTIF_PERM = 1001
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult

        val results: Array<Uri>? = if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val data = result.data!!
            val clipData = data.clipData
            if (clipData != null) {
                Array(clipData.itemCount) { i -> clipData.getItemAt(i).uri }
            } else {
                data.data?.let { arrayOf(it) }
            }
        } else null
        callback.onReceiveValue(results)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT

        NotificationHelper.ensureChannels(this)
        requestNotificationPermissionIfNeeded()
        window.decorView.postDelayed({ AppUpdateManager.checkForUpdates(this) }, 3000)

        rootContainer = FrameLayout(this)
        webView = WebView(this)
        rootContainer.addView(
            webView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(rootContainer)

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        settings.userAgentString = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 ElheliheyApp/1.0"

        webView.addJavascriptInterface(AndroidBridge(), "AndroidBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                val host = (uri.host ?: "").lowercase()

                if (host.endsWith("elhelihey.com") ||
                    host.endsWith("script.google.com") ||
                    host.endsWith("script.googleusercontent.com") ||
                    host.endsWith("accounts.google.com") ||
                    host.endsWith("youtube-nocookie.com")
                ) {
                    return false
                }

                return try {
                    val intent = Intent(Intent.ACTION_VIEW, uri)
                    startActivity(intent)
                    true
                } catch (_: Exception) {
                    false
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    val offlineHtml = """
                        <html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
                        <style>body{font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;background:#f8fafc;color:#1e293b;text-align:center;padding:24px;}
                        h2{color:#134230;margin-bottom:8px;}p{color:#64748b;margin-bottom:20px;}
                        button{background:#134230;color:#fff;border:none;padding:12px 28px;border-radius:12px;font-size:16px;font-weight:bold;}</style></head>
                        <body><h2>لا يوجد اتصال بالإنترنت</h2><p>تأكد من اتصالك بالإنترنت ثم حاول مرة أخرى.</p>
                        <button onclick="location.href='$START_URL'">إعادة المحاولة</button></body></html>
                    """.trimIndent()
                    view?.loadDataWithBaseURL(null, offlineHtml, "text/html", "UTF-8", null)
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (customView != null) {
                    callback?.onCustomViewHidden()
                    return
                }
                customView = view
                customViewCallback = callback
                webView.visibility = View.GONE
                rootContainer.addView(
                    view,
                    FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                )
                enterLandscapeImmersive()
            }

            override fun onHideCustomView() {
                val view = customView ?: return
                rootContainer.removeView(view)
                customView = null
                customViewCallback?.onCustomViewHidden()
                customViewCallback = null
                webView.visibility = View.VISIBLE
                exitLandscapeImmersive()
            }

            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback
                return try {
                    val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    filePathCallback = null
                    false
                }
            }
        }

        webView.loadUrl(START_URL)
    }

    private fun enterLandscapeImmersive() {
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    private fun exitLandscapeImmersive() {
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.show(WindowInsetsCompat.Type.systemBars())
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                ActivityCompat.requestPermissions(
                    this,
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                    REQ_NOTIF_PERM
                )
            }
        }
    }

    private fun scheduleBackgroundWorker() {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val req = PeriodicWorkRequestBuilder<NotificationWorker>(15, TimeUnit.MINUTES)
            .setConstraints(constraints)
            .build()
        WorkManager.getInstance(applicationContext).enqueueUniquePeriodicWork(
            WORK_NAME,
            ExistingPeriodicWorkPolicy.UPDATE,
            req
        )
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (customView != null) {
            webView.webChromeClient?.onHideCustomView()
            return
        }
        if (::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            val now = System.currentTimeMillis()
            if (now - lastBackPressTime < 2000) {
                super.onBackPressed()
            } else {
                lastBackPressTime = now
                Toast.makeText(this, "اضغط مرة أخرى للخروج", Toast.LENGTH_SHORT).show()
            }
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun saveStudentSession(password: String, scriptUrl: String) {
            val prefs = getSharedPreferences(NotificationHelper.PREFS_NAME, MODE_PRIVATE)
            val prevCode = prefs.getString(NotificationHelper.KEY_STUDENT_CODE, "") ?: ""
            val editor = prefs.edit()
                .putString(NotificationHelper.KEY_STUDENT_CODE, password)
                .putString(NotificationHelper.KEY_SCRIPT_URL, scriptUrl)
            if (prevCode != password) {
                editor.putBoolean(NotificationHelper.KEY_SEEDED, false)
            }
            editor.apply()
            scheduleBackgroundWorker()
            try {
                com.google.firebase.messaging.FirebaseMessaging.getInstance().token
                    .addOnSuccessListener { token ->
                        if (!token.isNullOrBlank()) {
                            MyFirebaseMessagingService.sendTokenToServer(applicationContext, token)
                        }
                    }
            } catch (_: Throwable) {}
        }

        @JavascriptInterface
        fun clearStudentSession() {
            val prefs = getSharedPreferences(NotificationHelper.PREFS_NAME, MODE_PRIVATE)
            prefs.edit()
                .remove(NotificationHelper.KEY_STUDENT_CODE)
                .remove(NotificationHelper.KEY_SCHEDULE_JSON)
                .putBoolean(NotificationHelper.KEY_SEEDED, false)
                .apply()
            WorkManager.getInstance(applicationContext).cancelUniqueWork(WORK_NAME)
            ClassReminderScheduler.cancelAll(applicationContext)
        }

        @JavascriptInterface
        fun showNotification(title: String, body: String, uniqueKey: String) {
            NotificationHelper.showNotification(
                applicationContext,
                title,
                body,
                uniqueKey,
                isClassReminder = false
            )
        }

        @JavascriptInterface
        fun syncClassSchedule(scheduleJson: String) {
            ClassReminderScheduler.syncAndSchedule(applicationContext, scheduleJson)
        }

        @JavascriptInterface
        fun setOrientationLandscape() {
            runOnUiThread { enterLandscapeImmersive() }
        }

        @JavascriptInterface
        fun setOrientationPortrait() {
            runOnUiThread { exitLandscapeImmersive() }
        }

        @JavascriptInterface
        fun seedSeenNotifications(keysJson: String) {
            try {
                val arr = org.json.JSONArray(keysJson)
                for (i in 0 until arr.length()) {
                    val k = arr.optString(i, "")
                    if (k.isNotBlank()) NotificationHelper.markKeySeen(applicationContext, k)
                }
                val prefs = getSharedPreferences(NotificationHelper.PREFS_NAME, MODE_PRIVATE)
                prefs.edit().putBoolean(NotificationHelper.KEY_SEEDED, true).apply()
            } catch (_: Exception) {}
        }
    }
}
