import { validateCalendarProxyUrl } from '../src/lib/proxyRules.js';

const MAX_ICS_BYTES = 5 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 12_000;

async function fetchValidatedCalendar(
  initialUrl: URL
): Promise<{ ok: true; body: string } | { ok: false; status: number; error: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 3; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const upstream = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'SutCalendarSync/1.0',
          Accept: 'text/calendar, text/plain, */*',
        },
      });
      clearTimeout(timer);

      if (upstream.status >= 300 && upstream.status < 400) {
        const loc = upstream.headers.get('location');
        if (!loc) {
          return { ok: false, status: 502, error: 'Некорректное перенаправление сервера календаря' };
        }
        const resolved = new URL(loc, currentUrl).toString();
        const check = validateCalendarProxyUrl(resolved);
        if (!check.ok) {
          return { ok: false, status: 400, error: check.error };
        }
        currentUrl = check.url;
        continue;
      }

      if (!upstream.ok) {
        return {
          ok: false,
          status: upstream.status,
          error: `Сервер календаря вернул ошибку HTTP ${upstream.status}`,
        };
      }

      const contentLength = Number(upstream.headers.get('content-length') || 0);
      if (Number.isFinite(contentLength) && contentLength > MAX_ICS_BYTES) {
        return { ok: false, status: 413, error: 'Файл календаря превышает допустимый размер' };
      }

      const body = await upstream.text();
      if (body.length > MAX_ICS_BYTES) {
        return { ok: false, status: 413, error: 'Файл календаря превышает допустимый размер' };
      }

      return { ok: true, body };
    } catch (err: unknown) {
      clearTimeout(timer);
      return {
        ok: false,
        status: 502,
        error: err instanceof Error ? err.message : 'Не удалось получить данные с сервера календаря',
      };
    }
  }

  return { ok: false, status: 502, error: 'Слишком много перенаправлений при загрузке календаря' };
}

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const rawTarget = reqUrl.searchParams.get('url') || '';
  if (!rawTarget) {
    return Response.json({ error: 'Параметр url обязателен' }, { status: 400 });
  }

  const check = validateCalendarProxyUrl(rawTarget);
  if (!check.ok) {
    return Response.json({ error: check.error }, { status: 400 });
  }

  const result = await fetchValidatedCalendar(check.url);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return new Response(result.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
