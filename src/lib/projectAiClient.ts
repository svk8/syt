import {
  ProjectAiChatResult,
  ProjectAiProposal,
  ProjectAiRefineResult,
  ProjectAiRequest,
} from './projectAiRules';

export async function requestProjectAiChat(
  payload: ProjectAiRequest,
  signal?: AbortSignal
): Promise<ProjectAiChatResult> {
  const res = await fetch('/api/project-ai', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...payload, action: 'chat' }),
    signal,
  });

  let parsed: { result?: ProjectAiChatResult; error?: string } | null = null;
  try {
    parsed = (await res.json()) as { result?: ProjectAiChatResult; error?: string };
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    throw new Error(
      parsed?.error || `Не удалось отправить сообщение в обсуждение (HTTP ${res.status})`
    );
  }

  if (!parsed?.result) {
    throw new Error('Сервер вернул пустой ответ обсуждения от Gemini');
  }

  return parsed.result;
}

export async function requestProjectAiAssemble(
  payload: ProjectAiRequest,
  signal?: AbortSignal
): Promise<ProjectAiProposal> {
  const res = await fetch('/api/project-ai', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...payload, action: 'assemble' }),
    signal,
  });

  let parsed: { proposal?: ProjectAiProposal; error?: string } | null = null;
  try {
    parsed = (await res.json()) as { proposal?: ProjectAiProposal; error?: string };
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    throw new Error(
      parsed?.error || `Не удалось собрать проект по итогам обсуждения (HTTP ${res.status})`
    );
  }

  if (!parsed?.proposal) {
    throw new Error('Сервер вернул пустой план проекта');
  }

  return parsed.proposal;
}

export async function requestProjectAiRefine(
  payload: ProjectAiRequest,
  signal?: AbortSignal
): Promise<ProjectAiRefineResult> {
  const res = await fetch('/api/project-ai', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...payload, action: 'refine' }),
    signal,
  });

  let parsed: { result?: ProjectAiRefineResult; error?: string } | null = null;
  try {
    parsed = (await res.json()) as { result?: ProjectAiRefineResult; error?: string };
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    throw new Error(
      parsed?.error || `Не удалось скорректировать план проекта (HTTP ${res.status})`
    );
  }

  if (!parsed?.result) {
    throw new Error('Сервер вернул пустой ответ после корректировки');
  }

  return parsed.result;
}

export async function requestProjectAiSpeech(
  text: string,
  voiceName = 'Kore',
  signal?: AbortSignal
): Promise<{ audioBase64: string; mimeType: string }> {
  const res = await fetch('/api/project-ai', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      action: 'speak',
      text,
      voiceName,
    }),
    signal,
  });

  let parsed: { audioBase64?: string; mimeType?: string; error?: string } | null = null;
  try {
    parsed = (await res.json()) as { audioBase64?: string; mimeType?: string; error?: string };
  } catch {
    parsed = null;
  }

  if (!res.ok || !parsed?.audioBase64) {
    throw new Error(parsed?.error || `Не удалось озвучить ответ (HTTP ${res.status})`);
  }

  return {
    audioBase64: parsed.audioBase64,
    mimeType: parsed.mimeType || 'audio/wav',
  };
}
