package com.elhelihey.platform

import android.content.Context
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

class MyFirebaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        val prefs = applicationContext.getSharedPreferences(NotificationHelper.PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString("fcm_token", token).apply()
        sendTokenToServer(applicationContext, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val title = message.data["title"]
            ?: message.notification?.title
            ?: "إشعار جديد من منصة الهليهي"
        val body = message.data["body"]
            ?: message.notification?.body
            ?: ""
        val isClass = message.data["isClassReminder"] == "true"
        val uniqueKey = message.data["key"]
            ?: message.messageId
            ?: ("fcm_" + System.currentTimeMillis())

        if (body.isNotBlank() || title.isNotBlank()) {
            NotificationHelper.showNotification(
                applicationContext,
                title,
                body,
                uniqueKey,
                isClassReminder = isClass
            )
        }
    }

    companion object {
        fun sendTokenToServer(context: Context, token: String) {
            if (token.isBlank()) return
            val prefs = context.getSharedPreferences(NotificationHelper.PREFS_NAME, Context.MODE_PRIVATE)
            val password = prefs.getString(NotificationHelper.KEY_STUDENT_CODE, "") ?: ""
            val scriptUrl = prefs.getString(NotificationHelper.KEY_SCRIPT_URL, "") ?: ""
            if (password.isBlank() || scriptUrl.isBlank()) return

            Thread {
                try {
                    val payload = JSONObject().apply {
                        put("action", "saveFcmToken")
                        put("password", password)
                        put("fcmToken", token)
                    }.toString()
                    var currentUrl = scriptUrl
                    var method = "POST"
                    for (hop in 0..4) {
                        val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                            instanceFollowRedirects = false
                            connectTimeout = 15000
                            readTimeout = 15000
                            requestMethod = method
                            setRequestProperty("Content-Type", "text/plain;charset=utf-8")
                            if (method == "POST") {
                                doOutput = true
                                OutputStreamWriter(outputStream, Charsets.UTF_8).use { it.write(payload) }
                            }
                        }
                        val code = conn.responseCode
                        if (code in 301..308) {
                            val loc = conn.getHeaderField("Location") ?: break
                            conn.disconnect()
                            currentUrl = loc
                            method = "GET"
                            continue
                        }
                        conn.disconnect()
                        break
                    }
                } catch (_: Exception) {
                }
            }.start()
        }
    }
}
