package com.elhelihey.platform

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

class NotificationWorker(
    private val appContext: Context,
    params: WorkerParameters
) : Worker(appContext, params) {

    override fun doWork(): Result {
        val prefs = appContext.getSharedPreferences(NotificationHelper.PREFS_NAME, Context.MODE_PRIVATE)
        val password = prefs.getString(NotificationHelper.KEY_STUDENT_CODE, "") ?: ""
        val scriptUrl = prefs.getString(NotificationHelper.KEY_SCRIPT_URL, "") ?: ""
        if (password.isBlank() || scriptUrl.isBlank()) return Result.success()

        try {
            val payload = JSONObject().apply {
                put("action", "notifications")
                put("password", password)
            }.toString()

            val responseText = postJsonFollowRedirects(scriptUrl, payload) ?: return Result.retry()
            val json = JSONObject(responseText)
            val notifs = json.optJSONArray("notifications") ?: return Result.success()

            val alreadySeeded = prefs.getBoolean(NotificationHelper.KEY_SEEDED, false)
            if (!alreadySeeded) {
                for (i in 0 until notifs.length()) {
                    val n = notifs.optJSONObject(i) ?: continue
                    val key = n.optString("title", "") + n.optString("date", "")
                    NotificationHelper.markKeySeen(appContext, key)
                }
                prefs.edit().putBoolean(NotificationHelper.KEY_SEEDED, true).apply()
                return Result.success()
            }

            var shownCount = 0
            for (i in 0 until notifs.length()) {
                val n = notifs.optJSONObject(i) ?: continue
                val title = n.optString("title", "إشعار جديد من منصة الهليهي").trim()
                val body = n.optString("body", "").trim()
                val date = n.optString("date", "").trim()
                val key = title + date
                if (key.isBlank() || NotificationHelper.isKeySeen(appContext, key)) continue

                if (shownCount < 3) {
                    NotificationHelper.showNotification(appContext, title, body, key, isClassReminder = false)
                    shownCount++
                } else {
                    NotificationHelper.markKeySeen(appContext, key)
                }
            }
        } catch (_: Exception) {
            return Result.retry()
        }

        return Result.success()
    }

    private fun postJsonFollowRedirects(urlStr: String, body: String): String? {
        var currentUrl = urlStr
        var method = "POST"
        for (hop in 0..4) {
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 15000
                readTimeout = 20000
                requestMethod = method
                setRequestProperty("Content-Type", "text/plain;charset=utf-8")
                if (method == "POST") {
                    doOutput = true
                    OutputStreamWriter(outputStream, Charsets.UTF_8).use { it.write(body) }
                }
            }
            val code = conn.responseCode
            if (code in 301..308) {
                val loc = conn.getHeaderField("Location") ?: return null
                conn.disconnect()
                currentUrl = loc
                method = "GET"
                continue
            }
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.let {
                BufferedReader(InputStreamReader(it, Charsets.UTF_8)).use { br -> br.readText() }
            }
            conn.disconnect()
            return if (code in 200..299) text else null
        }
        return null
    }
}
