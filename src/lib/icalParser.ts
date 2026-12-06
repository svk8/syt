import { Meeting } from '../types/weekflow';
import {
  DAY_KEYS,
  filterUpcomingWeekMeetings,
  formatMeetingDateLabel,
  getTodayIso,
} from './dateUtils';
import { clampStr, FIELD_LIMITS } from './firestoreValidation';

export interface ParsedICalResult {
  meetings: Meeting[];
  totalEventsInFeed: number;
}

interface RawVEvent {
  uid?: string;
  summary?: string;
  description?: string;
  location?: string;
  conferenceUrl?: string;
  dtstart?: string;
  dtend?: string;
  status?: string;
  rrule?: string;
}

const CALL_HOST_HINTS = [
  'meet.google.com',
  'zoom.us',
  'teams.microsoft.com',
  'teams.live.com',
  'telemost.yandex',
  'webex.com',
  'jitsi',
  'meet.jit.si',
  'discord.gg',
  'salutejazz',
  'ktalk.ru',
  'talk.kontur.ru',
];

export function isSafeHttpUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[>\)\],;"']+$/g, '');
  if (!cleaned) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function extractSafeMeetingUrl(params: {
  conferenceUrl?: string;
  location?: string;
  description?: string;
}): string | undefined {
  const candidates: string[] = [];
  const collectMatches = (text?: string) => {
    if (!text) return;
    const matches = text.match(/https?:\/\/[^\s<>"']+/gi) || [];
    for (const m of matches) {
      const safe = isSafeHttpUrl(m);
      if (safe && !candidates.includes(safe)) {
        candidates.push(safe);
      }
    }
  };

  collectMatches(params.conferenceUrl);
  collectMatches(params.location);
  collectMatches(params.description);

  if (candidates.length === 0) return undefined;

  const preferred = candidates.find((u) => {
    const lower = u.toLowerCase();
    return CALL_HOST_HINTS.some((hint) => lower.includes(hint));
  });

  return clampStr(preferred ?? candidates[0], 500);
}

const MAX_IMPORTED_MEETINGS = 100;

function unescapeICalText(value: string, preserveNewlines: boolean): string {
  return value
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\n/gi, preserveNewlines ? '\n' : ' ')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseICalDate(raw: string): {
  date: Date;
  hasTime: boolean;
  year: number;
  monthIndex: number;
  day: number;
  hour: number;
  minute: number;
} | null {
  const match = raw.match(
    /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/
  );
  if (!match) return null;

  const year = parseInt(match[1], 10);
  const monthIndex = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  const hasTime = Boolean(match[4]);
  const hour = match[4] ? parseInt(match[4], 10) : 10;
  const minute = match[5] ? parseInt(match[5], 10) : 0;
  const isUtc = match[7] === 'Z';

  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) {
    return null;
  }

  const dt = isUtc
    ? new Date(Date.UTC(year, monthIndex, day, hour, minute, 0))
    : new Date(year, monthIndex, day, hour, minute, 0);

  if (Number.isNaN(dt.getTime())) return null;

  return {
    date: dt,
    hasTime,
    year: dt.getFullYear(),
    monthIndex: dt.getMonth(),
    day: dt.getDate(),
    hour: hasTime ? dt.getHours() : 10,
    minute: hasTime ? dt.getMinutes() : 0,
  };
}

function parseRRuleUntil(rrule: string): Date | null {
  const untilMatch = rrule.match(/UNTIL=([^;]+)/i);
  if (!untilMatch) return null;
  const parsed = parseICalDate(untilMatch[1].trim());
  return parsed ? parsed.date : null;
}

function parseRRuleFreq(rrule: string): 'DAILY' | 'WEEKLY' | null {
  const freqMatch = rrule.match(/FREQ=(DAILY|WEEKLY)/i);
  if (!freqMatch) return null;
  return freqMatch[1].toUpperCase() as 'DAILY' | 'WEEKLY';
}

function parseIsoToLocalMidnight(iso: string): Date {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function toIsoDate(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function parseICalToMeetings(
  icalText: string,
  options?: { todayIso?: string }
): ParsedICalResult {
  const todayIso = options?.todayIso ?? getTodayIso();
  const windowStart = parseIsoToLocalMidnight(todayIso);
  const windowEnd = new Date(windowStart);
  windowEnd.setDate(windowEnd.getDate() + 7);
  windowEnd.setHours(23, 59, 59, 999);

  // Unfold folded lines in iCalendar format
  const unfolded = icalText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const rawMeetings: (Meeting & { _sortKey: string })[] = [];
  let totalEventsInFeed = 0;
  let currentEvent: RawVEvent | null = null;
  const seenIds = new Set<string>();

  const makeUniqueMeetingId = (rawUid: string | undefined, isoDate: string, startTime: string): string => {
    const cleanUid = (rawUid || 'evt')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 44) || 'evt';
    const dateStamp = `${isoDate.replace(/-/g, '')}${startTime.replace(':', '')}`;
    const base = `meet-gcal-${cleanUid}-${dateStamp}`.slice(0, 118);

    let candidate = base;
    let suffix = 2;
    while (seenIds.has(candidate)) {
      candidate = `${base.slice(0, 118 - String(suffix).length - 1)}-${suffix}`;
      suffix += 1;
    }
    seenIds.add(candidate);
    return candidate;
  };

  const pushOccurrence = (ev: RawVEvent, dt: Date, durationMinutes: number) => {
    const year = dt.getFullYear();
    const monthIndex = dt.getMonth();
    const day = dt.getDate();
    const hour = dt.getHours();
    const minute = dt.getMinutes();
    const dayIdx = dt.getDay();
    const dayKey = DAY_KEYS[dayIdx] ?? 'sat';
    const startTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const isoDate = toIsoDate(dt);
    const dateLabel = formatMeetingDateLabel(year, monthIndex, day, dayIdx);

    const title = clampStr((ev.summary || '').trim() || 'Событие календаря', FIELD_LIMITS.meetingTitleMax);
    const location = ev.location ? clampStr(ev.location, 200) : undefined;
    const meetingUrl = extractSafeMeetingUrl({
      conferenceUrl: ev.conferenceUrl,
      location: ev.location,
      description: ev.description,
    });
    const agenda = clampStr(ev.description || title, FIELD_LIMITS.meetingAgendaMax);

    rawMeetings.push({
      id: makeUniqueMeetingId(ev.uid, isoDate, startTime),
      externalEventId: ev.uid ? clampStr(ev.uid, FIELD_LIMITS.idMax) : undefined,
      title,
      dateLabel,
      dayKey,
      startTime,
      durationMinutes,
      participants: ['Вы (Google Calendar)'],
      location,
      meetingUrl,
      projectId: null,
      agenda,
      notes: 'Синхронизировано из Google Calendar',
      decisions: [],
      commitmentsDraft: [],
      source: 'google_calendar',
      _sortKey: `${isoDate}T${startTime}`,
    });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('BEGIN:VEVENT')) {
      currentEvent = {};
    } else if (line.startsWith('END:VEVENT')) {
      if (currentEvent && currentEvent.dtstart) {
        totalEventsInFeed += 1;
        if (currentEvent.status?.toUpperCase() !== 'CANCELLED') {
          const parsedStart = parseICalDate(currentEvent.dtstart);
          if (parsedStart) {
            let durationMinutes = 45;
            if (currentEvent.dtend) {
              const parsedEnd = parseICalDate(currentEvent.dtend);
              if (parsedEnd) {
                const diffMins = Math.round(
                  (parsedEnd.date.getTime() - parsedStart.date.getTime()) / 60000
                );
                if (diffMins > 0 && diffMins <= 1440) {
                  durationMinutes = diffMins;
                }
              }
            }

            if (currentEvent.rrule) {
              const freq = parseRRuleFreq(currentEvent.rrule);
              const until = parseRRuleUntil(currentEvent.rrule);
              if (freq && (!until || until >= windowStart)) {
                const startHour = parsedStart.hour;
                const startMinute = parsedStart.minute;
                for (let offset = 0; offset <= 7; offset += 1) {
                  const candidate = new Date(windowStart);
                  candidate.setDate(windowStart.getDate() + offset);
                  candidate.setHours(startHour, startMinute, 0, 0);

                  if (candidate < parsedStart.date) continue;
                  if (until && candidate > until) continue;

                  if (freq === 'DAILY' || candidate.getDay() === parsedStart.date.getDay()) {
                    pushOccurrence(currentEvent, candidate, durationMinutes);
                  }
                }
              } else {
                pushOccurrence(currentEvent, parsedStart.date, durationMinutes);
              }
            } else {
              pushOccurrence(currentEvent, parsedStart.date, durationMinutes);
            }
          }
        }
      }
      currentEvent = null;
    } else if (currentEvent) {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const keyPart = line.substring(0, colonIdx);
        const valPart = line.substring(colonIdx + 1);
        const cleanKey = keyPart.split(';')[0].toUpperCase();

        if (cleanKey === 'UID') {
          currentEvent.uid = valPart.trim();
        } else if (cleanKey === 'SUMMARY') {
          currentEvent.summary = unescapeICalText(valPart, false);
        } else if (cleanKey === 'DESCRIPTION') {
          currentEvent.description = unescapeICalText(valPart, true);
        } else if (cleanKey === 'LOCATION') {
          currentEvent.location = unescapeICalText(valPart, false);
        } else if (cleanKey === 'X-GOOGLE-CONFERENCE' || cleanKey === 'CONFERENCE') {
          currentEvent.conferenceUrl = unescapeICalText(valPart, false);
        } else if (cleanKey === 'DTSTART') {
          currentEvent.dtstart = valPart.trim();
        } else if (cleanKey === 'DTEND') {
          currentEvent.dtend = valPart.trim();
        } else if (cleanKey === 'STATUS') {
          currentEvent.status = valPart.trim();
        } else if (cleanKey === 'RRULE') {
          currentEvent.rrule = valPart.trim();
        }
      }
    }
  }

  rawMeetings.sort((a, b) => a._sortKey.localeCompare(b._sortKey));

  const cleaned: Meeting[] = rawMeetings.map(({ _sortKey: _ignore, ...m }) => m);
  const upcoming = filterUpcomingWeekMeetings(cleaned, todayIso).slice(0, MAX_IMPORTED_MEETINGS);

  return {
    meetings: upcoming,
    totalEventsInFeed,
  };
}
