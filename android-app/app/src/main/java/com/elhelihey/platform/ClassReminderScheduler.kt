package com.elhelihey.platform

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONArray
import java.util.Calendar
import java.util.Locale

object ClassReminderScheduler {
    private const val MAX_SLOTS = 30
    private const val LEAD_MINUTES = 5

    fun syncAndSchedule(context: Context, scheduleJson: String) {
        val prefs = context.getSharedPreferences(NotificationHelper.PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString(NotificationHelper.KEY_SCHEDULE_JSON, scheduleJson).apply()
        rescheduleFromSaved(context)
    }

    fun cancelAll(context: Context) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        for (i in 0 until MAX_SLOTS) {
            val intent = Intent(context, ClassReminderReceiver::class.java)
            val flags = PendingIntent.FLAG_NO_CREATE or
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
            val pi = PendingIntent.getBroadcast(context, 7000 + i, intent, flags)
            if (pi != null) {
                am.cancel(pi)
                pi.cancel()
            }
        }
    }

    fun rescheduleFromSaved(context: Context) {
        cancelAll(context)
        val prefs = context.getSharedPreferences(NotificationHelper.PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(NotificationHelper.KEY_SCHEDULE_JSON, "") ?: ""
        if (raw.isBlank()) return

        val arr = try { JSONArray(raw) } catch (_: Exception) { return }
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val now = System.currentTimeMillis()

        val count = minOf(arr.length(), MAX_SLOTS)
        for (i in 0 until count) {
            val obj = arr.optJSONObject(i) ?: continue
            val dayName = obj.optString("day", obj.optString("اليوم", "")).trim()
            val timeRaw = obj.optString("time", obj.optString("الوقت", "")).trim()
            val label = obj.optString("title", obj.optString("subject", obj.optString("grade", "حصتك المباشرة"))).trim()

            val dayOfWeek = parseArabicDayOfWeek(dayName) ?: continue
            val hm = parseTime24(timeRaw) ?: continue

            val cal = Calendar.getInstance().apply {
                set(Calendar.DAY_OF_WEEK, dayOfWeek)
                set(Calendar.HOUR_OF_DAY, hm.first)
                set(Calendar.MINUTE, hm.second)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
                add(Calendar.MINUTE, -LEAD_MINUTES)
            }
            if (cal.timeInMillis <= now) {
                cal.add(Calendar.WEEK_OF_YEAR, 1)
            }

            val intent = Intent(context, ClassReminderReceiver::class.java).apply {
                putExtra("slot_index", i)
                putExtra("day_name", dayName)
                putExtra("time_raw", timeRaw)
                putExtra("label", label)
            }
            val piFlags = PendingIntent.FLAG_UPDATE_CURRENT or
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
            val pi = PendingIntent.getBroadcast(context, 7000 + i, intent, piFlags)

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
                } else {
                    am.setExact(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
                }
            } catch (_: Exception) {
                am.set(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
            }
        }
    }

    private fun parseArabicDayOfWeek(raw: String): Int? {
        val norm = raw.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace(" ", "")
        return when {
            norm.contains("احد") -> Calendar.SUNDAY
            norm.contains("اثنين") -> Calendar.MONDAY
            norm.contains("ثلاثاء") -> Calendar.TUESDAY
            norm.contains("اربعاء") -> Calendar.WEDNESDAY
            norm.contains("خميس") -> Calendar.THURSDAY
            norm.contains("جمعة") || norm.contains("جمعه") -> Calendar.FRIDAY
            norm.contains("سبت") -> Calendar.SATURDAY
            else -> null
        }
    }

    private fun parseTime24(raw: String): Pair<Int, Int>? {
        if (raw.isBlank()) return null
        val western = raw
            .replace('٠', '0').replace('١', '1').replace('٢', '2').replace('٣', '3').replace('٤', '4')
            .replace('٥', '5').replace('٦', '6').replace('٧', '7').replace('٨', '8').replace('٩', '9')
            .lowercase(Locale.US)
        val regex = Regex("(\\d{1,2})\\s*:\\s*(\\d{1,2})")
        val match = regex.find(western) ?: return null
        var h = match.groupValues[1].toIntOrNull() ?: return null
        val m = match.groupValues[2].toIntOrNull() ?: return null
        val isPm = western.contains("م") || western.contains("pm") || western.contains("مساء")
        val isAm = western.contains("ص") || western.contains("am") || western.contains("صباح")
        if (isPm && h in 1..11) h += 12
        if (isAm && h == 12) h = 0
        if (h !in 0..23 || m !in 0..59) return null
        return Pair(h, m)
    }
}
