import { EventType, Meeting } from '../types/weekflow';
import { isSafeHttpUrl } from './icalParser';

export interface EventTypeInfo {
  id: EventType;
  label: string;
  shortLabel: string;
  badgeClass: string;
  placeholderTitle: string;
  placeholderLocation: string;
  defaultDuration: number;
}

export const EVENT_TYPE_CONFIG: Record<EventType, EventTypeInfo> = {
  meeting: {
    id: 'meeting',
    label: 'Встреча',
    shortLabel: 'Встреча',
    badgeClass: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60',
    placeholderTitle: 'Название встречи или созвона…',
    placeholderLocation: 'Ссылка на видеосозвон (Google Meet, Zoom…) или переговорка',
    defaultDuration: 45,
  },
  call: {
    id: 'call',
    label: 'Звонок',
    shortLabel: 'Звонок',
    badgeClass: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
    placeholderTitle: 'Кому позвонить и цель звонка…',
    placeholderLocation: 'Номер телефона (+79...) или контакт',
    defaultDuration: 20,
  },
  messenger: {
    id: 'messenger',
    label: 'Написать',
    shortLabel: 'Мессенджер',
    badgeClass: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60',
    placeholderTitle: 'Кому и что написать в мессенджер…',
    placeholderLocation: 'Telegram (@username или ссылка) / WhatsApp',
    defaultDuration: 15,
  },
  note: {
    id: 'note',
    label: 'Заметка',
    shortLabel: 'Заметка',
    badgeClass: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
    placeholderTitle: 'Заметка со временем (зафиксировать мысль, действие)…',
    placeholderLocation: 'Контекст или место (опционально)',
    defaultDuration: 15,
  },
};

export const EVENT_REMINDER_LEAD_OPTIONS = [
  { value: -1, label: 'По умолчанию из настроек' },
  { value: 0, label: 'В момент начала (0 мин)' },
  { value: 15, label: 'За 15 минут' },
  { value: 30, label: 'За 30 минут' },
  { value: 60, label: 'За 1 час' },
  { value: 180, label: 'За 3 часа' },
  { value: 1440, label: 'За 1 день' },
  { value: -2, label: 'Без напоминания' },
] as const;

export interface EventActionLink {
  kind: 'video' | 'phone' | 'telegram' | 'whatsapp' | 'url';
  href: string;
  label: string;
}

export function getEventActionLink(m: Meeting): EventActionLink | null {
  const type = m.eventType || 'meeting';
  const rawUrl = (m.meetingUrl || '').trim();
  const rawLoc = (m.location || '').trim();
  const candidate = rawUrl || rawLoc;
  if (!candidate) return null;

  // 1. Phone calls
  if (type === 'call') {
    const digitsOnly = candidate.replace(/[^0-9\+]/g, '');
    if (digitsOnly.length >= 6) {
      return {
        kind: 'phone',
        href: `tel:${digitsOnly}`,
        label: 'Позвонить',
      };
    }
  }

  // 2. Messenger (Telegram, WhatsApp)
  if (type === 'messenger') {
    if (candidate.startsWith('@')) {
      const handle = candidate.slice(1).trim();
      return {
        kind: 'telegram',
        href: `https://t.me/${handle}`,
        label: 'Написать в Telegram',
      };
    }
    const tgMatch = candidate.match(/(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_\+]+)/i);
    if (tgMatch) {
      return {
        kind: 'telegram',
        href: `https://t.me/${tgMatch[1]}`,
        label: 'Написать в Telegram',
      };
    }
    const waMatch = candidate.match(/(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com\/send\?phone=)(\d+)/i);
    if (waMatch) {
      return {
        kind: 'whatsapp',
        href: `https://wa.me/${waMatch[1]}`,
        label: 'Написать в WhatsApp',
      };
    }
  }

  // 3. Safe HTTP/HTTPS URL (video call, web room, etc.)
  const safeHttp = isSafeHttpUrl(rawUrl) || isSafeHttpUrl(rawLoc);
  if (safeHttp) {
    if (type === 'call') {
      return { kind: 'video', href: safeHttp, label: 'Открыть звонок' };
    }
    if (type === 'messenger') {
      return { kind: 'telegram', href: safeHttp, label: 'Открыть диалог' };
    }
    return { kind: 'video', href: safeHttp, label: 'Войти в созвон' };
  }

  return null;
}
