import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProjectFieldDiff,
  normalizeAudioMimeType,
  sanitizeProjectAiChatResult,
  sanitizeProjectAiProposal,
  sanitizeProjectAiRefineResult,
  validateProjectAiRequest,
  validateProjectAiSpeakRequest,
} from './projectAiRules';
import { FIELD_LIMITS } from './firestoreValidation';

test('validateProjectAiRequest rejects empty create brief without draft name', () => {
  const res = validateProjectAiRequest({ mode: 'create', brief: '   ' });
  assert.equal(res.ok, false);
});

test('validateProjectAiRequest accepts create brief with draft name only', () => {
  const res = validateProjectAiRequest({
    mode: 'create',
    brief: '',
    draft: { name: 'Запуск В2Б-шлюза', portfolioCategory: 'pilot' },
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.mode, 'create');
    assert.equal(res.data.draft?.name, 'Запуск В2Б-шлюза');
  }
});

test('validateProjectAiRequest requires project snapshot in edit mode', () => {
  const res = validateProjectAiRequest({
    mode: 'edit',
    brief: 'Пересобери этапы',
  });
  assert.equal(res.ok, false);
});

test('validateProjectAiRequest accepts voice audio in chat action without text brief', () => {
  const res = validateProjectAiRequest({
    action: 'chat',
    mode: 'create',
    brief: '',
    audio: {
      dataBase64: 'AAAA',
      mimeType: 'audio/webm;codecs=opus',
    },
    speakReply: true,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.action, 'chat');
    assert.equal(res.data.audio?.mimeType, 'audio/webm');
    assert.equal(res.data.audio?.dataBase64, 'AAAA');
    assert.equal(res.data.speakReply, true);
  }
});

test('validateProjectAiRequest validates assemble and refine requirements', () => {
  assert.equal(
    validateProjectAiRequest({ action: 'assemble', mode: 'create', brief: '' }).ok,
    false
  );
  assert.equal(
    validateProjectAiRequest({
      action: 'assemble',
      mode: 'create',
      brief: '',
      messages: [{ role: 'user', text: 'Запустить биллинг', source: 'voice' }],
    }).ok,
    true
  );
  assert.equal(
    validateProjectAiRequest({
      action: 'refine',
      mode: 'create',
      brief: 'Поставь статус Пилот',
    }).ok,
    false
  );
  assert.equal(
    validateProjectAiRequest({
      action: 'refine',
      mode: 'create',
      brief: 'Поставь статус Пилот',
      currentProposal: { name: 'Биллинг' },
    }).ok,
    true
  );
});

test('validateProjectAiRequest rejects unsupported audio mime type', () => {
  const res = validateProjectAiRequest({
    action: 'chat',
    mode: 'create',
    brief: '',
    audio: {
      dataBase64: 'AAAA',
      mimeType: 'video/mp4',
    },
  });
  assert.equal(res.ok, false);
  assert.equal(normalizeAudioMimeType('audio/mp4;codecs=mp4a.40.2'), 'audio/mp4');
});

test('validateProjectAiSpeakRequest validates and clamps text and voiceName', () => {
  assert.equal(validateProjectAiSpeakRequest({ text: '   ' }).ok, false);
  const okRes = validateProjectAiSpeakRequest({ text: '  Привет,   мир! ', voiceName: 'UnknownVoice' });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.data.text, 'Привет, мир!');
    assert.equal(okRes.data.voiceName, 'Kore');
  }
});

test('sanitizeProjectAiProposal enforces enums, field limits, and deduplication', () => {
  const longName = 'А'.repeat(FIELD_LIMITS.projectNameMax + 50);
  const proposal = sanitizeProjectAiProposal({
    analysisSummary: 'Чёткий план старта.',
    name: longName,
    portfolioCategory: 'invalid_cat',
    status: 'unknown_status',
    priority: -3,
    purpose: 'Проверить спрос за 14 дней',
    expectedOutcome: '3 оплаченных пилота',
    currentState: 'Есть 2 тёплых лида',
    nearestResult: 'Проведено 5 демо-встреч',
    nextStep: 'Отправить оффер первому клиенту',
    stages: [' Этап 1 ', 'этап 1', 'Этап 2', '', 'Этап 3', 'Этап 4', 'Этап 5', 'Этап 6', 'Этап 7'],
    blockers: ['Нет тарифов', 'нет тарифов'],
    risks: [
      { title: 'Долгий цикл согласования', level: 'invalid' },
      { title: 'долгий цикл согласования', level: 'high' },
      { title: 'Нехватка ресурса команды', level: 'high' },
    ],
    firstTasks: ['Составить список 10 клиентов', 'Составить список 10 клиентов', 'Подготовить 1-страничный оффер'],
    blindSpots: ['Не определена минимальная цена пилота'],
    clarifyingQuestions: ['Какой бюджет выделен на пилот?', 'Какой срок у первого чекпоинта?'],
  });

  assert.equal(proposal.name.length, FIELD_LIMITS.projectNameMax);
  assert.equal(proposal.portfolioCategory, 'operating');
  assert.equal(proposal.status, 'active');
  assert.equal(proposal.priority, 1);
  assert.deepEqual(proposal.stages, ['Этап 1', 'Этап 2', 'Этап 3', 'Этап 4', 'Этап 5', 'Этап 6']);
  assert.deepEqual(proposal.blockers, ['Нет тарифов']);
  assert.equal(proposal.risks.length, 2);
  assert.equal(proposal.risks[0].level, 'medium');
  assert.equal(proposal.risks[1].level, 'high');
  assert.deepEqual(proposal.firstTasks, ['Составить список 10 клиентов', 'Подготовить 1-страничный оффер']);
});

test('sanitizeProjectAiChatResult and sanitizeProjectAiRefineResult normalize responses cleanly', () => {
  const chatRes = sanitizeProjectAiChatResult(
    {
      assistantReply: 'Отлично, понял идею. Какой горизонт запуска и бюджет?',
      agreedBrief: {
        titleHint: 'Биллинг для партнёров',
        goal: 'Автоматизировать расчёты',
        horizon: '3 недели',
        constraints: ['Без найма', 'без найма'],
        nextMove: 'Согласовать тарифы',
      },
      openQuestions: ['Бюджет', 'бюджет', 'Ответственный'],
      readyToAssemble: false,
    },
    undefined,
    'Хочу запустить биллинг для партнёров'
  );

  assert.equal(chatRes.transcript, 'Хочу запустить биллинг для партнёров');
  assert.equal(chatRes.agreedBrief.titleHint, 'Биллинг для партнёров');
  assert.deepEqual(chatRes.agreedBrief.constraints, ['Без найма']);
  assert.deepEqual(chatRes.openQuestions, ['Бюджет', 'Ответственный']);
  assert.equal(chatRes.readyToAssemble, false);

  const refineRes = sanitizeProjectAiRefineResult(
    {
      assistantReply: 'Перевёл статус в Пилот и обновил первый шаг.',
      proposal: {
        name: 'Биллинг для партнёров',
        status: 'pilot',
      },
    },
    undefined,
    'Поставь статус Пилот'
  );
  assert.equal(refineRes.transcript, 'Поставь статус Пилот');
  assert.equal(refineRes.proposal.status, 'pilot');
});

test('buildProjectFieldDiff returns only modified fields with readable labels', () => {
  const current = {
    name: 'ИнфраПей',
    portfolioCategory: 'strategic' as const,
    status: 'active' as const,
    priority: 1,
    purpose: 'Старая цель',
    expectedOutcome: 'Старый результат',
    currentState: 'В процессе',
    nearestResult: '',
    nextStep: 'Позвонить в банк',
  };

  const proposal = sanitizeProjectAiProposal({
    name: 'ИнфраПей',
    portfolioCategory: 'strategic',
    status: 'pilot',
    priority: 1,
    purpose: 'Запустить расчётный контур для партнёров',
    expectedOutcome: 'Старый результат',
    currentState: 'В процессе',
    nearestResult: 'Согласован регламент комплаенса',
    nextStep: 'Позвонить в банк',
  });

  const diffs = buildProjectFieldDiff(current, proposal);
  assert.deepEqual(
    diffs.map((d) => d.key),
    ['status', 'purpose', 'nearestResult']
  );
  assert.equal(diffs[0].before, 'Активен');
  assert.equal(diffs[0].after, 'Пилот');
});
