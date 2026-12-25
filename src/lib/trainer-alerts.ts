import { connectToDatabase } from '@/lib/mongodb';
import { notifyUser } from '@/lib/friends';
import { CyclingSession } from '@/models/CyclingSession';
import { PushupSession } from '@/models/PushupSession';
import { RunningSession } from '@/models/RunningSession';
import { StravaActivity } from '@/models/StravaActivity';
import { User } from '@/models/User';
import { WorkoutLog } from '@/models/WorkoutLog';

/**
 * What a trainer hears about without opening the panel: an athlete who stopped
 * training for a week, and an athlete's new personal records.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const IDLE_AFTER_DAYS = 7;
/** Longer breaks are old news — also keeps the first run from reporting every dormant account. */
const IDLE_UNTIL_DAYS = 14;

const TICK_MS = 60 * 60 * 1000;
const FIRST_HOUR = 9;
const LAST_HOUR = 20;

const panelLink = (athleteId: string) => `/athlete/trainer-panel/${athleteId}`;

/** Trainers are messaged between 9:00 and 20:00 Polish time. */
export function isAlertHour(now: Date): boolean {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: 'numeric', hourCycle: 'h23' }).format(now));
  return hour >= FIRST_HOUR && hour < LAST_HOUR;
}

/** Whole days of the break when it is worth an alert, otherwise `null`. */
export function idleDays(lastActivity: Date, now: Date): number | null {
  const days = Math.floor((now.getTime() - lastActivity.getTime()) / DAY_MS);
  return days >= IDLE_AFTER_DAYS && days < IDLE_UNTIL_DAYS ? days : null;
}

/** The latest activity of each athlete within the window that matters here. */
async function lastActivities(athleteIds: string[], now: Date): Promise<Map<string, Date>> {
  const since = new Date(now.getTime() - IDLE_UNTIL_DAYS * DAY_MS);
  const latest = (owner: string, date: string, filter: Record<string, unknown> = {}) => [
    { $match: { [owner]: { $in: athleteIds }, [date]: { $gte: since }, ...filter } },
    { $group: { _id: `$${owner}`, last: { $max: `$${date}` } } },
  ];
  type Row = { _id: string; last: Date };
  const rows = (
    await Promise.all([
      WorkoutLog.aggregate<Row>(latest('athleteId', 'endTime', { status: 'completed' })),
      RunningSession.aggregate<Row>(latest('ownerId', 'date')),
      CyclingSession.aggregate<Row>(latest('ownerId', 'date')),
      PushupSession.aggregate<Row>(latest('ownerId', 'date')),
      StravaActivity.aggregate<Row>(latest('ownerId', 'date')),
    ])
  ).flat();

  const result = new Map<string, Date>();
  for (const { _id, last } of rows) {
    const known = result.get(_id);
    if (!known || last > known) result.set(_id, last);
  }
  return result;
}

/** Tells trainers about athletes idle for a week. Once per break. Returns how many alerts went out. */
export async function sendIdleAthleteAlerts(now: Date = new Date()): Promise<number> {
  await connectToDatabase();

  const athletes = await User.find({ role: 'athlete', trainerId: { $nin: [null, ''] } })
    .select('name trainerId')
    .lean();
  if (athletes.length === 0) return 0;
  const last = await lastActivities(athletes.map(athlete => String(athlete._id)), now);

  let sent = 0;
  for (const athlete of athletes) {
    const id = String(athlete._id);
    const lastActivity = last.get(id);
    const days = lastActivity ? idleDays(lastActivity, now) : null;
    if (!lastActivity || days === null || !athlete.trainerId) continue;

    // Claimed atomically, so a restart or a second server never repeats the alert for the same break.
    const claimed = await User.updateOne(
      { _id: athlete._id, trainerId: athlete.trainerId, idleAlertedFor: { $not: { $gte: lastActivity } } },
      { $set: { idleAlertedFor: lastActivity } }
    );
    if (claimed.modifiedCount === 0) continue;

    await notifyUser(
      athlete.trainerId,
      'Podopieczny przestał trenować',
      `${athlete.name}: ${days} dni bez treningu. Może warto się odezwać?`,
      panelLink(id),
      { push: true, actorId: id }
    );
    sent += 1;
  }
  return sent;
}

/** Tells the athlete's trainer about records from a finished workout, unless the trainer closed it themselves. */
export async function notifyTrainerOfRecords(
  athleteId: string,
  records: { exerciseName: string }[],
  actorId?: string
): Promise<void> {
  if (records.length === 0) return;
  try {
    const athlete = await User.findById(athleteId).select('name trainerId').lean();
    if (!athlete?.trainerId || athlete.trainerId === actorId) return;
    const names = records.slice(0, 3).map(record => record.exerciseName).join(', ');
    const more = records.length > 3 ? ` i ${records.length - 3} więcej` : '';
    await notifyUser(
      athlete.trainerId,
      records.length === 1 ? 'Rekord podopiecznego' : 'Rekordy podopiecznego',
      `${athlete.name}: ${names}${more}`,
      panelLink(athleteId),
      { push: true, actorId: athleteId }
    );
  } catch (error) {
    console.error('Failed to notify the trainer about records:', error);
  }
}

function schedulerEnabled(): boolean {
  // Off outside production by default: a local server usually points at the shared database.
  const flag = process.env.TRAINER_ALERTS_SCHEDULER;
  if (flag === '1' || flag === 'true') return true;
  if (flag === '0' || flag === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

const globalState = globalThis as typeof globalThis & { __trainerAlertsTimer?: ReturnType<typeof setInterval> };

/** Starts the hourly check in this server process. Safe to call repeatedly. */
export function startTrainerAlertsScheduler(): void {
  if (globalState.__trainerAlertsTimer || !schedulerEnabled()) return;

  let running = false;
  const tick = async () => {
    if (running || !isAlertHour(new Date())) return;
    running = true;
    try {
      await sendIdleAthleteAlerts();
    } catch (error) {
      console.error('Trainer alerts job failed:', error);
    } finally {
      running = false;
    }
  };

  globalState.__trainerAlertsTimer = setInterval(tick, TICK_MS);
  // Never keep the process alive just for this timer.
  globalState.__trainerAlertsTimer.unref?.();
}
