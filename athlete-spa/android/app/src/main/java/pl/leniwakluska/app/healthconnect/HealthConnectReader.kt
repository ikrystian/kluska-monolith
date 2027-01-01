package pl.leniwakluska.app.healthconnect

import android.util.Log
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.aggregate.AggregateMetric
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.BodyFatRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import java.lang.reflect.Modifier
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.temporal.ChronoUnit
import java.util.TreeMap
import kotlin.coroutines.cancellation.CancellationException
import kotlin.math.roundToLong
import kotlin.reflect.KClass

/**
 * The ten read permissions the app declares in AndroidManifest.xml. Nothing
 * else is ever requested or read: no writes, no background or history access,
 * no exercise routes, no heart-rate series.
 *
 * The same ten strings live in `athlete-spa/src/lib/health-connect.ts` and in
 * the backend's `src/lib/health/types.ts` (`HEALTH_CONNECT_PERMISSIONS`); all
 * three lists must stay in step.
 */
internal object HealthPermissions {
    const val STEPS = "android.permission.health.READ_STEPS"
    const val DISTANCE = "android.permission.health.READ_DISTANCE"
    const val TOTAL_CALORIES = "android.permission.health.READ_TOTAL_CALORIES_BURNED"
    const val ACTIVE_CALORIES = "android.permission.health.READ_ACTIVE_CALORIES_BURNED"
    const val SLEEP = "android.permission.health.READ_SLEEP"
    const val RESTING_HEART_RATE = "android.permission.health.READ_RESTING_HEART_RATE"
    const val HEART_RATE_VARIABILITY = "android.permission.health.READ_HEART_RATE_VARIABILITY"
    const val WEIGHT = "android.permission.health.READ_WEIGHT"
    const val BODY_FAT = "android.permission.health.READ_BODY_FAT"
    const val EXERCISE = "android.permission.health.READ_EXERCISE"

    val ALL: List<String> = listOf(
        STEPS,
        DISTANCE,
        TOTAL_CALORIES,
        ACTIVE_CALORIES,
        SLEEP,
        RESTING_HEART_RATE,
        HEART_RATE_VARIABILITY,
        WEIGHT,
        BODY_FAT,
        EXERCISE,
    )
}

/**
 * Reads one window of Health Connect data and shapes it the way the backend's
 * `POST /api/health/ingest` expects it (`src/lib/health/schemas.ts`): the
 * field names, enums and timestamp format below are that schema's.
 *
 * The window is `[start of from, start of the day after to)` in the phone's
 * current time zone. The server replaces exactly that span with what it gets,
 * so every section holds exactly that span, and `complete` tells the server
 * whether the section is everything the phone has there:
 *  - a section appears only when one of its permissions is granted;
 *  - `complete` is false when a page failed or the section was cut to the
 *    server's size limit (the newest items are kept). The server then stores
 *    what it got and deletes nothing;
 *  - a value that could only be worked out from part of the data (resting
 *    heart rate, HRV) is left out rather than uploaded half-right.
 *
 * No failure of a single section fails the read; it only costs that section
 * its `complete`.
 */
internal class HealthConnectReader(private val client: HealthConnectClient) {

    suspend fun readWindow(from: LocalDate, to: LocalDate, granted: List<String>): JSObject {
        val length = ChronoUnit.DAYS.between(from, to) + 1
        require(length in 1..MAX_WINDOW_DAYS) { "Window of $length days" }

        // Taken before the first read: the upload is at least as fresh as it says.
        val readAt = Instant.now()
        val window = Window(from, to, ZoneId.systemDefault())
        val has = granted.toSet()

        val result = JSObject()
        result.put("timeZone", window.zone.id)
        result.put("readAt", iso(readAt))
        result.put("window", JSObject().put("from", from.toString()).put("to", to.toString()))
        result.put("grantedPermissions", JSArray(granted))

        // Sleep goes first: the nights decide which HRV samples count.
        val nights = if (HealthPermissions.SLEEP in has) readSleep(window) else null

        if (DAILY_PERMISSIONS.any { it in has }) result.put("daily", dailySection(window, has, nights))
        if (nights != null) result.put("sleep", sleepSection(nights))
        if (HealthPermissions.EXERCISE in has) result.put("workouts", workoutsSection(window, has))
        if (HealthPermissions.WEIGHT in has || HealthPermissions.BODY_FAT in has) {
            result.put("body", bodySection(window, has))
        }
        return result
    }

    // -----------------------------------------------------------------------
    // Daily metrics
    // -----------------------------------------------------------------------

    private suspend fun dailySection(window: Window, has: Set<String>, nights: Read<SleepSessionRecord>?): JSObject {
        var complete = true
        val days = TreeMap<LocalDate, DayValues>()
        // Only days of the window get a row: the server refuses a row outside it.
        fun day(date: LocalDate): DayValues? =
            if (date.isBefore(window.from) || date.isAfter(window.to)) null else days.getOrPut(date) { DayValues() }

        // Totals come from Health Connect's own aggregation, which counts overlapping sources once.
        val metrics = buildSet<AggregateMetric<*>> {
            if (HealthPermissions.STEPS in has) add(StepsRecord.COUNT_TOTAL)
            if (HealthPermissions.DISTANCE in has) add(DistanceRecord.DISTANCE_TOTAL)
            if (HealthPermissions.TOTAL_CALORIES in has) add(TotalCaloriesBurnedRecord.ENERGY_TOTAL)
            if (HealthPermissions.ACTIVE_CALORIES in has) add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
        }
        if (metrics.isNotEmpty()) {
            try {
                val buckets = client.aggregateGroupByPeriod(
                    AggregateGroupByPeriodRequest(
                        metrics = metrics,
                        // Civil days need a local-time range; an Instant range throws for a Period slicer.
                        timeRangeFilter = TimeRangeFilter.between(
                            window.from.atStartOfDay(),
                            window.to.plusDays(1).atStartOfDay(),
                        ),
                        timeRangeSlicer = Period.ofDays(1),
                    )
                )
                // A day without data has no bucket or a bucket of nulls; a real zero comes back as 0.
                for (bucket in buckets) {
                    val values = day(bucket.startTime.toLocalDate()) ?: continue
                    bucket.result[StepsRecord.COUNT_TOTAL]?.let { values.steps = it }
                    bucket.result[DistanceRecord.DISTANCE_TOTAL]?.let { values.distanceM = it.inMeters }
                    bucket.result[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.let { values.totalKcal = it.inKilocalories }
                    bucket.result[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.let {
                        values.activeKcal = it.inKilocalories
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                logFailure("daily totals", e)
                complete = false
            }
        }

        if (HealthPermissions.RESTING_HEART_RATE in has) {
            val read = readAll(RestingHeartRateRecord::class, window.range) { it.time in window }
            if (read.complete) {
                // The last reading of each civil day.
                val last = HashMap<LocalDate, RestingHeartRateRecord>()
                for (record in read.records) {
                    val date = window.dayOf(record.time)
                    val current = last[date]
                    if (current == null || !record.time.isBefore(current.time)) last[date] = record
                }
                for ((date, record) in last) day(date)?.restingHr = record.beatsPerMinute
            } else {
                complete = false
            }
        }

        if (HealthPermissions.HEART_RATE_VARIABILITY in has) {
            // Which samples count depends on the nights, so without all of them there is no value to give.
            if (nights != null && !nights.complete) {
                complete = false
            } else if (!readHrv(window, nights?.records.orEmpty(), ::day)) {
                complete = false
            }
        }

        val rows = JSArray()
        for ((date, values) in days) {
            val row = JSObject().put("date", date.toString())
            values.steps?.let { row.put("steps", it) }
            putNumber(row, "distanceM", values.distanceM, 1)
            putNumber(row, "totalKcal", values.totalKcal, 1)
            putNumber(row, "activeKcal", values.activeKcal, 1)
            values.restingHr?.let { row.put("restingHr", it) }
            putNumber(row, "hrvMs", values.hrvMs, 1)
            // A row is a day with at least one value. At most one per day of the window, so
            // the server's row limit is never reached.
            if (row.length() > 1) rows.put(row)
        }
        return JSObject().put("complete", complete).put("rows", rows)
    }

    /**
     * HRV of each day: the mean of the samples taken during the main (longest)
     * sleep that ended that day, or, without such samples, the mean of the day's
     * samples. Returns false when the samples could not all be read.
     */
    private suspend fun readHrv(
        window: Window,
        nights: List<SleepSessionRecord>,
        day: (LocalDate) -> DayValues?,
    ): Boolean {
        val mainSleep = HashMap<LocalDate, SleepSessionRecord>()
        for (night in nights) {
            val date = window.dayOf(night.endTime)
            val current = mainSleep[date]
            if (current == null || lengthOf(night) > lengthOf(current)) mainSleep[date] = night
        }

        // The night that ended on the first day began before the window, and its samples count too.
        var start = window.start
        for (night in mainSleep.values) if (night.startTime.isBefore(start)) start = night.startTime
        val earliest = window.start.minus(MAX_SLEEP_LENGTH)
        if (start.isBefore(earliest)) start = earliest

        val read = readAll(
            HeartRateVariabilityRmssdRecord::class,
            TimeRangeFilter.between(start, window.endExclusive),
        )
        if (!read.complete) return false

        val byDay = read.records.filter { it.time in window }.groupBy { window.dayOf(it.time) }
        var date = window.from
        while (!date.isAfter(window.to)) {
            val night = mainSleep[date]
            val asleep = if (night == null) emptyList() else read.records.filter {
                !it.time.isBefore(night.startTime) && !it.time.isAfter(night.endTime)
            }
            val samples = asleep.ifEmpty { byDay[date].orEmpty() }
            if (samples.isNotEmpty()) day(date)?.hrvMs = samples.map { it.heartRateVariabilityMillis }.average()
            date = date.plusDays(1)
        }
        return true
    }

    // -----------------------------------------------------------------------
    // Sleep
    // -----------------------------------------------------------------------

    /**
     * Sleep sessions that ended inside the window, newest first. All of them,
     * also past the upload limit: the HRV of a day needs that day's nights.
     */
    private suspend fun readSleep(window: Window): Read<SleepSessionRecord> {
        // A night belongs to the day it ended, and Health Connect does not promise which end of a
        // session its time filter looks at. So the read starts one longest-possible night early
        // and the end is checked here.
        val range = TimeRangeFilter.between(window.start.minus(MAX_SLEEP_LENGTH), window.endExclusive)
        return readAll(SleepSessionRecord::class, range, newestFirst = true) { it.endTime in window }
    }

    private fun sleepSection(read: Read<SleepSessionRecord>): JSObject {
        var complete = read.complete && read.records.size <= MAX_SLEEP_SESSIONS
        val sessions = JSArray()
        for (session in read.records.take(MAX_SLEEP_SESSIONS)) {
            val item = recordJson(session.metadata)
            item.put("startAt", iso(session.startTime))
            item.put("endAt", iso(session.endTime))
            session.endZoneOffset?.let { item.put("endOffsetMin", offsetMinutes(it)) }
            putLastModified(item, session.metadata)

            var stages = session.stages.sortedBy { it.startTime }
            if (stages.size > MAX_SLEEP_STAGES) stages = joinStages(stages)
            if (stages.size > MAX_SLEEP_STAGES) {
                // The server refuses a night with this many stages. Half of them would give wrong
                // totals, so the night goes without stages and the section is marked as partial.
                complete = false
            } else {
                val list = JSArray()
                for (stage in stages) {
                    list.put(
                        JSObject()
                            .put("type", stageType(stage.stage))
                            .put("startAt", iso(stage.startTime))
                            .put("endAt", iso(stage.endTime))
                    )
                }
                item.put("stages", list)
            }
            sessions.put(item)
        }
        return JSObject().put("complete", complete).put("sessions", sessions)
    }

    /** Joins neighbouring stages of one type that touch or overlap; the time per type stays the same. */
    private fun joinStages(sorted: List<SleepSessionRecord.Stage>): List<SleepSessionRecord.Stage> {
        val joined = ArrayList<SleepSessionRecord.Stage>()
        for (stage in sorted) {
            val last = joined.lastOrNull()
            if (last != null && stageType(last.stage) == stageType(stage.stage) && !stage.startTime.isAfter(last.endTime)) {
                val end = if (stage.endTime.isAfter(last.endTime)) stage.endTime else last.endTime
                joined[joined.size - 1] = SleepSessionRecord.Stage(last.startTime, end, last.stage)
            } else {
                joined.add(stage)
            }
        }
        return joined
    }

    private fun stageType(stage: Int): String = when (stage) {
        SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED -> "awake"
        SleepSessionRecord.STAGE_TYPE_SLEEPING -> "asleep"
        SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> "out_of_bed"
        SleepSessionRecord.STAGE_TYPE_LIGHT -> "light"
        SleepSessionRecord.STAGE_TYPE_DEEP -> "deep"
        SleepSessionRecord.STAGE_TYPE_REM -> "rem"
        else -> "unknown"
    }

    // -----------------------------------------------------------------------
    // Workouts
    // -----------------------------------------------------------------------

    private suspend fun workoutsSection(window: Window, has: Set<String>): JSObject {
        val read = readAll(ExerciseSessionRecord::class, window.range, newestFirst = true, limit = MAX_WORKOUTS) {
            it.startTime in window
        }
        var complete = read.complete && read.records.size <= MAX_WORKOUTS

        // Distance and calories are records of their own, so each session costs one more call.
        val metrics = buildSet<AggregateMetric<*>> {
            if (HealthPermissions.DISTANCE in has) add(DistanceRecord.DISTANCE_TOTAL)
            if (HealthPermissions.TOTAL_CALORIES in has) add(TotalCaloriesBurnedRecord.ENERGY_TOTAL)
            if (HealthPermissions.ACTIVE_CALORIES in has) add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
        }
        // Health Connect limits the number of calls: only the newest sessions get the extra one.
        var detailsLeft = if (metrics.isEmpty()) 0 else MAX_WORKOUT_DETAILS

        val sessions = JSArray()
        for (session in read.records.take(MAX_WORKOUTS)) {
            val item = recordJson(session.metadata)
            item.put("type", activityType(session.exerciseType))
            item.put("rawType", exerciseTypeName(session.exerciseType))
            session.title?.trim()?.takeIf { it.isNotEmpty() }?.let { item.put("title", clip(it, MAX_TITLE_LENGTH)) }
            item.put("startAt", iso(session.startTime))
            item.put("endAt", iso(session.endTime))
            session.startZoneOffset?.let { item.put("startOffsetMin", offsetMinutes(it)) }

            if (detailsLeft > 0 && session.endTime.isAfter(session.startTime)) {
                detailsLeft -= 1
                try {
                    val totals = client.aggregate(
                        AggregateRequest(
                            metrics = metrics,
                            timeRangeFilter = TimeRangeFilter.between(session.startTime, session.endTime),
                            // Only what the app that recorded the session wrote for it.
                            dataOriginFilter = setOf(session.metadata.dataOrigin),
                        )
                    )
                    putNumber(item, "distanceM", totals[DistanceRecord.DISTANCE_TOTAL]?.inMeters, 1)
                    val energy = totals[TotalCaloriesBurnedRecord.ENERGY_TOTAL]
                        ?: totals[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]
                    putNumber(item, "kcal", energy?.inKilocalories, 1)
                } catch (e: CancellationException) {
                    throw e
                } catch (e: IllegalArgumentException) {
                    // Health Connect refused this one request: the session goes without totals.
                    logFailure("workout totals", e)
                } catch (e: Exception) {
                    // Quota or connection trouble. A session uploaded without its totals would wipe
                    // the ones the server already has, so this and the older sessions wait for the
                    // next read.
                    logFailure("workout totals", e)
                    complete = false
                    break
                }
            }
            putLastModified(item, session.metadata)
            sessions.put(item)
        }
        return JSObject().put("complete", complete).put("sessions", sessions)
    }

    private fun activityType(exerciseType: Int): String = when (exerciseType) {
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING,
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "run"
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "walk"
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "hike"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING,
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "ride"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER,
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "swim"
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
        ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING,
        ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS,
        ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "strength"
        else -> "other"
    }

    private fun exerciseTypeName(exerciseType: Int): String =
        EXERCISE_TYPE_NAMES[exerciseType] ?: "EXERCISE_TYPE_$exerciseType"

    // -----------------------------------------------------------------------
    // Weight and body fat
    // -----------------------------------------------------------------------

    private suspend fun bodySection(window: Window, has: Set<String>): JSObject {
        var complete = true
        val samples = ArrayList<Pair<Instant, JSObject>>()

        if (HealthPermissions.WEIGHT in has) {
            val read = readAll(WeightRecord::class, window.range, newestFirst = true, limit = MAX_BODY_SAMPLES) {
                it.time in window
            }
            if (!read.complete) complete = false
            for (record in read.records) {
                val item = bodySample(record.metadata, "weight", record.time, record.zoneOffset, record.weight.inKilograms, 3)
                if (item != null) samples.add(record.time to item)
            }
        }
        if (HealthPermissions.BODY_FAT in has) {
            val read = readAll(BodyFatRecord::class, window.range, newestFirst = true, limit = MAX_BODY_SAMPLES) {
                it.time in window
            }
            if (!read.complete) complete = false
            for (record in read.records) {
                val item = bodySample(record.metadata, "body_fat", record.time, record.zoneOffset, record.percentage.value, 2)
                if (item != null) samples.add(record.time to item)
            }
        }

        samples.sortByDescending { it.first }
        if (samples.size > MAX_BODY_SAMPLES) complete = false
        val list = JSArray()
        for ((_, item) in samples.take(MAX_BODY_SAMPLES)) list.put(item)
        return JSObject().put("complete", complete).put("samples", list)
    }

    private fun bodySample(
        metadata: Metadata,
        kind: String,
        time: Instant,
        offset: ZoneOffset?,
        value: Double,
        decimals: Int,
    ): JSObject? {
        if (!value.isFinite()) return null
        val item = recordJson(metadata).put("kind", kind).put("at", iso(time))
        offset?.let { item.put("offsetMin", offsetMinutes(it)) }
        item.put("value", rounded(value, decimals))
        putLastModified(item, metadata)
        return item
    }

    // -----------------------------------------------------------------------
    // Paging
    // -----------------------------------------------------------------------

    /**
     * Reads `type` page by page and keeps the records `keep` accepts. Stops
     * early once there are more than `limit` of them: the caller keeps `limit`
     * and reports the section as cut. A failed page ends the read with
     * `complete = false` and the records read until then.
     */
    private suspend fun <T : Record> readAll(
        type: KClass<T>,
        range: TimeRangeFilter,
        newestFirst: Boolean = false,
        limit: Int = Int.MAX_VALUE,
        keep: (T) -> Boolean = { true },
    ): Read<T> {
        val records = ArrayList<T>()
        try {
            var pageToken: String? = null
            repeat(MAX_PAGES) {
                val response = client.readRecords(
                    ReadRecordsRequest(
                        recordType = type,
                        timeRangeFilter = range,
                        ascendingOrder = !newestFirst,
                        pageSize = PAGE_SIZE,
                        pageToken = pageToken,
                    )
                )
                for (record in response.records) if (keep(record)) records.add(record)
                pageToken = response.pageToken
                // The last page has no token: null on Android 14+, an empty string on Android 12-13.
                if (pageToken.isNullOrEmpty() || records.size > limit) return Read(records, complete = true)
            }
            Log.w(TAG, "Reading ${type.simpleName} stopped after $MAX_PAGES pages")
            return Read(records, complete = false)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            logFailure(type.simpleName ?: "records", e)
            return Read(records, complete = false)
        }
    }

    private fun logFailure(what: String, e: Exception) {
        // Class and message of the error only: never a reading.
        Log.w(TAG, "Reading $what failed: ${e.javaClass.simpleName}: ${e.message}")
    }

    // -----------------------------------------------------------------------
    // Shapes
    // -----------------------------------------------------------------------

    /** What a paged read returned; `complete` is false when a page failed. */
    private class Read<T>(val records: List<T>, val complete: Boolean)

    private class DayValues {
        var steps: Long? = null
        var distanceM: Double? = null
        var totalKcal: Double? = null
        var activeKcal: Double? = null
        var restingHr: Long? = null
        var hrvMs: Double? = null
    }

    /** `[start of from, start of the day after to)` in `zone`. */
    private class Window(val from: LocalDate, val to: LocalDate, val zone: ZoneId) {
        val start: Instant = from.atStartOfDay(zone).toInstant()
        val endExclusive: Instant = to.plusDays(1).atStartOfDay(zone).toInstant()
        val range: TimeRangeFilter = TimeRangeFilter.between(start, endExclusive)

        operator fun contains(instant: Instant): Boolean = !instant.isBefore(start) && instant.isBefore(endExclusive)

        fun dayOf(instant: Instant): LocalDate = instant.atZone(zone).toLocalDate()
    }

    private fun recordJson(metadata: Metadata): JSObject =
        JSObject().put("id", metadata.id).put("origin", metadata.dataOrigin.packageName.take(MAX_ORIGIN_LENGTH))

    private fun putLastModified(item: JSObject, metadata: Metadata) {
        // A record that was never given the time carries the epoch, which the server would refuse.
        if (metadata.lastModifiedTime.isAfter(Instant.EPOCH)) item.put("lastModifiedAt", iso(metadata.lastModifiedTime))
    }

    private fun putNumber(item: JSObject, key: String, value: Double?, decimals: Int) {
        if (value != null && value.isFinite()) item.put(key, rounded(value, decimals))
    }

    private fun lengthOf(session: SleepSessionRecord): Duration = Duration.between(session.startTime, session.endTime)

    companion object {
        private const val TAG = "HealthConnect"

        // The limits below mirror INGEST_LIMITS and VALUE_BOUNDS in the backend's src/lib/health/types.ts
        // and the string lengths of src/lib/health/schemas.ts.
        const val MAX_WINDOW_DAYS = 31
        private const val MAX_SLEEP_SESSIONS = 100
        private const val MAX_SLEEP_STAGES = 400
        private const val MAX_WORKOUTS = 200
        private const val MAX_BODY_SAMPLES = 500
        private const val MAX_TITLE_LENGTH = 120
        private const val MAX_ORIGIN_LENGTH = 200
        /** The longest night the server accepts. */
        private val MAX_SLEEP_LENGTH: Duration = Duration.ofHours(36)

        /** Sessions of one read that get their distance and calories looked up. */
        private const val MAX_WORKOUT_DETAILS = 50
        private const val PAGE_SIZE = 1000
        /** A read that is still not done after this many pages is given up as incomplete. */
        private const val MAX_PAGES = 200

        private val DAILY_PERMISSIONS = listOf(
            HealthPermissions.STEPS,
            HealthPermissions.DISTANCE,
            HealthPermissions.TOTAL_CALORIES,
            HealthPermissions.ACTIVE_CALORIES,
            HealthPermissions.RESTING_HEART_RATE,
            HealthPermissions.HEART_RATE_VARIABILITY,
        )

        /** `EXERCISE_TYPE_*` constant names by value, read off the library so the list cannot go stale. */
        private val EXERCISE_TYPE_NAMES: Map<Int, String> by lazy {
            try {
                ExerciseSessionRecord::class.java.fields
                    .filter {
                        Modifier.isStatic(it.modifiers) && it.type == Int::class.javaPrimitiveType &&
                            it.name.startsWith("EXERCISE_TYPE_")
                    }
                    .associate { it.getInt(null) to it.name }
            } catch (e: ReflectiveOperationException) {
                emptyMap()
            }
        }

        /** ISO 8601 in UTC with `Z`, to the millisecond. */
        private fun iso(instant: Instant): String = instant.truncatedTo(ChronoUnit.MILLIS).toString()

        private fun offsetMinutes(offset: ZoneOffset): Int = offset.totalSeconds / 60

        private fun rounded(value: Double, decimals: Int): Double {
            var factor = 1.0
            repeat(decimals) { factor *= 10 }
            return (value * factor).roundToLong() / factor
        }

        /** At most `max` UTF-16 units, without cutting a surrogate pair in half. */
        private fun clip(text: String, max: Int): String {
            if (text.length <= max) return text
            val end = if (Character.isHighSurrogate(text[max - 1])) max - 1 else max
            return text.substring(0, end)
        }
    }
}
