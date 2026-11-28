package com.elhelihey.platform

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class ClassReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val prefs = context.getSharedPreferences(NotificationHelper.PREFS_NAME, Context.MODE_PRIVATE)
        val studentCode = prefs.getString(NotificationHelper.KEY_STUDENT_CODE, "") ?: ""
        if (studentCode.isBlank()) return

        val dayName = intent.getStringExtra("day_name") ?: ""
        val timeRaw = intent.getStringExtra("time_raw") ?: ""
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val uniqueKey = "CLASS_5M_${today}_${dayName}_${timeRaw}"

        val title = "⏰ موعد حصتك بعد 5 دقائق!"
        val body = "استعد يا بطل، حصتك تبدأ الساعة $timeRaw — افتح منصة الهليهي الآن."
        NotificationHelper.showNotification(context, title, body, uniqueKey, isClassReminder = true)

        ClassReminderScheduler.rescheduleFromSaved(context)
    }
}
