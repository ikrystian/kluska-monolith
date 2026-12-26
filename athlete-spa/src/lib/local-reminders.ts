import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { isWeeklySummaryEnabled, isWorkoutRemindersEnabled } from '@/lib/app-permissions';
import { planWaterReminders } from '@/lib/hydration';
import { getWaterReminderSettings } from '@/lib/hydration-reminders';
import { getPushupSettings } from '@/lib/pushups/settings';
import { localeTag, t } from '@/i18n';

/**
 * Przypomnienia planowane lokalnie na telefonie (bez backendu): przed
 * zaplanowanymi treningami oraz cotygodniowe podsumowanie. Za każdym razem
 * kasujemy poprzedni zestaw i planujemy od nowa, więc zmiana w kalendarzu albo
 * w ustawieniach od razu przesuwa powiadomienia. W przeglądarce nic nie robi.
 */

/** Stałe identyfikatory — kolejny `schedule` z tym samym id zastępuje poprzedni. */
const WORKOUT_IDS = [7201, 7202, 7203, 7204, 7205];
const WEEKLY_SUMMARY_ID = 7301;
/** Trener pompek: jedno powtarzalne przypomnienie na każdy wybrany dzień tygodnia (pn = 7401 … nd = 7407). */
const PUSHUP_IDS = [7401, 7402, 7403, 7404, 7405, 7406, 7407];
/**
 * Nawodnienie: konkretne terminy na kilka dni w przód (7501…7560), a nie powtarzalne
 * co dzień — inaczej nie dałoby się ich pominąć w dniu, w którym cel jest już osiągnięty.
 */
const WATER_IDS = Array.from({ length: 60 }, (_, index) => 7501 + index);
const CHANNEL_ID = 'reminders';
const HOUR_MS = 3_600_000;

export interface WorkoutReminderInput {
  title: string;
  /** Epoch ms zaplanowanego startu. */
  at: number;
  /** Ekran otwierany po stuknięciu w powiadomienie. */
  openPath: string;
}

export interface WorkoutReminder {
  id: number;
  title: string;
  body: string;
  at: Date;
  url: string;
}

/** Ostatnio widziany plan — przełącznik w ustawieniach planuje z niego bez ponownego pobierania. */
let lastWorkouts: WorkoutReminderInput[] = [];

export function isLocalRemindersSupported(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('LocalNotifications');
}

/**
 * Czysta część: kiedy przypomnieć o każdym treningu. Trening z godziną —
 * godzinę wcześniej; wpis na cały dzień (północ) — o 9:00 tego dnia.
 */
export function buildWorkoutReminders(workouts: WorkoutReminderInput[], now: Date = new Date()): WorkoutReminder[] {
  const reminders: WorkoutReminder[] = [];
  for (const workout of [...workouts].sort((a, b) => a.at - b.at)) {
    if (reminders.length >= WORKOUT_IDS.length) break;
    const start = new Date(workout.at);
    const allDay = start.getHours() === 0 && start.getMinutes() === 0;
    const at = allDay ? new Date(start.getFullYear(), start.getMonth(), start.getDate(), 9) : new Date(workout.at - HOUR_MS);
    if (at.getTime() <= now.getTime()) continue;
    const time = start.toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' });
    reminders.push({
      id: WORKOUT_IDS[reminders.length],
      title: allDay ? t('Dziś trening') : t('Trening o {time}', { time }),
      body: t('{title} czeka w planie. Powodzenia!', { title: workout.title }),
      at,
      url: workout.openPath,
    });
  }
  return reminders;
}

async function cancel(ids: number[]): Promise<void> {
  await LocalNotifications.cancel({ notifications: ids.map(id => ({ id })) });
}

/** Zgoda systemowa + kanał; pytamy dopiero, gdy jest co zaplanować. */
async function ensureReady(): Promise<boolean> {
  let permission = await LocalNotifications.checkPermissions();
  if (permission.display === 'prompt' || permission.display === 'prompt-with-rationale') {
    permission = await LocalNotifications.requestPermissions();
  }
  if (permission.display !== 'granted') return false;

  if (Capacitor.getPlatform() === 'android') {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: t('Przypomnienia'),
      description: t('Zaplanowane treningi i tygodniowe podsumowanie'),
      importance: 4,
    });
  }
  return true;
}

export async function scheduleWorkoutReminders(workouts: WorkoutReminderInput[]): Promise<void> {
  lastWorkouts = workouts;
  if (!isLocalRemindersSupported()) return;
  try {
    await cancel(WORKOUT_IDS);
    if (!isWorkoutRemindersEnabled()) return;

    const reminders = buildWorkoutReminders(workouts);
    if (reminders.length === 0 || !(await ensureReady())) return;

    await LocalNotifications.schedule({
      notifications: reminders.map(reminder => ({
        id: reminder.id,
        title: reminder.title,
        body: reminder.body,
        channelId: CHANNEL_ID,
        schedule: { at: reminder.at, allowWhileIdle: true },
        extra: { url: reminder.url },
      })),
    });
  } catch (error) {
    console.warn('Workout reminders unavailable:', error);
  }
}

/** Co niedzielę o 18:00 — zaproszenie do obejrzenia podsumowania tygodnia. */
export async function syncWeeklySummaryReminder(): Promise<void> {
  if (!isLocalRemindersSupported()) return;
  try {
    await cancel([WEEKLY_SUMMARY_ID]);
    if (!isWeeklySummaryEnabled() || !(await ensureReady())) return;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: WEEKLY_SUMMARY_ID,
          title: t('Twój tydzień w liczbach'),
          body: t('Sprawdź, ile treningów i kilometrów udało się zebrać w tym tygodniu.'),
          channelId: CHANNEL_ID,
          // Wtyczka liczy dni tygodnia od niedzieli = 1.
          schedule: { on: { weekday: 1, hour: 18, minute: 0 }, allowWhileIdle: true },
          extra: { url: '/athlete/recap' },
        },
      ],
    });
  } catch (error) {
    console.warn('Weekly summary reminder unavailable:', error);
  }
}

/**
 * Trener pompek: co tydzień w wybrane dni o wybranej godzinie. Ustawienia
 * leżą na urządzeniu (lib/pushups/settings.ts), więc wystarczy je odczytać.
 */
export async function syncPushupReminders(): Promise<boolean> {
  if (!isLocalRemindersSupported()) return false;
  try {
    await cancel(PUSHUP_IDS);
    const { reminders } = getPushupSettings();
    if (!reminders.enabled || reminders.weekdays.length === 0) return true;
    if (!(await ensureReady())) return false;

    await LocalNotifications.schedule({
      notifications: reminders.weekdays.map(isoDay => ({
        id: PUSHUP_IDS[isoDay - 1],
        title: t('Czas na pompki'),
        body: t('Dzisiejszy trening z planu czeka. Kilka minut i gotowe!'),
        channelId: CHANNEL_ID,
        // Wtyczka liczy dni od niedzieli = 1, a ustawienia od poniedziałku = 1.
        schedule: { on: { weekday: (isoDay % 7) + 1, hour: reminders.hour, minute: reminders.minute }, allowWhileIdle: true },
        extra: { url: '/athlete/pushups' },
      })),
    });
    return true;
  } catch (error) {
    console.warn('Push-up reminders unavailable:', error);
    return false;
  }
}

let waterSync: Promise<unknown> = Promise.resolve();

/**
 * Nawodnienie: planuje przypomnienia od nowa po każdym napoju, zmianie ustawień
 * i otwarciu aplikacji. Wywołania czekają na siebie, żeby kasowanie jednego nie
 * trafiło w środek planowania drugiego.
 */
export function syncWaterReminders(today: { goalMet: boolean; lastDrinkAt?: string }): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    if (!isLocalRemindersSupported()) return false;
    try {
      await cancel(WATER_IDS);
      const settings = getWaterReminderSettings();
      if (!settings.enabled) return true;
      if (!(await ensureReady())) return false;

      const bodies = [
        t('Czas na kilka łyków wody.'),
        t('Szklanka wody i dalej do przodu.'),
        t('Masz wodę pod ręką? To dobry moment.'),
      ];
      const plan = planWaterReminders(settings, today, WATER_IDS.length);
      if (plan.length === 0) return true;
      await LocalNotifications.schedule({
        notifications: plan.map((at, index) => ({
          id: WATER_IDS[index],
          title: t('Nawodnienie'),
          body: bodies[index % bodies.length],
          channelId: CHANNEL_ID,
          schedule: { at, allowWhileIdle: true },
          extra: { url: '/athlete/hydration' },
        })),
      });
      return true;
    } catch (error) {
      console.warn('Hydration reminders unavailable:', error);
      return false;
    }
  };
  const result = waterSync.then(run);
  waterSync = result;
  return result;
}

/** Po zmianie przełączników w ustawieniach. */
export function resyncLocalReminders(): void {
  void scheduleWorkoutReminders(lastWorkouts);
  void syncWeeklySummaryReminder();
}

/** Przy wylogowaniu — przypomnienia należą do konta, które je zaplanowało. */
export async function cancelLocalReminders(): Promise<void> {
  lastWorkouts = [];
  if (!isLocalRemindersSupported()) return;
  try {
    await cancel([...WORKOUT_IDS, WEEKLY_SUMMARY_ID, ...PUSHUP_IDS, ...WATER_IDS]);
  } catch (error) {
    console.warn('Cancelling reminders failed:', error);
  }
}
