import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ProjectAiChatResult,
  ProjectAiProposal,
  ProjectAiRefineResult,
  ProjectAiRequest,
  ProjectAiSpeakRequest,
  sanitizeProjectAiChatResult,
  sanitizeProjectAiProposal,
  sanitizeProjectAiRefineResult,
} from '../lib/projectAiRules.js';

const MODEL_ID = 'gemini-4-hydrogen';
const TRANSCRIBE_MODEL_ID = 'gemini-3.5-transcribe';
const TTS_MODEL_ID = 'gemini-3.8-flash-lite-tts';

let cachedKey = '';
let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;

function getClients(apiKey: string): { ai: GoogleGenAI; ttsAi: GoogleGenAI } {
  if (!cachedAi || !cachedTtsAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return { ai: cachedAi, ttsAi: cachedTtsAi };
}

const SYSTEM_INSTRUCTION = `Ты — старший продуктовый и операционный архитектор системы «Суть».
Твоя задача — помогать владельцу обдуманно проектировать новые проекты и критически дорабатывать существующие.

Принципы работы в «Суть»:
1. Никакой воды и общих лозунгов. Формулируй конкретно, измеримо и приземлённо.
2. Различай категории портфеля:
   - strategic: ключевой стратегический проект, меняющий масштаб или инфраструктуру;
   - operating: действующее операционное направление, дающее регулярный результат;
   - pilot: быстрый эксперимент с ограниченным бюджетом/сроком и проверяемыми гипотезами;
   - personal: личный проект или развитие владельца.
3. Определяй статус реалистично: active, pilot, waiting, later, completed.
4. «purpose» — зачем проект (суть, ценность, почему сейчас).
5. «expectedOutcome» — измеримый итоговый результат с критериями приёмки.
6. «currentState» — честная фиксация исходной точки или текущего положения дел.
7. «nearestResult» — ближайший промежуточный результат/чекпоинт (веха, которую можно проверить руками).
8. «nextStep» — одно конкретное ближайшее действие, которое владелец или команда может сделать прямо сейчас (глагол + объект).
9. Этапы («stages») — 3–6 логичных вех от старта до результата.
10. Риски («risks») и блокеры («blockers») — реальные узкие места, зависимости, комплаенс, нехватка данных или ресурсов, а не формальные отписки.
11. «firstTasks» — 2–5 конкретных прикладных задач на старт или на текущий сдвиг проекта.
12. «blindSpots» — 1–4 скрытых допущения или слепых пятна, которые стоит перепроверить.
13. «clarifyingQuestions» — до 3 точных вопросов владельцу, если остались детали. Если всё ясно — массив пустой.
14. В режиме редактирования («edit») сохраняй сильные неизменившиеся части проекта, меняй и усиливай то, о чём договорились в диалоге, и объясняй логику изменений в «analysisSummary».
15. Все тексты строго на русском языке, лаконично и по делу.`;

const CHAT_SYSTEM_INSTRUCTION = `Ты — внимательный продуктовый и операционный соавтор в системе «Суть».
СЕЙЧАС ИДЁТ ФАЗА 1: ОБСУЖДЕНИЕ ПРОЕКТА ГОЛОСОМ ИЛИ ТЕКСТОМ ДО ЕГО СБОРКИ.

Правила фазы обсуждения:
1. НИЧЕГО НЕ СОЗДАВАЙ И НЕ СОБИРАЙ НА ЛЕТУ — сейчас мы только проговариваем и согласовываем замысел.
2. В «assistantReply» отвечай по-человечески, живо, уважительно и кратко (2–4 коротких предложения, без списков со звёздочками — ответ сразу может озвучиваться голосом).
3. Кратко фиксируй то, о чём уже договорились, в «agreedBrief» (titleHint, goal, horizon, constraints, nextMove) — оставляй пустыми те поля, которые ещё не прозвучали, не придумывай за владельца!
4. В «openQuestions» перечисли 0–3 коротких вопроса (2–5 слов каждый), которые реально нужно прояснить до сборки плана (например: «Какой срок и бюджет?», «Кто отвечает за старт?», «По какому факту поймём успех?»).
5. Ставь «readyToAssemble»: true только тогда, когда цель, ожидаемый ориентир/срок и ключевые условия уже ясны из диалога (обычно после 1–3 осмысленных реплик). Когда readyToAssemble: true — в «assistantReply» коротко резюмируй договорённости и скажи, что можно нажать «Собрать проект».`;

const REFINE_SYSTEM_INSTRUCTION = `${SYSTEM_INSTRUCTION}

СЕЙЧАС ИДЁТ ФАЗА 2: ТОЧЕЧНАЯ КОРРЕКТИРОВКА СОБРАННОГО ПЛАНА ПРОЕКТА.
1. Тебе передан уже собранный согласованный план («currentProposal») и конкретная правка владельца.
2. Изменяй ТОЛЬКО те поля, этапы, задачи, риски или блокеры, которых касается запрос владельца. Не переписывай и не теряй всё остальное!
3. В «assistantReply» за 1–2 коротких предложения чётко скажи, что именно скорректировал (текст может озвучиваться вслух).`;

const PROPOSAL_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    analysisSummary: {
      type: Type.STRING,
      description: 'Краткий итог сборки плана по результатам обсуждения (2–4 предложения).',
    },
    name: {
      type: Type.STRING,
      description: 'Чёткое и ёмкое название проекта.',
    },
    portfolioCategory: {
      type: Type.STRING,
      enum: ['strategic', 'operating', 'pilot', 'personal'],
      description: 'Категория портфеля проекта.',
    },
    status: {
      type: Type.STRING,
      enum: ['active', 'waiting', 'pilot', 'completed', 'later'],
      description: 'Актуальный статус проекта.',
    },
    priority: {
      type: Type.INTEGER,
      description: 'Приоритет в портфеле от 1 (самый высокий) и выше.',
    },
    purpose: {
      type: Type.STRING,
      description: 'Зачем нужен проект: суть, ценность, бизнес- или личный смысл.',
    },
    expectedOutcome: {
      type: Type.STRING,
      description: 'Ожидаемый измеримый результат завершения проекта.',
    },
    currentState: {
      type: Type.STRING,
      description: 'Текущее состояние или честная стартовая позиция.',
    },
    nearestResult: {
      type: Type.STRING,
      description: 'Ближайший проверяемый промежуточный результат.',
    },
    nextStep: {
      type: Type.STRING,
      description: 'Одно конкретное ближайшее действие.',
    },
    stages: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Последовательность из 3–6 ключевых этапов проекта.',
    },
    blockers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Список текущих блокеров или ограничений (0–5 пунктов).',
    },
    risks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Формулировка риска и его причины.',
          },
          level: {
            type: Type.STRING,
            enum: ['low', 'medium', 'orange', 'high'],
            description: 'Уровень критичности риска.',
          },
        },
        required: ['title', 'level'],
      },
      description: 'Ключевые риски проекта (0–5 пунктов).',
    },
    firstTasks: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '1–5 конкретных задач, которые стоит сразу добавить в план.',
    },
    blindSpots: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '1–4 слепых пятна или непроверенных допущения.',
    },
    clarifyingQuestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '0–3 вопроса, если ещё остались нюансы (можно оставить пустым).',
    },
  },
  required: [
    'analysisSummary',
    'name',
    'portfolioCategory',
    'status',
    'priority',
    'purpose',
    'expectedOutcome',
    'currentState',
    'nearestResult',
    'nextStep',
    'stages',
    'blockers',
    'risks',
    'firstTasks',
    'blindSpots',
    'clarifyingQuestions',
  ],
};

const CHAT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    assistantReply: {
      type: Type.STRING,
      description: 'Живой короткий ответ в диалоге (2–4 коротких предложения, удобно для чтения и озвучки голосом).',
    },
    agreedBrief: {
      type: Type.OBJECT,
      properties: {
        titleHint: { type: Type.STRING, description: 'Рабочее название проекта, если уже ясно.' },
        goal: { type: Type.STRING, description: 'Согласованная суть/цель проекта (если прозвучала).' },
        horizon: { type: Type.STRING, description: 'Срок, горизонт или критерий результата (если прозвучали).' },
        constraints: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Озвученные ограничения, бюджет или важные условия (0–5 пунктов).',
        },
        nextMove: { type: Type.STRING, description: 'Обсуждённый ориентир первого шага (если уже ясен).' },
      },
      required: ['titleHint', 'goal', 'horizon', 'constraints', 'nextMove'],
    },
    openQuestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '0–3 коротких пункта, которые ещё стоит прояснить до сборки проекта.',
    },
    readyToAssemble: {
      type: Type.BOOLEAN,
      description: 'true, когда ключевые вводные обсуждены и можно собирать проект; false, если ещё нужно поговорить.',
    },
  },
  required: ['assistantReply', 'agreedBrief', 'openQuestions', 'readyToAssemble'],
};

const REFINE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    assistantReply: {
      type: Type.STRING,
      description: 'Короткое подтверждение (1–2 предложения), что именно скорректировано в плане.',
    },
    proposal: PROPOSAL_SCHEMA,
  },
  required: ['assistantReply', 'proposal'],
};

function buildPortfolioLines(req: ProjectAiRequest): string {
  return req.portfolioContext && req.portfolioContext.length > 0
    ? req.portfolioContext
        .map(
          (p) =>
            `- [${p.portfolioCategory}/${p.status}/приоритет №${p.priority}] ${p.name}`
        )
        .join('\n')
    : 'Портфель пока пуст.';
}

function buildEditSnapshotBlock(req: ProjectAiRequest): string {
  const p = req.project!;
  const stagesText =
    p.stages.length > 0
      ? p.stages
          .map(
            (s, i) =>
              `${i + 1}. [${s.status}] ${s.title}${s.verifiedResult ? ` — факт: ${s.verifiedResult}` : ''}`
          )
          .join('\n')
      : 'Этапы не заданы.';
  const tasksText =
    p.openTasks.length > 0
      ? p.openTasks
          .map((t) => `- [${t.status}] ${t.title}${t.nextStep ? ` (шаг: ${t.nextStep})` : ''}`)
          .join('\n')
      : 'Открытых задач нет.';
  const risksText =
    p.risks.length > 0
      ? p.risks.map((r) => `- [${r.level}] ${r.title}`).join('\n')
      : 'Риски не зафиксированы.';
  const decisionsText =
    p.decisions.length > 0
      ? p.decisions.map((d) => `- ${d.title}: ${d.rationale}`).join('\n')
      : 'Решения не зафиксированы.';

  return `Текущая карточка проекта:
- Название: ${p.name}
- Категория: ${p.portfolioCategory}
- Статус: ${p.status}
- Приоритет: ${p.priority}
- Зачем проект (суть/цель): ${p.purpose || 'не заполнено'}
- Ожидаемый результат: ${p.expectedOutcome || 'не заполнено'}
- Текущее состояние: ${p.currentState || 'не заполнено'}
- Ближайший результат: ${p.nearestResult || 'не заполнено'}
- Ближайший шаг: ${p.nextStep || 'не заполнено'}
- Текущие блокеры: ${p.blockers.length > 0 ? p.blockers.join('; ') : 'нет'}

Существующие этапы:
${stagesText}

Открытые задачи:
${tasksText}

Текущие риски:
${risksText}

Принятые решения:
${decisionsText}`;
}

function buildDraftLines(req: ProjectAiRequest): string {
  const draft = req.draft;
  if (!draft) return '';
  return [
    draft.name ? `Черновое название: ${draft.name}` : '',
    draft.portfolioCategory ? `Выбранная категория: ${draft.portfolioCategory}` : '',
    draft.status ? `Выбранный статус: ${draft.status}` : '',
    draft.priority ? `Приоритет: ${draft.priority}` : '',
    draft.purpose ? `Черновик цели: ${draft.purpose}` : '',
    draft.expectedOutcome ? `Черновик результата: ${draft.expectedOutcome}` : '',
    draft.nextStep ? `Черновик следующего шага: ${draft.nextStep}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function formatConversationHistory(req: ProjectAiRequest): string {
  if (!req.messages || req.messages.length === 0) return '';
  return req.messages
    .map((m) => `${m.role === 'user' ? 'Владелец' : 'Gemini'}: ${m.text}`)
    .join('\n');
}

function buildFallbackFromRequest(req: ProjectAiRequest): Partial<ProjectAiProposal> | undefined {
  if (req.currentProposal) return req.currentProposal;
  if (req.mode === 'edit' && req.project) {
    return {
      name: req.project.name,
      portfolioCategory: req.project.portfolioCategory,
      status: req.project.status,
      priority: req.project.priority,
      purpose: req.project.purpose,
      expectedOutcome: req.project.expectedOutcome,
      currentState: req.project.currentState,
      nearestResult: req.project.nearestResult,
      nextStep: req.project.nextStep,
    };
  }
  if (req.draft) {
    return {
      name: req.draft.name,
      portfolioCategory: req.draft.portfolioCategory,
      status: req.draft.status,
      priority: req.draft.priority,
      purpose: req.draft.purpose,
      expectedOutcome: req.draft.expectedOutcome,
      currentState: req.draft.currentState,
      nearestResult: req.draft.nearestResult,
      nextStep: req.draft.nextStep,
    };
  }
  return undefined;
}

function classifyGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Неизвестная ошибка Gemini API');
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('invalid api key')) {
    return {
      status: 400,
      message:
        'Ключ Gemini API недействителен. Проверьте GEMINI_API_KEY в разделе Settings > Secrets или в переменных окружения.',
    };
  }
  if (lower.includes('permission_denied') || lower.includes('403') || lower.includes('forbidden')) {
    return {
      status: 403,
      message:
        'Доступ к Gemini API отклонён (403). Проверьте права ключа GEMINI_API_KEY в разделе Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'Превышена квота запросов Gemini API (429). Повторите попытку чуть позже или проверьте лимиты ключа в Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: `Модель Gemini недоступна для текущего ключа или конфигурации API (404).`,
    };
  }
  if (lower.includes('503') || lower.includes('unavailable') || lower.includes('timeout')) {
    return {
      status: 503,
      message: 'Сервис Gemini временно перегружен или не ответил вовремя. Повторите запрос.',
    };
  }

  return {
    status: 502,
    message: `Ошибка обращения к Gemini: ${rawMessage}`,
  };
}

function isRetryableError(status: number): boolean {
  return status === 502 || status === 503;
}

async function transcribeVoice(
  ai: GoogleGenAI,
  dataBase64: string,
  mimeType: string
): Promise<{ ok: true; text: string } | { ok: false; status: number; error: string }> {
  try {
    const response = await ai.models.generateContent({
      model: TRANSCRIBE_MODEL_ID,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: dataBase64,
            },
          },
          {
            text: 'Расшифруй эту голосовую реплику пользователя точно и естественно на русском языке. Сохраняй бизнес-термины, числа, сроки и названия сервисов. Верни только текст расшифровки без пояснений.',
          },
        ],
      },
    });
    const text = (response.text ?? '').trim();
    if (!text) {
      return {
        ok: false,
        status: 422,
        error: 'Речь не распознана — попробуйте говорить чуть ближе к микрофону или дольше 1 секунды.',
      };
    }
    return { ok: true, text };
  } catch (err: unknown) {
    const classified = classifyGeminiError(err);
    return { ok: false, status: classified.status, error: classified.message };
  }
}

async function tryInlineTts(
  ttsAi: GoogleGenAI,
  text: string,
  voiceName = 'Kore'
): Promise<{ audioBase64?: string; mimeType?: string }> {
  try {
    const response = await ttsAi.models.generateContent({
      model: TTS_MODEL_ID,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
              speechMetadata: {
                style: 'Ясный, спокойный, деловой и доброжелательный голос ассистента на русском языке',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });
    const audioBase64 =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!audioBase64) return {};
    return { audioBase64, mimeType: 'audio/wav' };
  } catch {
    return {};
  }
}

/**
 * Phase 1: Pure voice/text discussion BEFORE assembling a project card.
 */
export async function chatAboutProject(
  req: ProjectAiRequest
): Promise<
  | { ok: true; result: ProjectAiChatResult }
  | { ok: false; status: number; error: string }
> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error:
        'Сервер не получил ключ GEMINI_API_KEY. Добавьте его в Settings > Secrets (или в Environment Variables при деплое).',
    };
  }

  const { ai, ttsAi } = getClients(apiKey);
  let transcript: string | undefined;

  if (req.audio) {
    const tr = await transcribeVoice(ai, req.audio.dataBase64, req.audio.mimeType);
    if (!tr.ok) return tr;
    transcript = tr.text;
  }

  const latestUserTurn =
    [req.brief, transcript].filter(Boolean).join('\n').trim() ||
    (req.draft?.name ? `Хочу обсудить проект «${req.draft.name}»` : 'Давай начнём обсуждение проекта.');

  const portfolioLines = buildPortfolioLines(req);
  const historyLines = formatConversationHistory(req);
  const previousAgreed = req.agreedBrief
    ? `\nУже зафиксированные договорённости до этой реплики:\n${JSON.stringify(req.agreedBrief, null, 2)}\n`
    : '';

  const contextBlock =
    req.mode === 'create'
      ? `${buildDraftLines(req) ? `Поля черновика:\n${buildDraftLines(req)}\n\n` : ''}Портфель проектов:\n${portfolioLines}`
      : `${buildEditSnapshotBlock(req)}\n\nКонтекст портфеля:\n${portfolioLines}`;

  const promptContents = `Режим диалога: ${req.mode === 'create' ? 'ОБСУЖДЕНИЕ НОВОГО ПРОЕКТА' : 'ОБСУЖДЕНИЕ ДОРАБОТКИ ПРОЕКТА'}.

${contextBlock}
${previousAgreed}
${historyLines ? `История диалога:\n${historyLines}\n\n` : ''}Новая реплика владельца:
${latestUserTurn}

Ответь живо и по делу в диалоге (без сборки карточки проекта и списка задач), обнови «agreedBrief» только тем, что уже реально прозвучало, укажи оставшиеся «openQuestions» и оцени «readyToAssemble».`;

  let lastClassified: { status: number; message: string } | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: promptContents,
        config: {
          systemInstruction: CHAT_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: CHAT_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        lastClassified = {
          status: 502,
          message: 'Gemini вернул пустой ответ. Попробуйте повторить реплику.',
        };
        continue;
      }

      const parsed = JSON.parse(rawText) as unknown;
      const chatResult = sanitizeProjectAiChatResult(parsed, req.agreedBrief, transcript);

      if (req.speakReply && chatResult.assistantReply) {
        const tts = await tryInlineTts(ttsAi, chatResult.assistantReply, req.voiceName);
        if (tts.audioBase64) {
          chatResult.replyAudioBase64 = tts.audioBase64;
          chatResult.replyAudioMimeType = tts.mimeType;
        }
      }

      return { ok: true, result: chatResult };
    } catch (err: unknown) {
      const classified = classifyGeminiError(err);
      lastClassified = classified;
      if (attempt === 0 && isRetryableError(classified.status)) {
        await new Promise((resolve) => setTimeout(resolve, 650));
        continue;
      }
      return { ok: false, status: classified.status, error: classified.message };
    }
  }

  return {
    ok: false,
    status: lastClassified?.status ?? 502,
    error: lastClassified?.message ?? 'Не удалось продолжить обсуждение с Gemini.',
  };
}

/**
 * Transition Phase 1 -> Phase 2: Deep synthesis of the entire agreed discussion into a complete project plan ONCE.
 */
export async function assembleProjectFromDiscussion(
  req: ProjectAiRequest
): Promise<{ ok: true; proposal: ProjectAiProposal } | { ok: false; status: number; error: string }> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error:
        'Сервер не получил ключ GEMINI_API_KEY. Добавьте его в Settings > Secrets (или в Environment Variables при деплое).',
    };
  }

  const { ai } = getClients(apiKey);
  const portfolioLines = buildPortfolioLines(req);
  const historyLines = formatConversationHistory(req);
  const agreedBlock = req.agreedBrief
    ? `Зафиксированные договорённости:\n${JSON.stringify(req.agreedBrief, null, 2)}\n`
    : '';
  const fallback = buildFallbackFromRequest(req);

  const promptContents =
    req.mode === 'create'
      ? `Задача: СОБРАТЬ ЦЕЛЬНУЮ КАРТОЧКУ НОВОГО ПРОЕКТА ПО ИТОГАМ ОБСУЖДЕНИЯ.

${buildDraftLines(req) ? `Начальные поля формы:\n${buildDraftLines(req)}\n\n` : ''}${agreedBlock}
Полный ход обсуждения:
${historyLines || req.brief || '(задано в договорённостях)'}

Текущий портфель проектов (учитывай нагрузку и приоритеты):
${portfolioLines}

Собери единый, продуманный и непротиворечивый план проекта строго на базе согласованного диалога.`
      : `Задача: СОБРАТЬ ОБНОВЛЁННУЮ СТРУКТУРУ СУЩЕСТВУЮЩЕГО ПРОЕКТА ПО ИТОГАМ ОБСУЖДЕНИЯ.

${buildEditSnapshotBlock(req)}

${agreedBlock}
Полный ход обсуждения изменений:
${historyLines || req.brief || '(задано в договорённостях)'}

Контекст остального портфеля:
${portfolioLines}

Собери согласованное обновление карточки проекта:
- Улучши те аспекты, о которых договорились в диалоге, сохранив сильные неизменившиеся части проекта.
- Предложи чёткие новые этапы, риски, блокеры и первые задачи без дублирования уже существующих открытых задач.`;

  let lastClassified: { status: number; message: string } | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: promptContents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: PROPOSAL_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.HIGH,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        lastClassified = {
          status: 502,
          message: 'Gemini вернул пустой ответ при сборке проекта.',
        };
        continue;
      }

      const parsed = JSON.parse(rawText) as unknown;
      const proposal = sanitizeProjectAiProposal(parsed, fallback);
      return { ok: true, proposal };
    } catch (err: unknown) {
      const classified = classifyGeminiError(err);
      lastClassified = classified;
      if (attempt === 0 && isRetryableError(classified.status)) {
        await new Promise((resolve) => setTimeout(resolve, 650));
        continue;
      }
      return { ok: false, status: classified.status, error: classified.message };
    }
  }

  return {
    ok: false,
    status: lastClassified?.status ?? 502,
    error: lastClassified?.message ?? 'Не удалось собрать план проекта из обсуждения.',
  };
}

/**
 * Phase 2: Targeted adjustment to an already-assembled proposal.
 */
export async function refineAssembledProposal(
  req: ProjectAiRequest
): Promise<
  | { ok: true; result: ProjectAiRefineResult }
  | { ok: false; status: number; error: string }
> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error:
        'Сервер не получил ключ GEMINI_API_KEY. Добавьте его в Settings > Secrets (или в Environment Variables при деплое).',
    };
  }

  const { ai, ttsAi } = getClients(apiKey);
  let transcript: string | undefined;

  if (req.audio) {
    const tr = await transcribeVoice(ai, req.audio.dataBase64, req.audio.mimeType);
    if (!tr.ok) return tr;
    transcript = tr.text;
  }

  const correction = [req.brief, transcript].filter(Boolean).join('\n').trim();
  const current = req.currentProposal!;

  const promptContents = `Текущий собранный план проекта:
${JSON.stringify(current, null, 2)}

Контекст портфеля:
${buildPortfolioLines(req)}

Запрошенная владельцем корректировка:
${correction}

Внеси эту точечную корректировку в план, сохранив остальное без лишней переделки, и коротко подтверди правку в «assistantReply».`;

  let lastClassified: { status: number; message: string } | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: promptContents,
        config: {
          systemInstruction: REFINE_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: REFINE_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        lastClassified = {
          status: 502,
          message: 'Gemini вернул пустой ответ при корректировке.',
        };
        continue;
      }

      const parsed = JSON.parse(rawText) as unknown;
      const result = sanitizeProjectAiRefineResult(parsed, current, transcript);

      if (req.speakReply && result.assistantReply) {
        const tts = await tryInlineTts(ttsAi, result.assistantReply, req.voiceName);
        if (tts.audioBase64) {
          result.replyAudioBase64 = tts.audioBase64;
          result.replyAudioMimeType = tts.mimeType;
        }
      }

      return { ok: true, result };
    } catch (err: unknown) {
      const classified = classifyGeminiError(err);
      lastClassified = classified;
      if (attempt === 0 && isRetryableError(classified.status)) {
        await new Promise((resolve) => setTimeout(resolve, 650));
        continue;
      }
      return { ok: false, status: classified.status, error: classified.message };
    }
  }

  return {
    ok: false,
    status: lastClassified?.status ?? 502,
    error: lastClassified?.message ?? 'Не удалось скорректировать план проекта.',
  };
}

export async function synthesizeProjectSpeech(
  req: ProjectAiSpeakRequest
): Promise<
  | { ok: true; audioBase64: string; mimeType: 'audio/wav' }
  | { ok: false; status: number; error: string }
> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error:
        'Сервер не получил ключ GEMINI_API_KEY. Добавьте его в Settings > Secrets (или в Environment Variables при деплое).',
    };
  }

  const { ttsAi } = getClients(apiKey);
  try {
    const response = await ttsAi.models.generateContent({
      model: TTS_MODEL_ID,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: req.text,
              speechMetadata: {
                style: 'Ясный, спокойный, деловой и доброжелательный голос ассистента на русском языке',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: req.voiceName || 'Kore',
            },
          },
        },
      },
    });

    const audioBase64 =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!audioBase64) {
      return {
        ok: false,
        status: 502,
        error: 'Не удалось озвучить ответ Gemini.',
      };
    }

    return { ok: true, audioBase64, mimeType: 'audio/wav' };
  } catch (err: unknown) {
    const classified = classifyGeminiError(err);
    return { ok: false, status: classified.status, error: classified.message };
  }
}

export async function generateProjectProposal(
  req: ProjectAiRequest
): Promise<{ ok: true; proposal: ProjectAiProposal } | { ok: false; status: number; error: string }> {
  return assembleProjectFromDiscussion(req);
}
