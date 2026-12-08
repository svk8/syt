import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ProjectAiProposal,
  ProjectAiRequest,
  sanitizeProjectAiProposal,
} from '../lib/projectAiRules.js';

const MODEL_ID = 'gemini-4-hydrogen';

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
13. «clarifyingQuestions» — до 3 точных вопросов владельцу, если для сильной проработки не хватает критических вводных (сроки, бюджет, ответственный, ограничения). Если вводных достаточно — оставь массив пустым или дай 1 самый важный вопрос.
14. В режиме редактирования («edit») сохраняй дух и неизменившиеся сильные части проекта, меняй и усиливай то, что относится к запросу владельца или явно требует исправления, и объясняй логику изменений в «analysisSummary».
15. Все тексты строго на русском языке, лаконично и по делу.`;

const PROPOSAL_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    analysisSummary: {
      type: Type.STRING,
      description: 'Краткий стратегический разбор: в чём главная ставка, что важно учесть или что было скорректировано (2-4 предложения).',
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
      description: '0–3 уточняющих вопроса владельцу для ещё более точной проработки.',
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

function buildPromptContents(req: ProjectAiRequest): string {
  const portfolioLines =
    req.portfolioContext && req.portfolioContext.length > 0
      ? req.portfolioContext
          .map(
            (p) =>
              `- [${p.portfolioCategory}/${p.status}/приоритет №${p.priority}] ${p.name}`
          )
          .join('\n')
      : 'Портфель пока пуст.';

  const clarificationBlock =
    req.clarifications && req.clarifications.length > 0
      ? `\nОтветы владельца на уточняющие вопросы:\n${req.clarifications
          .map((c, idx) => `${idx + 1}. Вопрос: ${c.question}\n   Ответ: ${c.answer}`)
          .join('\n')}\n`
      : '';

  if (req.mode === 'create') {
    const draft = req.draft;
    const draftLines = draft
      ? [
          draft.name ? `Черновое название: ${draft.name}` : '',
          draft.portfolioCategory ? `Выбранная категория: ${draft.portfolioCategory}` : '',
          draft.status ? `Выбранный статус: ${draft.status}` : '',
          draft.priority ? `Приоритет: ${draft.priority}` : '',
          draft.purpose ? `Черновик цели: ${draft.purpose}` : '',
          draft.expectedOutcome ? `Черновик результата: ${draft.expectedOutcome}` : '',
          draft.nextStep ? `Черновик следующего шага: ${draft.nextStep}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      : '';

    return `Режим: ОБДУМАННОЕ СОЗДАНИЕ НОВОГО ПРОЕКТА.

Запрос / замысел владельца:
${req.brief || '(задан через поля черновика)'}

${draftLines ? `Текущие поля формы:\n${draftLines}\n` : ''}${clarificationBlock}
Текущий портфель проектов (учитывай нагрузку и приоритеты):
${portfolioLines}

Проанализируй замысел, отсеки лишнее, сформулируй сильную карточку проекта, этапы, риски, первые задачи, слепые пятна и, если нужно, уточняющие вопросы.`;
  }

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

  return `Режим: ОБДУМАННОЕ РЕДАКТИРОВАНИЕ И АУДИТ ПРОЕКТА.

Запрос владельца к доработке:
${req.brief}
${clarificationBlock}
Текущая карточка проекта:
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
${decisionsText}

Контекст остального портфеля:
${portfolioLines}

Проведи критический разбор и предложи обновлённую структуру проекта:
- Улучши те поля, которые просит владелец или где сейчас расплывчатость/несостыковка.
- Если просят разбить на этапы или усилить план — предложи недостающие или более чёткие этапы в «stages».
- Если выявляются новые узкие места — добавь релевантные риски, блокеры и новые задачи в «firstTasks» (не дублируй уже существующие открытые задачи).`;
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
      message: `Модель ${MODEL_ID} недоступна для текущего ключа или конфигурации API (404).`,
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

export async function generateProjectProposal(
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

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const promptContents = buildPromptContents(req);
  const fallback =
    req.mode === 'edit' && req.project
      ? {
          name: req.project.name,
          portfolioCategory: req.project.portfolioCategory,
          status: req.project.status,
          priority: req.project.priority,
          purpose: req.project.purpose,
          expectedOutcome: req.project.expectedOutcome,
          currentState: req.project.currentState,
          nearestResult: req.project.nearestResult,
          nextStep: req.project.nextStep,
        }
      : req.draft
        ? {
            name: req.draft.name,
            portfolioCategory: req.draft.portfolioCategory,
            status: req.draft.status,
            priority: req.draft.priority,
            purpose: req.draft.purpose,
            expectedOutcome: req.draft.expectedOutcome,
            currentState: req.draft.currentState,
            nearestResult: req.draft.nearestResult,
            nextStep: req.draft.nextStep,
          }
        : undefined;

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
          message: 'Gemini вернул пустой ответ. Попробуйте уточнить запрос.',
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
    error: lastClassified?.message ?? 'Не удалось получить структурированный разбор от Gemini.',
  };
}
