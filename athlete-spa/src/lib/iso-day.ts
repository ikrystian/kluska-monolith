/** Calendar days as YYYY-MM-DD in the phone's own timezone. */

const toISO = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** A date in the device's local timezone as YYYY-MM-DD (today by default). */
export function todayISO(offsetDays = 0, now: Date = new Date()): string {
    return toISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays));
}

/** `date` (YYYY-MM-DD) moved by a number of days. */
export function shiftISO(date: string, days: number): string {
    const [year, month, day] = date.split('-').map(Number);
    return toISO(new Date(year, month - 1, day + days));
}

/** The Monday-to-Sunday week containing `date`, as seven YYYY-MM-DD strings. */
export function weekOf(date: string): string[] {
    const [year, month, day] = date.split('-').map(Number);
    const weekday = (new Date(year, month - 1, day).getDay() + 6) % 7; // Monday = 0
    return Array.from({ length: 7 }, (_, index) => shiftISO(date, index - weekday));
}
