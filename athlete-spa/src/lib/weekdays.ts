import { t } from '@/i18n';

/** The one set of weekday abbreviations, Monday first; date-fns' Polish ones ("nie" for Sunday) read oddly on their own. */
export const WEEKDAYS_SHORT = [t('pn'), t('wt'), t('śr'), t('czw'), t('pt'), t('sob'), t('nd')];

/** Abbreviation of the weekday `date` falls on. */
export const weekdayLabel = (date: Date) => WEEKDAYS_SHORT[(date.getDay() + 6) % 7];
