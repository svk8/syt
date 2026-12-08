import { validateProjectAiRequest } from '../src/lib/projectAiRules.js';
import { generateProjectProposal } from '../src/server/projectArchitect.js';

const MAX_BODY_BYTES = 64 * 1024;

export async function POST(request: Request): Promise<Response> {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return Response.json(
      { error: 'Слишком большой размер запроса к AI-архитектору' },
      { status: 413 }
    );
  }

  let rawBody: unknown;
  try {
    const rawText = await request.text();
    if (rawText.length > MAX_BODY_BYTES) {
      return Response.json(
        { error: 'Слишком большой размер запроса к AI-архитектору' },
        { status: 413 }
      );
    }
    rawBody = JSON.parse(rawText);
  } catch {
    return Response.json({ error: 'Некорректный JSON в теле запроса' }, { status: 400 });
  }

  const validation = validateProjectAiRequest(rawBody);
  if (!validation.ok) {
    return Response.json({ error: validation.error }, { status: 400 });
  }

  const result = await generateProjectProposal(validation.data);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json(
    { proposal: result.proposal },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
