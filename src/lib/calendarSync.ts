import { Meeting } from '../types/weekflow';
import { sanitizeGcalInputUrl } from './firestoreValidation';
import { parseICalToMeetings } from './icalParser';

export interface CalendarSyncFetchResult {
  meetings: Meeting[];
  totalEventsInFeed: number;
  normalizedUrl: string;
}

export async function fetchAndParseGoogleCalendar(
  rawUrl: string,
  options?: { todayIso?: string }
): Promise<CalendarSyncFetchResult> {
  const safeInput = sanitizeGcalInputUrl(rawUrl);
  if (!safeInput) {
    throw new Error('Укажите корректную ссылку iCal (https:// или webcal://).');
  }

  const normalized = safeInput.replace(/^webcal:\/\//i, 'https://');

  let icsText = '';
  let lastErrorMsg = '';

  const proxyEndpoint = `/api/calendar-proxy?url=${encodeURIComponent(normalized)}`;
  try {
    const res = await fetch(proxyEndpoint);
    if (res.ok) {
      const body = await res.text();
      if (body.includes('BEGIN:VCALENDAR') || body.includes('VCALENDAR')) {
        icsText = body;
      } else {
        lastErrorMsg = 'Сервер вернул не iCal-файл (проверьте, что используется секретный адрес в формате iCal).';
      }
    } else {
      const errJson = await res.json().catch(() => null);
      lastErrorMsg = errJson?.error || `HTTP ${res.status}`;
    }
  } catch (err) {
    lastErrorMsg = err instanceof Error ? err.message : 'Сетевая ошибка прокси календаря';
  }

  if (!icsText && normalized.startsWith('https://calendar.google.com')) {
    const relPath = normalized.replace('https://calendar.google.com', '');
    try {
      const res2 = await fetch(`/api/calendar-google${relPath}`);
      if (res2.ok) {
        const body2 = await res2.text();
        if (body2.includes('BEGIN:VCALENDAR') || body2.includes('VCALENDAR')) {
          icsText = body2;
        }
      }
    } catch {
      // keep previous error
    }
  }

  if (!icsText) {
    throw new Error(
      lastErrorMsg ||
        'Не удалось загрузить события. Проверьте ссылку iCal (Настройки Google Календаря -> Секретный адрес в формате iCal).'
    );
  }

  const parsed = parseICalToMeetings(icsText, options);
  return {
    meetings: parsed.meetings,
    totalEventsInFeed: parsed.totalEventsInFeed,
    normalizedUrl: safeInput,
  };
}
