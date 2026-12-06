import { InboxItem, Meeting, PlannedPeriod, WeekDayKey } from '../types/weekflow';

export const DAY_KEYS: WeekDayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const WEEK_ORDER_KEYS: WeekDayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const DAY_SHORT_RU = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
export const DAY_FULL_RU: Record<WeekDayKey, string> = {
  mon: 'Понедельник',
  tue: 'Вторник',
  wed: 'Среда',
  thu: 'Четверг',
  fri: 'Пятница',
  sat: 'Суббота',
  sun: 'Воскресенье',
};
export const DAY_SHORT_BY_KEY: Record<WeekDayKey, string> = {
  mon: 'Пн',
  tue: 'Вт',
  wed: 'Ср',
  thu: 'Чт',
  fri: 'Пт',
  sat: 'Сб',
  sun: 'Вс',
};
export const MONTHS_SHORT_RU = [
  'янв', 'фев', 'мар', 'апр', 'май', 'июн',
  'июл', 'авг', 'сен', 'окт', 'ноя', 'дек',
];
export const MONTHS_GENITIVE_RU = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

export interface CalendarWeekDay {
  key: WeekDayKey;
  short: string;
  label: string;
  dateLabel: string;
  isoDate: string;
}

export function toIsoDateFromDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function parseIsoToDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  return new Date(y, m - 1, d);
}

export function getTodayIso(now = new Date()): string {
  return toIsoDateFromDate(now);
}

export function getTodayKey(now = new Date()): WeekDayKey {
  return DAY_KEYS[now.getDay()];
}

export function formatTodayHeaderRu(now = new Date()): string {
  const key = getTodayKey(now);
  return `${DAY_FULL_RU[key]}, ${now.getDate()} ${MONTHS_GENITIVE_RU[now.getMonth()]}`;
}

export function formatTodayShortRu(now = new Date()): string {
  return `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`;
}

export function formatNowTimestampRu(now = new Date()): string {
  return `${formatTodayShortRu(now)} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function getDateOffsetIso(daysOffset: number, baseIso?: string): string {
  const d = baseIso ? parseIsoToDate(baseIso) : new Date();
  d.setDate(d.getDate() + daysOffset);
  return toIsoDateFromDate(d);
}

/**
 * Builds the Mon–Sun (Пн–Вс) calendar week containing baseDate.
 */
export function getCalendarWeekDays(baseDate = new Date()): CalendarWeekDay[] {
  const dayOfWeek = baseDate.getDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = (dayOfWeek + 6) % 7;
  const monday = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - diffToMonday);

  return WEEK_ORDER_KEYS.map((key, idx) => {
    const dt = new Date(monday);
    dt.setDate(monday.getDate() + idx);
    return {
      key,
      short: DAY_SHORT_BY_KEY[key],
      label: DAY_FULL_RU[key],
      dateLabel: `${dt.getDate()} ${MONTHS_SHORT_RU[dt.getMonth()]}`,
      isoDate: toIsoDateFromDate(dt),
    };
  });
}

export function getCalendarWeekDaysForOffset(weekOffset: number, baseDate = new Date()): CalendarWeekDay[] {
  const shifted = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + weekOffset * 7);
  return getCalendarWeekDays(shifted);
}

export function getCalendarWeekLabel(weekDays: CalendarWeekDay[]): string {
  if (weekDays.length === 0) return '';
  const first = weekDays[0];
  const last = weekDays[weekDays.length - 1];
  const year = last.isoDate.slice(0, 4);
  return `${first.dateLabel} — ${last.dateLabel} ${year}`;
}

/**
 * Extracts normalized YYYY-MM-DD from a meeting's dateLabel or external data
 */
export function getMeetingDateString(meeting: Pick<Meeting, 'dateLabel' | 'dayKey'>): string {
  if (!meeting || !meeting.dateLabel) return '';

  const iso = meeting.dateLabel.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const ru = meeting.dateLabel.match(/\b(\d{2})\.(\d{2})\.(\d{4})\b/);
  if (ru) return `${ru[3]}-${ru[2]}-${ru[1]}`;

  const monthIdx = MONTHS_SHORT_RU.findIndex((m) =>
    new RegExp(`\\b\\d{1,2}\\s+${m}`, 'i').test(meeting.dateLabel)
  );
  if (monthIdx >= 0) {
    const dayMatch = meeting.dateLabel.match(
      new RegExp(`(\\d{1,2})\\s+${MONTHS_SHORT_RU[monthIdx]}`, 'i')
    );
    if (dayMatch) {
      const yearMatch = meeting.dateLabel.match(/\b(20\d{2})\b/);
      const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
      return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${dayMatch[1].padStart(2, '0')}`;
    }
  }

  return '';
}

export function normalizeRuDateToIso(dateStr: string | undefined): string {
  if (!dateStr) return '';
  const iso = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return dateStr;
  const ru = dateStr.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (ru) return `${ru[3]}-${ru[2]}-${ru[1]}`;
  return '';
}

/**
 * Formats a clean dateLabel with ISO date and Russian day label:
 * Example: "2026-12-05 · Сб, 5 дек" (length 23 chars, <= 40 chars limit)
 */
export function formatMeetingDateLabel(year: number, monthIndex: number, day: number, dayIdx: number): string {
  const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const ruDay = DAY_SHORT_RU[dayIdx] || '';
  const ruMonth = MONTHS_SHORT_RU[monthIndex] || '';
  return `${iso} · ${ruDay}, ${day} ${ruMonth}`.slice(0, 40);
}

export function formatMeetingDateLabelFromIso(iso: string): { dateLabel: string; dayKey: WeekDayKey } {
  const dt = parseIsoToDate(iso);
  const dayKey = DAY_KEYS[dt.getDay()];
  const dateLabel = formatMeetingDateLabel(dt.getFullYear(), dt.getMonth(), dt.getDate(), dt.getDay());
  return { dateLabel, dayKey };
}

/**
 * Filters meetings to only new / upcoming events up to 7 days ahead.
 * Removes past meetings and events beyond 7 days.
 */
export function filterUpcomingWeekMeetings(meetings: Meeting[], todayIso = getTodayIso()): Meeting[] {
  const maxIso = getDateOffsetIso(7, todayIso);

  return meetings.filter((m) => {
    const d = getMeetingDateString(m);
    if (!d) {
      return m.source !== 'google_calendar';
    }
    return d >= todayIso && d <= maxIso;
  });
}

/**
 * Returns meetings strictly for today (1 day only).
 */
export function getMeetingsForToday(
  meetings: Meeting[],
  todayIso = getTodayIso(),
  todayKey = getTodayKey()
): Meeting[] {
  return meetings.filter((m) => {
    const d = getMeetingDateString(m);
    if (d) {
      return d === todayIso;
    }
    return m.source !== 'google_calendar' && m.dayKey === todayKey;
  });
}

/**
 * Returns meetings matching a specific day in the current Mon–Sun week,
 * respecting date boundaries for external calendar events (no old past events).
 */
export function getMeetingsForWeekDay(
  meetings: Meeting[],
  day: CalendarWeekDay,
  todayIso = getTodayIso()
): Meeting[] {
  const maxIso = getDateOffsetIso(7, todayIso);
  return meetings.filter((m) => {
    const d = getMeetingDateString(m);
    if (d) {
      if (m.source === 'google_calendar' && (d < todayIso || d > maxIso)) {
        return false;
      }
      return d === day.isoDate;
    }
    return m.source !== 'google_calendar' && m.dayKey === day.key;
  });
}

/**
 * Returns upcoming Google Calendar / dated meetings that fall AFTER Sunday of the
 * current Mon–Sun week, up to +7 days ahead from today.
 */
export function getNextWeekHorizonMeetings(
  meetings: Meeting[],
  weekEndIso: string,
  todayIso = getTodayIso()
): Meeting[] {
  const maxIso = getDateOffsetIso(7, todayIso);
  return meetings.filter((m) => {
    const d = getMeetingDateString(m);
    if (!d) return false;
    return d > weekEndIso && d >= todayIso && d <= maxIso;
  });
}

/**
 * Returns dynamic calendar day options corresponding to the selected PlannedPeriod.
 * - 'today': only today's weekday + date
 * - 'this_week': current Mon–Sun week with real dates
 * - 'next_week': next Mon–Sun week with real dates
 * - 'unscheduled': empty list
 */
export function getDynamicDayOptionsForPeriod(
  period: PlannedPeriod,
  baseDate = new Date()
): CalendarWeekDay[] {
  if (period === 'unscheduled') return [];
  if (period === 'today') {
    const todayKey = getTodayKey(baseDate);
    return getCalendarWeekDaysForOffset(0, baseDate).filter((d) => d.key === todayKey);
  }
  if (period === 'next_week') {
    return getCalendarWeekDaysForOffset(1, baseDate);
  }
  return getCalendarWeekDaysForOffset(0, baseDate);
}

/**
 * Formats a dynamic human-readable summary of a task's planned period and day.
 */
export function formatPlannedScheduleSummary(
  period: PlannedPeriod,
  dayKey?: WeekDayKey,
  baseDate = new Date()
): string {
  if (period === 'today') {
    const todayDay = getDynamicDayOptionsForPeriod('today', baseDate)[0];
    return todayDay ? `Сегодня (${todayDay.label}, ${todayDay.dateLabel})` : 'Сегодня';
  }
  if (period === 'unscheduled') {
    return 'Без точного дня';
  }
  const weekPrefix = period === 'next_week' ? 'След. неделя' : 'Эта неделя';
  if (!dayKey) {
    return `${weekPrefix} · без точного дня`;
  }
  const days = getDynamicDayOptionsForPeriod(period, baseDate);
  const found = days.find((d) => d.key === dayKey);
  return found ? `${weekPrefix} · ${found.label} (${found.dateLabel})` : weekPrefix;
}

/**
 * Parses DD.MM.YYYY, DD.MM.YYYY HH:mm, YYYY-MM-DD, or ISO date strings into epoch ms.
 */
export function parseDateToTimestamp(dateStr: string | undefined): number {
  if (!dateStr) return 0;
  const trimmed = dateStr.trim();
  if (!trimmed) return 0;

  const ru = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}):(\d{2}))?/);
  if (ru) {
    const year = Number(ru[3]);
    const month = Number(ru[2]) - 1;
    const day = Number(ru[1]);
    const hour = ru[4] ? Number(ru[4]) : 0;
    const min = ru[5] ? Number(ru[5]) : 0;
    return new Date(year, month, day, hour, min).getTime();
  }

  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])).getTime();
  }

  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function sortInboxItemsByDate(
  items: InboxItem[],
  direction: 'desc' | 'asc' = 'desc'
): InboxItem[] {
  return [...items].sort((a, b) => {
    const ta = parseDateToTimestamp(a.createdAt);
    const tb = parseDateToTimestamp(b.createdAt);
    if (ta === tb) return 0;
    if (direction === 'desc') {
      return tb - ta;
    }
    if (ta === 0) return 1;
    if (tb === 0) return -1;
    return ta - tb;
  });
}
