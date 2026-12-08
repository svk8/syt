import { validateYouGileProxyPath } from '../src/lib/proxyRules.js';

const YOUGILE_API_BASE = 'https://ru.yougile.com/api-v2';
const REQUEST_TIMEOUT_MS = 15_000;

async function handleYouGileProxy(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const rawPath =
    reqUrl.searchParams.get('path') || reqUrl.pathname.replace(/^\/api\/yougile\/?/, '');
  const pathCheck = validateYouGileProxyPath(rawPath);
  if (!pathCheck.ok) {
    return Response.json({ error: pathCheck.error }, { status: 400 });
  }

  const authHeader = (request.headers.get('authorization') || '').trim();
  if (!/^Bearer\s+\S{8,512}$/i.test(authHeader)) {
    return Response.json({ error: 'Требуется корректный Bearer-токен YouGile' }, { status: 401 });
  }

  const forwardParams = new URLSearchParams();
  reqUrl.searchParams.forEach((value, key) => {
    if (key !== 'path') {
      forwardParams.append(key, value);
    }
  });
  const qs = forwardParams.toString();
  const targetUrl = `${YOUGILE_API_BASE}/${pathCheck.path}${qs ? `?${qs}` : ''}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const method = request.method.toUpperCase();
    const hasBody = method === 'PUT' || method === 'POST';
    const bodyText = hasBody ? await request.text() : undefined;
    if (bodyText && bodyText.length > 256 * 1024) {
      clearTimeout(timer);
      return Response.json({ error: 'Слишком большой размер запроса' }, { status: 413 });
    }

    const upstream = await fetch(targetUrl, {
      method,
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: hasBody ? bodyText : undefined,
    });
    clearTimeout(timer);

    const responseText = await upstream.text();
    const contentType = upstream.headers.get('content-type') || 'application/json; charset=utf-8';

    return new Response(responseText, {
      status: upstream.status,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: unknown) {
    clearTimeout(timer);
    return Response.json(
      {
        error: err instanceof Error ? err.message : 'Сетевая ошибка при обращении к YouGile API',
      },
      { status: 502 }
    );
  }
}

export async function GET(request: Request): Promise<Response> {
  return handleYouGileProxy(request);
}

export async function PUT(request: Request): Promise<Response> {
  return handleYouGileProxy(request);
}

export async function POST(request: Request): Promise<Response> {
  return handleYouGileProxy(request);
}
