package com.elhelihey.platform

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray

object NotificationHelper {
    const val PREFS_NAME = "elhelihey_prefs"
    const val KEY_STUDENT_CODE = "student_code"
    const val KEY_SCRIPT_URL = "script_url"
    const val KEY_SCHEDULE_JSON = "schedule_json"
    const val KEY_SEEN_KEYS = "seen_notif_keys"
    const val KEY_SEEDED = "notifs_seeded"

    const val CHANNEL_GENERAL = "elhelihey_general_v1"
    const val CHANNEL_CLASSES = "elhelihey_classes_v1"

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            val audioAttrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()

            val generalChannel = NotificationChannel(
                CHANNEL_GENERAL,
                "إشعارات المنصة (الدرجات والواجبات والاختبارات)",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "تنبيهات الدرجات والملفات والواجبات والتسميع والاختبارات الجديدة"
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 250, 150, 250)
                setSound(soundUri, audioAttrs)
            }

            val classChannel = NotificationChannel(
                CHANNEL_CLASSES,
                "تنبيه مواعيد الحصص (قبل الحصة بـ 5 دقائق)",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "تذكير تلقائي قبل موعد الحصة بـ 5 دقائق"
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 400, 200, 400)
                setSound(soundUri, audioAttrs)
            }

            nm.createNotificationChannel(generalChannel)
            nm.createNotificationChannel(classChannel)
        }
    }

    fun isKeySeen(context: Context, key: String): Boolean {
        if (key.isBlank()) return false
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val arr = JSONArray(prefs.getString(KEY_SEEN_KEYS, "[]") ?: "[]")
        for (i in 0 until arr.length()) {
            if (arr.optString(i) == key) return true
        }
        return false
    }

    fun markKeySeen(context: Context, key: String) {
        if (key.isBlank()) return
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val arr = JSONArray(prefs.getString(KEY_SEEN_KEYS, "[]") ?: "[]")
        val list = mutableListOf<String>()
        for (i in 0 until arr.length()) {
            val v = arr.optString(i)
            if (v.isNotBlank() && v != key) list.add(v)
        }
        list.add(key)
        val trimmed = if (list.size > 150) list.takeLast(150) else list
        val newArr = JSONArray()
        trimmed.forEach { newArr.put(it) }
        prefs.edit().putString(KEY_SEEN_KEYS, newArr.toString()).apply()
    }

    fun showNotification(
        context: Context,
        title: String,
        body: String,
        uniqueKey: String,
        isClassReminder: Boolean = false
    ) {
        if (uniqueKey.isNotBlank() && isKeySeen(context, uniqueKey)) return
        ensureChannels(context)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val piFlags = PendingIntent.FLAG_UPDATE_CURRENT or
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
        val pendingIntent = PendingIntent.getActivity(context, uniqueKey.hashCode(), intent, piFlags)

        val channelId = if (isClassReminder) CHANNEL_CLASSES else CHANNEL_GENERAL
        val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title.ifBlank { "منصة الهليهي" })
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(if (isClassReminder) NotificationCompat.CATEGORY_REMINDER else NotificationCompat.CATEGORY_MESSAGE)
            .setSound(soundUri)
            .setVibrate(longArrayOf(0, 250, 150, 250))
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        val notifId = if (uniqueKey.isNotBlank()) uniqueKey.hashCode() else (System.currentTimeMillis() % Int.MAX_VALUE).toInt()
        try {
            NotificationManagerCompat.from(context).notify(notifId, notification)
            if (uniqueKey.isNotBlank()) markKeySeen(context, uniqueKey)
        } catch (_: SecurityException) {
        }
    }
}
