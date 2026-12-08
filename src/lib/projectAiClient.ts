import { ProjectAiProposal, ProjectAiRequest } from './projectAiRules';

export async function requestProjectAiProposal(
  payload: ProjectAiRequest,
  signal?: AbortSignal
): Promise<ProjectAiProposal> {
  const res = await fetch('/api/project-ai', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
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
      parsed?.error || `Не удалось получить ответ от Gemini (HTTP ${res.status})`
    );
  }

  if (!parsed?.proposal) {
    throw new Error('Сервер вернул пустой ответ от Gemini');
  }

  return parsed.proposal;
}
