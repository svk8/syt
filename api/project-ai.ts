import {
  validateProjectAiRequest,
  validateProjectAiSpeakRequest,
} from '../src/lib/projectAiRules.js';
import {
  assembleProjectFromDiscussion,
  chatAboutProject,
  generateProjectProposal,
  refineAssembledProposal,
  synthesizeProjectSpeech,
} from '../src/server/projectArchitect.js';

const MAX_BODY_BYTES = 4 * 1024 * 1024;

export async function POST(request: Request): Promise<Response> {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return Response.json(
      { error: 'Слишком большой размер запроса или аудиозаписи к AI-архитектору' },
      { status: 413 }
    );
  }

  let rawBody: unknown;
  try {
    const rawText = await request.text();
    if (rawText.length > MAX_BODY_BYTES) {
      return Response.json(
        { error: 'Слишком большой размер запроса или аудиозаписи к AI-архитектору' },
        { status: 413 }
      );
    }
    rawBody = JSON.parse(rawText);
  } catch {
    return Response.json({ error: 'Некорректный JSON в теле запроса' }, { status: 400 });
  }

  const action =
    rawBody && typeof rawBody === 'object'
      ? (rawBody as Record<string, unknown>).action
      : undefined;

  if (action === 'speak') {
    const speakCheck = validateProjectAiSpeakRequest(rawBody);
    if (!speakCheck.ok) {
      return Response.json({ error: speakCheck.error }, { status: 400 });
    }
    const tts = await synthesizeProjectSpeech(speakCheck.data);
    if (!tts.ok) {
      return Response.json({ error: tts.error }, { status: tts.status });
    }
    return Response.json(
      { audioBase64: tts.audioBase64, mimeType: tts.mimeType },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }

  const validation = validateProjectAiRequest(rawBody);
  if (!validation.ok) {
    return Response.json({ error: validation.error }, { status: 400 });
  }

  if (validation.data.action === 'chat') {
    const chatted = await chatAboutProject(validation.data);
    if (!chatted.ok) {
      return Response.json({ error: chatted.error }, { status: chatted.status });
    }
    return Response.json(
      { result: chatted.result },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }

  if (validation.data.action === 'assemble') {
    const assembled = await assembleProjectFromDiscussion(validation.data);
    if (!assembled.ok) {
      return Response.json({ error: assembled.error }, { status: assembled.status });
    }
    return Response.json(
      { proposal: assembled.proposal },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }

  if (validation.data.action === 'refine') {
    const refined = await refineAssembledProposal(validation.data);
    if (!refined.ok) {
      return Response.json({ error: refined.error }, { status: refined.status });
    }
    return Response.json(
      { result: refined.result },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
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
