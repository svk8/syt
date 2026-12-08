import { validateGoogleCalendarPath } from '../src/lib/proxyRules.js';

const GOOGLE_CALENDAR_BASE = 'https://calendar.google.com';
const MAX_ICS_BYTES = 5 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 12_000;

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const rawPath =
    reqUrl.searchParams.get('path') ||
    reqUrl.pathname.replace(/^\/api\/calendar-google\/?/, '');
  const pathCheck = validateGoogleCalendarPath(rawPath);
  if (!pathCheck.ok) {
    return Response.json({ error: pathCheck.error }, { status: 400 });
  }

  const forwardParams = new URLSearchParams();
  reqUrl.searchParams.forEach((value, key) => {
    if (key !== 'path') {
      forwardParams.append(key, value);
    }
  });
  const qs = forwardParams.toString();
  const targetUrl = `${GOOGLE_CALENDAR_BASE}/${pathCheck.path}${qs ? `?${qs}` : ''}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const upstream = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'SutCalendarSync/1.0',
        Accept: 'text/calendar, text/plain, */*',
      },
    });
    clearTimeout(timer);

    if (!upstream.ok) {
      return Response.json(
        { error: `Google Calendar вернул HTTP ${upstream.status}` },
        { status: upstream.status }
      );
    }

    const body = await upstream.text();
    if (body.length > MAX_ICS_BYTES) {
      return Response.json({ error: 'Файл календаря превышает допустимый размер' }, { status: 413 });
    }

    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: unknown) {
    clearTimeout(timer);
    return Response.json(
      {
        error: err instanceof Error ? err.message : 'Сетевая ошибка при обращении к Google Календарю',
      },
      { status: 502 }
    );
  }
}
