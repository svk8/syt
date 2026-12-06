import { Person, PlannedPeriod, Project, Task, VoiceProposalItem, WeekDayKey } from '../types/weekflow';

const DAY_ALIASES: { pattern: RegExp; day: WeekDayKey; label: string }[] = [
  { pattern: /(?:^|[^а-яё])(понедельник[а-яё]*|пн)(?:$|[^а-яё])/i, day: 'mon', label: 'понедельник' },
  { pattern: /(?:^|[^а-яё])(вторник[а-яё]*|вт)(?:$|[^а-яё])/i, day: 'tue', label: 'вторник' },
  { pattern: /(?:^|[^а-яё])(сред[ауеы]|ср)(?:$|[^а-яё])/i, day: 'wed', label: 'среду' },
  { pattern: /(?:^|[^а-яё])(четверг[а-яё]*|чт)(?:$|[^а-яё])/i, day: 'thu', label: 'четверг' },
  { pattern: /(?:^|[^а-яё])(пятниц[а-яё]*|пт)(?:$|[^а-яё])/i, day: 'fri', label: 'пятницу' },
  { pattern: /(?:^|[^а-яё])(суббот[а-яё]*|сб)(?:$|[^а-яё])/i, day: 'sat', label: 'субботу' },
  { pattern: /(?:^|[^а-яё])(воскресень[а-яё]*|вс)(?:$|[^а-яё])/i, day: 'sun', label: 'воскресенье' },
  { pattern: /(?:^|[^а-яё])сегодня(?:$|[^а-яё])/i, day: 'sat', label: 'сегодня (субботу)' },
  { pattern: /(?:^|[^а-яё])завтра(?:$|[^а-яё])/i, day: 'sun', label: 'завтра (воскресенье)' },
];

export function detectDayKey(text: string): { day?: WeekDayKey; label?: string } {
  for (const entry of DAY_ALIASES) {
    if (entry.pattern.test(text)) {
      return { day: entry.day, label: entry.label };
    }
  }
  return {};
}

export function detectProjectId(text: string, projects: Project[]): string | null {
  const lower = text.toLowerCase();
  if (/(инфрап[еэ]й|ткб|esb|есб|alfabroker|альфаброкер|qr|акул|vaultody|совкомбанк)/i.test(lower)) {
    return projects.find((p) => p.id === 'proj-infrapay')?.id ?? null;
  }
  if (/(разрыв|трейдинг|отбить)/i.test(lower)) {
    return projects.find((p) => p.id === 'proj-razryv')?.id ?? null;
  }
  if (/(карт[а-яё]*|l-card|visa|пилот|питер|аркади[йя])/i.test(lower)) {
    return projects.find((p) => p.id === 'proj-cards-pilot')?.id ?? null;
  }
  if (/(вэд|invest|инвест|цб|блокировк|оранжев)/i.test(lower)) {
    return projects.find((p) => p.id === 'proj-ved')?.id ?? null;
  }
  if (/(личн|свобод|деньги|финанс|цел[иь]|итоги недели|usdt|зп)/i.test(lower)) {
    return projects.find((p) => p.id === 'proj-personal')?.id ?? null;
  }
  return null;
}

function detectTime(text: string): string | undefined {
  const match = text.match(/(?:^|\s)(?:в\s*)?(\d{1,2})[:.](\d{2})(?:$|[^\d])/i);
  if (match) {
    const h = match[1].padStart(2, '0');
    const m = match[2];
    return `${h}:${m}`;
  }
  const hourOnly = text.match(/(?:^|\s)в\s*(\d{1,2})\s*(?:час[а-яё]*|утр[а-яё]*|вечер[а-яё]*|дня)?(?=$|\s|,)/i);
  if (hourOnly) {
    const num = Number(hourOnly[1]);
    if (num >= 7 && num <= 23) {
      return `${String(num).padStart(2, '0')}:00`;
    }
  }
  return undefined;
}

function detectAssignee(text: string, people: Person[]): string | undefined {
  const lower = text.toLowerCase();
  for (const person of people) {
    if (person.isOwner) continue;
    const stem = person.name.slice(0, 4).toLowerCase();
    if (lower.includes(stem)) {
      return person.name;
    }
  }
  return undefined;
}

function splitClauses(rawText: string): string[] {
  const normalized = rawText
    .replace(/\r?\n+/g, '; ')
    .replace(/,\s*(?:а ещё|а также|ещё|и ещё|плюс|также)\s+/gi, '; ')
    .replace(/,\s*и\s+(?=(?:идея|задача|заметка|поручи|поставь|добавь|перенеси|в\s+[а-яё]+|завтра|сегодня))/gi, '; ')
    .replace(/\.\s+/g, '; ');

  return normalized
    .split(';')
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 2);
}

export function parseVoiceCommand(
  rawText: string,
  currentTasks: Task[],
  projects: Project[],
  people: Person[]
): VoiceProposalItem[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const clauses = splitClauses(trimmed);
  const proposals: VoiceProposalItem[] = [];

  clauses.forEach((clause, idx) => {
    const lower = clause.toLowerCase();

    // 1. Check for schedule modification / rescheduling command
    const moveMatch = clause.match(
      /перенес[а-яё]*\s+(.+?)\s+с[о]?\s+([а-яё]+)\s+на\s+([а-яё]+)/i
    );
    if (moveMatch || /перенес[а-яё]*\s+.*на\s+/i.test(lower)) {
      const fromDay = moveMatch ? detectDayKey(moveMatch[2]).day : undefined;
      const toInfo = moveMatch ? detectDayKey(moveMatch[3]) : detectDayKey(clause);
      const onlyNonUrgent = /несрочн/i.test(lower);

      const affected = currentTasks.filter((t) => {
        if (t.status === 'done' || t.status === 'closed') return false;
        if (fromDay && t.plannedDay !== fromDay) return false;
        if (onlyNonUrgent && (t.isMainResult || t.isFocus)) return false;
        return Boolean(fromDay);
      });

      const fallbackAffected =
        affected.length > 0
          ? affected
          : fromDay
            ? currentTasks.filter(
                (t) => t.plannedDay === fromDay && t.status !== 'done' && t.status !== 'closed'
              )
            : [];

      proposals.push({
        id: `vp-${idx}-${Date.now()}`,
        selected: true,
        kind: 'reschedule',
        title: clause.charAt(0).toUpperCase() + clause.slice(1),
        projectId: null,
        plannedPeriod: 'this_week',
        rescheduleFromDay: fromDay,
        rescheduleToDay: toInfo.day ?? 'fri',
        onlyNonUrgent,
        affectedTaskIds: fallbackAffected.map((t) => t.id),
        rationale:
          fallbackAffected.length > 0
            ? `Будет перенесён личный план по ${fallbackAffected.length} задачам (исходные дедлайны сохранятся)`
            : 'На выбранный исходный день подходящих задач не найдено — проверьте выбор перед применением',
      });
      return;
    }

    const projectId = detectProjectId(clause, projects);
    const dayInfo = detectDayKey(clause);
    const startTime = detectTime(clause);
    const assigneeName = detectAssignee(clause, people);

    // 2. Check for meeting / schedule slot
    if (/(созвон|встреч|звонок|колле|синк)/i.test(lower) || (dayInfo.day && startTime)) {
      const cleanTitle = clause
        .replace(/^(поставь|добавь|запланируй|назначь)\s+/i, '')
        .trim();
      proposals.push({
        id: `vp-${idx}-${Date.now()}`,
        selected: true,
        kind: 'meeting',
        title: cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1),
        projectId,
        dayKey: dayInfo.day ?? 'mon',
        plannedPeriod: 'this_week',
        startTime: startTime ?? '14:00',
        rationale: `Слот в расписание недели (${dayInfo.label ?? 'понедельник'}${startTime ? `, ${startTime}` : ''})`,
      });
      return;
    }

    // 3. Check for delegation
    if (/(поручи|переда|делегир)/i.test(lower) || (assigneeName && !/созвон|встреч/i.test(lower))) {
      const cleanTitle = clause.replace(/^(поручи|передай|делегируй)\s+/i, '').trim();
      proposals.push({
        id: `vp-${idx}-${Date.now()}`,
        selected: true,
        kind: 'delegation',
        title: cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1),
        projectId,
        dayKey: dayInfo.day,
        plannedPeriod: dayInfo.day ? 'this_week' : 'next_week',
        assigneeName: assigneeName ?? 'Уточнить исполнителя',
        rationale: `Поручение для: ${assigneeName ?? 'выбор ответственного'}`,
      });
      return;
    }

    // 4. Check for idea / later
    if (/(потом|идея|на потом|подумать позже)/i.test(lower)) {
      const cleanTitle = clause.replace(/^(идея\s*(?:в\s*потом)?[:\s-]*|потом[:\s-]*)/i, '').trim();
      proposals.push({
        id: `vp-${idx}-${Date.now()}`,
        selected: true,
        kind: 'idea_later',
        title: cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1),
        projectId,
        plannedPeriod: 'unscheduled',
        rationale: 'Сохранить в «Потом» без создания нового проекта',
      });
      return;
    }

    // 5. Check for project note
    if (/^(заметка|апдейт|мысль)(?:$|[^а-яё])/i.test(lower)) {
      const cleanTitle = clause.replace(/^(заметка|апдейт|мысль)\s*(?:в|по)?\s*/i, '').trim();
      proposals.push({
        id: `vp-${idx}-${Date.now()}`,
        selected: true,
        kind: 'project_note',
        title: cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1),
        projectId,
        plannedPeriod: 'unscheduled',
        rationale: projectId ? 'Заметка к проекту' : 'Заметка в «Поток»',
      });
      return;
    }

    // 6. Default: task
    const plannedPeriod: PlannedPeriod =
      dayInfo.day === 'sat'
        ? 'today'
        : dayInfo.day
          ? 'this_week'
          : 'unscheduled';

    const cleanTitle = clause.replace(/^(задача|напомни|сделать|надо)\s+/i, '').trim();
    proposals.push({
      id: `vp-${idx}-${Date.now()}`,
      selected: true,
      kind: 'task',
      title: cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1),
      projectId,
      dayKey: dayInfo.day,
      plannedPeriod,
      rationale: dayInfo.day
        ? `Задача на ${dayInfo.label}`
        : projectId
          ? 'Задача с привязкой к проекту'
          : 'Новая запись в «Поток»',
    });
  });

  return proposals;
}
