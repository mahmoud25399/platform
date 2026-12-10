package com.elhelihey.platform

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.BufferedReader
import java.io.File
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL

object AppUpdateManager {
    private const val LATEST_RELEASE_API = "https://api.github.com/repos/mahmoud25399/platform/releases/latest"
    private var checkedThisSession = false

    fun checkForUpdates(activity: Activity) {
        if (checkedThisSession) return
        checkedThisSession = true

        Thread {
            try {
                val conn = (URL(LATEST_RELEASE_API).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 10000
                    readTimeout = 10000
                    requestMethod = "GET"
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "ElheliheyApp-Updater")
                }
                if (conn.responseCode !in 200..299) {
                    conn.disconnect()
                    return@Thread
                }
                val body = BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { it.readText() }
                conn.disconnect()

                val json = JSONObject(body)
                val tagName = json.optString("tag_name", "").trim()
                val remoteVer = tagName.removePrefix("v").removePrefix("V").trim()
                if (remoteVer.isBlank()) return@Thread

                val currentVer = try {
                    val pInfo = activity.packageManager.getPackageInfo(activity.packageName, 0)
                    (pInfo.versionName ?: "1.0.0").trim()
                } catch (_: Exception) {
                    "1.0.0"
                }

                if (!isNewerVersion(remoteVer, currentVer)) return@Thread

                var apkUrl = ""
                val assets = json.optJSONArray("assets")
                if (assets != null) {
                    for (i in 0 until assets.length()) {
                        val a = assets.optJSONObject(i) ?: continue
                        val name = a.optString("name", "").lowercase()
                        if (name == "elhelihey-latest.apk" || name.endsWith(".apk")) {
                            apkUrl = a.optString("browser_download_url", "")
                            if (name == "elhelihey-latest.apk") break
                        }
                    }
                }
                if (apkUrl.isBlank()) return@Thread

                val releaseNotes = json.optString("body", "").trim()
                    .ifBlank { "تم تحسين سرعة التطبيق وإضافة ميزات جديدة." }

                activity.runOnUiThread {
                    if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
                    AlertDialog.Builder(activity)
                        .setTitle("يتوفر تحديث جديد (v$remoteVer)")
                        .setMessage("توجد نسخة أحدث من تطبيق منصة الهليهي.\n\n$releaseNotes\n\nسيتم التحديث مباشرة بدون حذف بياناتك أو تسجيل الخروج.")
                        .setCancelable(true)
                        .setPositiveButton("تحديث الآن") { _, _ ->
                            startDownloadAndInstall(activity, apkUrl)
                        }
                        .setNegativeButton("لاحقاً", null)
                        .show()
                }
            } catch (_: Exception) {
            }
        }.start()
    }

    private fun isNewerVersion(remote: String, current: String): Boolean {
        val rParts = remote.split(".").map { it.filter { ch -> ch.isDigit() }.toIntOrNull() ?: 0 }
        val cParts = current.split(".").map { it.filter { ch -> ch.isDigit() }.toIntOrNull() ?: 0 }
        val maxLen = maxOf(rParts.size, cParts.size)
        for (i in 0 until maxLen) {
            val rv = if (i < rParts.size) rParts[i] else 0
            val cv = if (i < cParts.size) cParts[i] else 0
            if (rv > cv) return true
            if (rv < cv) return false
        }
        return false
    }

    private fun startDownloadAndInstall(activity: Activity, apkUrl: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            Toast.makeText(activity, "يرجى السماح للتطبيق بتثبيت التحديثات ثم المحاولة مرة أخرى", Toast.LENGTH_LONG).show()
            try {
                val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}"))
                activity.startActivity(intent)
            } catch (_: Exception) {}
            return
        }

        val layout = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(60, 40, 60, 40)
        }
        val statusText = TextView(activity).apply {
            text = "جاري تحميل التحديث... 0%"
            textSize = 15f
        }
        val progressBar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = false
            max = 100
            progress = 0
        }
        layout.addView(statusText)
        layout.addView(progressBar)

        val progressDialog = AlertDialog.Builder(activity)
            .setTitle("تحديث تطبيق الهليهي")
            .setView(layout)
            .setCancelable(false)
            .create()
        progressDialog.show()

        Thread {
            try {
                val updateDir = File(activity.cacheDir, "updates").apply { mkdirs() }
                val apkFile = File(updateDir, "elhelihey-update.apk")
                if (apkFile.exists()) apkFile.delete()

                var currentUrl = apkUrl
                var conn: HttpURLConnection? = null
                for (hop in 0..5) {
                    conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = false
                        connectTimeout = 20000
                        readTimeout = 30000
                        setRequestProperty("User-Agent", "ElheliheyApp-Updater")
                    }
                    val code = conn.responseCode
                    if (code in 301..308) {
                        val loc = conn.getHeaderField("Location") ?: break
                        conn.disconnect()
                        currentUrl = loc
                        continue
                    }
                    break
                }

                val finalConn = conn ?: throw Exception("تعذر الاتصال برابط التحديث")
                val totalBytes = finalConn.contentLengthLong
                finalConn.inputStream.use { input ->
                    FileOutputStream(apkFile).use { output ->
                        val buffer = ByteArray(8192)
                        var downloaded = 0L
                        var read: Int
                        var lastPct = -1
                        while (input.read(buffer).also { read = it } != -1) {
                            output.write(buffer, 0, read)
                            downloaded += read
                            if (totalBytes > 0) {
                                val pct = ((downloaded * 100) / totalBytes).toInt().coerceIn(0, 100)
                                if (pct != lastPct) {
                                    lastPct = pct
                                    activity.runOnUiThread {
                                        progressBar.progress = pct
                                        statusText.text = "جاري تحميل التحديث... $pct%"
                                    }
                                }
                            }
                        }
                    }
                }
                finalConn.disconnect()

                activity.runOnUiThread {
                    progressDialog.dismiss()
                    installApkFile(activity, apkFile)
                }
            } catch (_: Exception) {
                activity.runOnUiThread {
                    progressDialog.dismiss()
                    Toast.makeText(activity, "تعذر تحميل التحديث، حاول مرة أخرى لاحقاً.", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    private fun installApkFile(activity: Activity, apkFile: File) {
        try {
            val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", apkFile)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(activity, "تعذر فتح مثبت التحديث على جهازك.", Toast.LENGTH_LONG).show()
        }
    }
}
