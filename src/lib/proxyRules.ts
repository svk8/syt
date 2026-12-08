const ALLOWED_CALENDAR_HOSTS = [
  'calendar.google.com',
  'calendar.yandex.ru',
  'calendar.yandex.com',
  'caldav.yandex.ru',
  'calendar.mail.ru',
  'outlook.live.com',
  'outlook.office365.com',
  'outlook.office.com',
  'icloud.com',
  'bitrix24.ru',
  'bitrix24.com',
  'googleusercontent.com',
];

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  '0.0.0.0',
  '::',
  '::1',
]);

export function isPrivateOrLoopbackHost(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home')
  ) {
    return true;
  }

  // Reject single-number decimal or hex IP obfuscation (e.g. 2130706433, 0x7f000001)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }

  // IPv4 literal check (including octal/hex octet attempts)
  const ipv4Parts = host.split('.');
  if (ipv4Parts.length === 4 && ipv4Parts.every((p) => /^(?:0x[0-9a-f]+|0[0-7]*|\d+)$/i.test(p))) {
    const octets = ipv4Parts.map((p) => Number(p));
    if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  // IPv6 private, loopback, link-local, or v4-mapped addresses
  if (host.includes(':')) {
    if (
      host === '::1' ||
      host === '::' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb') ||
      host.startsWith('::ffff:')
    ) {
      return true;
    }
  }

  return false;
}

export function isAllowedCalendarHost(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || isPrivateOrLoopbackHost(host)) return false;

  return ALLOWED_CALENDAR_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`)
  );
}

export function validateCalendarProxyUrl(
  rawUrl: string
): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, error: 'Некорректная длина URL календаря' };
  }

  const normalized = trimmed.replace(/^webcal:\/\//i, 'https://');
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, error: 'Некорректный URL календаря' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Недопустимый протокол URL' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Учётные данные в URL не допускаются' };
  }

  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    return { ok: false, error: 'Недопустимый порт URL' };
  }

  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    return { ok: false, error: 'Локальные и внутренние адреса запрещены' };
  }

  if (!isAllowedCalendarHost(parsed.hostname)) {
    return {
      ok: false,
      error: 'Поддерживаются только ссылки известных календарных сервисов (Google, Яндекс, iCloud, Outlook, Bitrix24)',
    };
  }

  return { ok: true, url: parsed };
}

export function validateYouGileProxyPath(
  rawPath: string
): { ok: true; path: string } | { ok: false; error: string } {
  const clean = (rawPath || '').trim().replace(/^\/+/, '');
  if (!clean || clean.length > 256) {
    return { ok: false, error: 'Некорректный путь YouGile API' };
  }

  const decodedLower = (() => {
    try {
      return decodeURIComponent(clean).toLowerCase();
    } catch {
      return clean.toLowerCase();
    }
  })();

  if (
    decodedLower.includes('..') ||
    decodedLower.includes('@') ||
    decodedLower.includes('://') ||
    decodedLower.includes('\\')
  ) {
    return { ok: false, error: 'Недопустимые символы в пути YouGile API' };
  }

  if (!/^(boards|users|columns|task-list|tasks)(\/[a-zA-Z0-9_-]{1,128})*$/.test(clean)) {
    return { ok: false, error: 'Конечная точка YouGile API не разрешена' };
  }

  return { ok: true, path: clean };
}

export function validateGoogleCalendarPath(
  rawPath: string
): { ok: true; path: string } | { ok: false; error: string } {
  const clean = (rawPath || '').trim().replace(/^\/+/, '');
  if (!clean || clean.length > 1024) {
    return { ok: false, error: 'Некорректный путь Google Календаря' };
  }

  if (
    clean.includes('..') ||
    clean.includes('//') ||
    clean.includes('://') ||
    clean.includes('\\')
  ) {
    return { ok: false, error: 'Недопустимый путь Google Календаря' };
  }

  if (!/^calendar\/[a-zA-Z0-9/_.~%@-]+$/.test(clean)) {
    return { ok: false, error: 'Разрешены только iCal-маршруты /calendar/*' };
  }

  try {
    const resolved = new URL(`https://calendar.google.com/${clean}`);
    if (
      resolved.origin !== 'https://calendar.google.com' ||
      resolved.username ||
      resolved.password ||
      !resolved.pathname.startsWith('/calendar/')
    ) {
      return { ok: false, error: 'Недопустимый путь Google Календаря' };
    }
  } catch {
    return { ok: false, error: 'Недопустимый путь Google Календаря' };
  }

  return { ok: true, path: clean };
}
