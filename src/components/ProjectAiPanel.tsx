import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CheckSquare,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  buildProjectFieldDiff,
  ProjectAiAgreedBrief,
  ProjectAiChatMessage,
  ProjectAiCurrentProjectSnapshot,
  ProjectAiDraftInput,
  ProjectAiMode,
  ProjectAiPortfolioContextItem,
  ProjectAiProposal,
  ProjectAiRiskLevel,
  ProjectAiVoiceAudio,
  ProjectAiWorkflowStep,
  ProjectDiffFieldKey,
} from '../lib/projectAiRules';
import {
  requestProjectAiAssemble,
  requestProjectAiChat,
  requestProjectAiRefine,
  requestProjectAiSpeech,
} from '../lib/projectAiClient';
import { PortfolioCategory, ProjectStatus } from '../types/weekflow';

export interface ProjectAiApplySelection {
  proposal: ProjectAiProposal;
  selectedDiffKeys: ProjectDiffFieldKey[];
  selectedStages: string[];
  selectedTasks: string[];
  selectedBlockers: string[];
  selectedRisks: { title: string; level: ProjectAiRiskLevel }[];
}

interface ProjectAiPanelProps {
  mode: ProjectAiMode;
  portfolioContext: ProjectAiPortfolioContextItem[];
  draft?: ProjectAiDraftInput;
  currentProject?: ProjectAiCurrentProjectSnapshot;
  onApplyCreateForm?: (selection: ProjectAiApplySelection) => void;
  onCreateDirectly?: (selection: ProjectAiApplySelection) => void;
  onApplyEditSelection?: (selection: ProjectAiApplySelection) => void;
  onCopyToManualEditor?: (proposal: ProjectAiProposal) => void;
  onClose?: () => void;
}

const CREATE_STARTER_CHIPS: { label: string; prompt: string }[] = [
  {
    label: 'Запуск нового пилота',
    prompt: 'Хочу обсудить запуск нового пилотного проекта на 3 недели и проверить спрос.',
  },
  {
    label: 'Систематизировать процесс',
    prompt: 'Нужно продумать новый рабочий проект: давай сначала согласуем цель, сроки и ограничения.',
  },
];

const EDIT_PRESETS: { label: string; prompt: string }[] = [
  {
    label: 'Уточнить цель и шаг',
    prompt: 'Давай обсудим, как сделать цель, ожидаемый результат и ближайший шаг точнее.',
  },
  {
    label: 'Пересобрать этапы и задачи',
    prompt: 'Давай обсудим логику этапов от текущего состояния к финальному результату и наметим следующие шаги.',
  },
  {
    label: 'Проверить риски и блокеры',
    prompt: 'Давай проговорим, какие скрытые риски, узкие места и блокеры мы могли упустить.',
  },
  {
    label: 'Переосмыслить после паузы',
    prompt: 'Давай обсудим текущее положение дел: что отсечь и какой реалистичный ориентир поставить.',
  },
];

const RISK_LEVEL_LABELS: Record<ProjectAiRiskLevel, string> = {
  low: 'Низкий',
  medium: 'Средний',
  orange: 'Повышенный',
  high: 'Высокий',
};

const CATEGORY_LABELS: Record<PortfolioCategory, string> = {
  strategic: 'Стратегический',
  operating: 'Действующий',
  pilot: 'Пилот',
  personal: 'Личное',
};

const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Активен',
  pilot: 'Пилот',
  waiting: 'На паузе / ожидание',
  later: 'На потом',
  completed: 'Завершён',
};

function pickRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Не удалось подготовить аудиозапись к отправке'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Ошибка чтения аудиозаписи'));
    reader.readAsDataURL(blob);
  });
}

function formatTimer(seconds: number): string {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const ProjectAiPanel: React.FC<ProjectAiPanelProps> = ({
  mode,
  portfolioContext,
  draft,
  currentProject,
  onApplyCreateForm,
  onCreateDirectly,
  onApplyEditSelection,
  onCopyToManualEditor,
  onClose,
}) => {
  const [step, setStep] = useState<ProjectAiWorkflowStep>('discuss');

  // Phase 1: Discussion state (NO premature project card)
  const [messages, setMessages] = useState<ProjectAiChatMessage[]>([]);
  const [agreedBrief, setAgreedBrief] = useState<ProjectAiAgreedBrief>({
    titleHint: '',
    goal: '',
    horizon: '',
    constraints: [],
    nextMove: '',
  });
  const [openQuestions, setOpenQuestions] = useState<string[]>([]);
  const [readyToAssemble, setReadyToAssemble] = useState(false);
  const [inputText, setInputText] = useState('');

  // Phase 2 & 3: Assembled proposal + refinement history
  const [proposal, setProposal] = useState<ProjectAiProposal | null>(null);
  const [proposalHistory, setProposalHistory] = useState<ProjectAiProposal[]>([]);
  const [refineNote, setRefineNote] = useState<string | null>(null);
  const [correctionText, setCorrectionText] = useState('');

  // Loading & errors
  const [chatLoading, setChatLoading] = useState(false);
  const [assembleLoading, setAssembleLoading] = useState(false);
  const [refineLoading, setRefineLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Voice recording & TTS state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [ttsLoadingKey, setTtsLoadingKey] = useState<string | null>(null);

  // Selection toggles for Step 2 & Step 3
  const [selectedDiffKeys, setSelectedDiffKeys] = useState<Set<ProjectDiffFieldKey>>(new Set());
  const [selectedStages, setSelectedStages] = useState<Set<number>>(new Set());
  const [selectedTasks, setSelectedTasks] = useState<Set<number>>(new Set());
  const [selectedBlockers, setSelectedBlockers] = useState<Set<number>>(new Set());
  const [selectedRisks, setSelectedRisks] = useState<Set<number>>(new Set());

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const discardRecordingRef = useRef(false);
  const recordingTimerRef = useRef<number | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const mountedRef = useRef(true);

  const isBusy = chatLoading || assembleLoading || refineLoading;

  const stopAudioPlayback = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.src = '';
      audioPlayerRef.current = null;
    }
    setSpeakingKey(null);
  };

  const cleanupRecorder = () => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore stop errors on teardown
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
    setRecordingSeconds(0);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      discardRecordingRef.current = true;
      cleanupRecorder();
      stopAudioPlayback();
    };
  }, []);

  const existingStageTitles = useMemo(
    () => new Set((currentProject?.stages ?? []).map((s) => s.title.trim().toLowerCase())),
    [currentProject]
  );
  const existingTaskTitles = useMemo(
    () => new Set((currentProject?.openTasks ?? []).map((t) => t.title.trim().toLowerCase())),
    [currentProject]
  );
  const existingBlockers = useMemo(
    () => new Set((currentProject?.blockers ?? []).map((b) => b.trim().toLowerCase())),
    [currentProject]
  );
  const existingRiskTitles = useMemo(
    () => new Set((currentProject?.risks ?? []).map((r) => r.title.trim().toLowerCase())),
    [currentProject]
  );

  const candidateStages = useMemo(() => {
    if (!proposal) return [];
    if (mode === 'create') return proposal.stages;
    return proposal.stages.filter((st) => !existingStageTitles.has(st.trim().toLowerCase()));
  }, [proposal, mode, existingStageTitles]);

  const candidateTasks = useMemo(() => {
    if (!proposal) return [];
    if (mode === 'create') return proposal.firstTasks;
    return proposal.firstTasks.filter((t) => !existingTaskTitles.has(t.trim().toLowerCase()));
  }, [proposal, mode, existingTaskTitles]);

  const candidateBlockers = useMemo(() => {
    if (!proposal) return [];
    if (mode === 'create') return proposal.blockers;
    return proposal.blockers.filter((b) => !existingBlockers.has(b.trim().toLowerCase()));
  }, [proposal, mode, existingBlockers]);

  const candidateRisks = useMemo(() => {
    if (!proposal) return [];
    if (mode === 'create') return proposal.risks;
    return proposal.risks.filter((r) => !existingRiskTitles.has(r.title.trim().toLowerCase()));
  }, [proposal, mode, existingRiskTitles]);

  const fieldDiffs = useMemo(() => {
    if (!proposal || mode !== 'edit' || !currentProject) return [];
    return buildProjectFieldDiff(currentProject, proposal);
  }, [proposal, mode, currentProject]);

  const initializeSelections = (nextProposal: ProjectAiProposal) => {
    if (mode === 'edit' && currentProject) {
      const diffs = buildProjectFieldDiff(currentProject, nextProposal);
      setSelectedDiffKeys(new Set(diffs.map((d) => d.key)));
      const newStages = nextProposal.stages.filter(
        (st) => !existingStageTitles.has(st.trim().toLowerCase())
      );
      const newTasks = nextProposal.firstTasks.filter(
        (t) => !existingTaskTitles.has(t.trim().toLowerCase())
      );
      const newBlockers = nextProposal.blockers.filter(
        (b) => !existingBlockers.has(b.trim().toLowerCase())
      );
      const newRisks = nextProposal.risks.filter(
        (r) => !existingRiskTitles.has(r.title.trim().toLowerCase())
      );
      setSelectedStages(new Set(newStages.map((_, i) => i)));
      setSelectedTasks(new Set(newTasks.map((_, i) => i)));
      setSelectedBlockers(new Set(newBlockers.map((_, i) => i)));
      setSelectedRisks(new Set(newRisks.map((_, i) => i)));
    } else {
      setSelectedDiffKeys(new Set());
      setSelectedStages(new Set(nextProposal.stages.map((_, i) => i)));
      setSelectedTasks(new Set(nextProposal.firstTasks.map((_, i) => i)));
      setSelectedBlockers(new Set(nextProposal.blockers.map((_, i) => i)));
      setSelectedRisks(new Set(nextProposal.risks.map((_, i) => i)));
    }
  };

  const playBase64Audio = async (base64: string, mimeType: string, key: string) => {
    stopAudioPlayback();
    const audio = new Audio(`data:${mimeType};base64,${base64}`);
    audioPlayerRef.current = audio;
    setSpeakingKey(key);
    audio.onended = () => {
      if (!mountedRef.current) return;
      setSpeakingKey(null);
      audioPlayerRef.current = null;
    };
    audio.onerror = () => {
      if (!mountedRef.current) return;
      setSpeakingKey(null);
      audioPlayerRef.current = null;
    };
    await audio.play().catch(() => {
      if (mountedRef.current) setSpeakingKey(null);
    });
  };

  const playAssistantSpeech = async (text: string, key: string) => {
    if (!text.trim()) return;
    if (speakingKey === key) {
      stopAudioPlayback();
      return;
    }
    stopAudioPlayback();
    setTtsLoadingKey(key);
    try {
      const { audioBase64, mimeType } = await requestProjectAiSpeech(text);
      if (!mountedRef.current) return;
      await playBase64Audio(audioBase64, mimeType, key);
    } catch {
      if (mountedRef.current) setSpeakingKey(null);
    } finally {
      if (mountedRef.current) setTtsLoadingKey(null);
    }
  };

  const sendChatTurn = async (opts: {
    text?: string;
    audio?: ProjectAiVoiceAudio;
    source: 'voice' | 'text';
  }) => {
    const trimmed = (opts.text ?? '').trim();
    if (!trimmed && !opts.audio) {
      setError('Нажмите на микрофон и проговорите идею или введите текст.');
      return;
    }

    stopAudioPlayback();
    setChatLoading(true);
    setError(null);

    try {
      const res = await requestProjectAiChat({
        action: 'chat',
        mode,
        brief: trimmed,
        draft: mode === 'create' ? draft : undefined,
        project: mode === 'edit' ? currentProject : undefined,
        portfolioContext,
        messages,
        agreedBrief,
        audio: opts.audio,
        speakReply: voiceReplyEnabled,
      });

      if (!mountedRef.current) return;

      const userTurnText = res.transcript || trimmed;
      const nextMessages: ProjectAiChatMessage[] = [
        ...messages,
        { role: 'user', text: userTurnText, source: opts.source },
        { role: 'assistant', text: res.assistantReply, source: 'text' },
      ];
      setMessages(nextMessages);
      setAgreedBrief(res.agreedBrief);
      setOpenQuestions(res.openQuestions);
      setReadyToAssemble(res.readyToAssemble);
      setInputText('');

      if (voiceReplyEnabled && res.replyAudioBase64) {
        void playBase64Audio(
          res.replyAudioBase64,
          res.replyAudioMimeType || 'audio/wav',
          `msg-${nextMessages.length - 1}`
        );
      }
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось продолжить обсуждение с Gemini. Проверьте соединение и повторите.'
      );
    } finally {
      if (mountedRef.current) setChatLoading(false);
    }
  };

  const handleAssembleFromDiscussion = async () => {
    stopAudioPlayback();
    setAssembleLoading(true);
    setError(null);

    try {
      const assembled = await requestProjectAiAssemble({
        action: 'assemble',
        mode,
        brief: inputText.trim(),
        draft: mode === 'create' ? draft : undefined,
        project: mode === 'edit' ? currentProject : undefined,
        portfolioContext,
        messages,
        agreedBrief,
      });

      if (!mountedRef.current) return;
      setProposal(assembled);
      setProposalHistory([]);
      setRefineNote(null);
      initializeSelections(assembled);
      setStep('review');
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось собрать структуру проекта по итогам обсуждения.'
      );
    } finally {
      if (mountedRef.current) setAssembleLoading(false);
    }
  };

  const sendRefineTurn = async (opts: {
    text?: string;
    audio?: ProjectAiVoiceAudio;
  }) => {
    if (!proposal) return;
    const trimmed = (opts.text ?? '').trim();
    if (!trimmed && !opts.audio) {
      setError('Нажмите на микрофон или напишите, что именно скорректировать.');
      return;
    }

    stopAudioPlayback();
    setRefineLoading(true);
    setError(null);

    try {
      const res = await requestProjectAiRefine({
        action: 'refine',
        mode,
        brief: trimmed,
        portfolioContext,
        currentProposal: proposal,
        audio: opts.audio,
        speakReply: voiceReplyEnabled,
      });

      if (!mountedRef.current) return;
      setProposalHistory((prev) => [...prev.slice(-4), proposal]);
      setProposal(res.proposal);
      setRefineNote(res.assistantReply);
      setCorrectionText('');
      initializeSelections(res.proposal);

      if (voiceReplyEnabled && res.replyAudioBase64) {
        void playBase64Audio(
          res.replyAudioBase64,
          res.replyAudioMimeType || 'audio/wav',
          'refine-note'
        );
      }
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setError(
        err instanceof Error ? err.message : 'Не удалось внести корректировку в план проекта.'
      );
    } finally {
      if (mountedRef.current) setRefineLoading(false);
    }
  };

  const handleUndoRefinement = () => {
    if (proposalHistory.length === 0) return;
    const prev = proposalHistory[proposalHistory.length - 1];
    setProposalHistory((hist) => hist.slice(0, -1));
    setProposal(prev);
    setRefineNote('Вернул предыдущую версию плана.');
    initializeSelections(prev);
  };

  const startVoiceRecording = async (isCorrection: boolean) => {
    setError(null);
    stopAudioPlayback();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError(
        'Запись с микрофона недоступна в этом браузере. Напишите ответ текстом ниже или используйте диктовку клавиатуры.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = pickRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      discardRecordingRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const shouldDiscard = discardRecordingRef.current;
        const recordedType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: recordedType });
        audioChunksRef.current = [];

        if (recordingTimerRef.current !== null) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        mediaRecorderRef.current = null;

        if (!mountedRef.current) return;
        setIsRecording(false);
        setRecordingSeconds(0);

        if (shouldDiscard || blob.size === 0) return;

        try {
          const dataBase64 = await blobToBase64(blob);
          if (isCorrection) {
            await sendRefineTurn({ audio: { dataBase64, mimeType: recordedType } });
          } else {
            await sendChatTurn({
              audio: { dataBase64, mimeType: recordedType },
              source: 'voice',
            });
          }
        } catch (err: unknown) {
          if (!mountedRef.current) return;
          setError(
            err instanceof Error ? err.message : 'Не удалось отправить голосовое сообщение.'
          );
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 119) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
              mediaRecorderRef.current.stop();
            }
            return 120;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      cleanupRecorder();
      setError(
        'Нет доступа к микрофону. Разрешите доступ в настройках браузера или продолжите диалог текстом.'
      );
    }
  };

  const stopVoiceRecording = (discard: boolean) => {
    discardRecordingRef.current = discard;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecorder();
    }
  };

  const updateProposalField = <K extends keyof ProjectAiProposal>(
    key: K,
    value: ProjectAiProposal[K]
  ) => {
    setProposal((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const buildSelection = (): ProjectAiApplySelection | null => {
    if (!proposal) return null;
    return {
      proposal,
      selectedDiffKeys: Array.from(selectedDiffKeys),
      selectedStages: candidateStages.filter((_, idx) => selectedStages.has(idx)),
      selectedTasks: candidateTasks.filter((_, idx) => selectedTasks.has(idx)),
      selectedBlockers: candidateBlockers.filter((_, idx) => selectedBlockers.has(idx)),
      selectedRisks: candidateRisks.filter((_, idx) => selectedRisks.has(idx)),
    };
  };

  const toggleIndex = (
    setter: React.Dispatch<React.SetStateAction<Set<number>>>,
    idx: number
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleDiffKey = (key: ProjectDiffFieldKey) => {
    setSelectedDiffKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const hasAgreedNotes = Boolean(
    agreedBrief.titleHint ||
      agreedBrief.goal ||
      agreedBrief.horizon ||
      agreedBrief.constraints.length > 0 ||
      agreedBrief.nextMove
  );

  const stepsMeta: { key: ProjectAiWorkflowStep; num: number; label: string; enabled: boolean }[] = [
    { key: 'discuss', num: 1, label: 'Обсуждение', enabled: true },
    { key: 'review', num: 2, label: 'Корректировка', enabled: Boolean(proposal) },
    {
      key: 'confirm',
      num: 3,
      label: mode === 'create' ? 'Создание' : 'Применение',
      enabled: Boolean(proposal),
    },
  ];

  const handleEnterSubmit = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
    isCorrection: boolean
  ) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isBusy || isRecording) return;
      if (isCorrection) {
        if (correctionText.trim()) void sendRefineTurn({ text: correctionText });
      } else if (inputText.trim()) {
        void sendChatTurn({ text: inputText, source: 'text' });
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Header + Voice Playback Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--wf-ink)]">
              {mode === 'create'
                ? 'Обсуждение и сборка проекта с Gemini'
                : 'Обсуждение и доработка проекта с Gemini'}
            </h3>
            <p className="text-[11px] text-[var(--wf-muted)]">
              {step === 'discuss'
                ? 'Шаг 1. Спокойно обсудите цель, сроки и ограничения голосом — карточка соберётся только по вашей команде'
                : step === 'review'
                  ? 'Шаг 2. Проверьте собранный план и при необходимости внесите точечные корректировки'
                  : 'Шаг 3. Финальное подтверждение перед сохранением в портфель'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setVoiceReplyEnabled((prev) => {
                if (prev) stopAudioPlayback();
                return !prev;
              });
            }}
            aria-pressed={voiceReplyEnabled}
            className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
              voiceReplyEnabled
                ? 'border-[var(--wf-accent)]/45 bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)]'
                : 'border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-muted)]'
            }`}
          >
            {voiceReplyEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>{voiceReplyEnabled ? 'Озвучка вкл.' : 'Без звука'}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={() => {
                stopAudioPlayback();
                cleanupRecorder();
                onClose();
              }}
              className="text-xs font-medium text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer px-1"
            >
              Скрыть
            </button>
          )}
        </div>
      </div>

      {/* 3-Step Workflow Bar */}
      <nav
        aria-label="Этапы согласования проекта"
        className="flex items-center justify-between gap-0.5 sm:grid sm:grid-cols-3 sm:gap-1 bg-[var(--wf-surface-muted)] p-1 rounded-xl"
      >
        {stepsMeta.map((item) => {
          const isActive = step === item.key;
          return (
            <button
              key={item.key}
              type="button"
              disabled={!item.enabled}
              onClick={() => item.enabled && setStep(item.key)}
              className={`min-h-[36px] px-1.5 sm:px-2.5 py-1.5 rounded-lg text-[10.5px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs cursor-default'
                  : item.enabled
                    ? 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer'
                    : 'text-[var(--wf-muted)]/50 cursor-not-allowed'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                  isActive
                    ? 'bg-[var(--wf-accent)] text-white'
                    : item.enabled
                      ? 'bg-[var(--wf-border)] text-[var(--wf-ink)]'
                      : 'bg-[var(--wf-border)]/50 text-[var(--wf-muted)]'
                }`}
              >
                {item.num}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--wf-danger-border)] bg-[var(--wf-danger-bg)] px-3 py-2.5 text-xs text-[var(--wf-danger-text)] flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: PURE CONVERSATION (NO PREMATURE CARD GENERATION) */}
      {step === 'discuss' && (
        <div className="space-y-3">
          {messages.length === 0 ? (
            <div className="rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] p-3.5 space-y-2.5">
              <p className="text-xs sm:text-sm text-[var(--wf-ink)] leading-relaxed">
                {mode === 'create'
                  ? 'Сначала просто проговорите голосом или напишите идею. Мы вместе проясним цель, сроки, ограничения и только потом соберём готовую структуру проекта.'
                  : `Расскажите голосом или текстом, что хочется пересмотреть в проекте «${currentProject?.name}», либо выберите тему для обсуждения:`}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(mode === 'create' ? CREATE_STARTER_CHIPS : EDIT_PRESETS).map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={isBusy || isRecording}
                    onClick={() => void sendChatTurn({ text: chip.prompt, source: 'text' })}
                    className="min-h-[32px] px-2.5 py-1 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:border-[var(--wf-accent)] text-[11px] font-medium text-[var(--wf-ink)] cursor-pointer disabled:opacity-50"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
              {/* Dialogue Thread */}
              <div className="lg:col-span-8 space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  const msgKey = `msg-${idx}`;
                  const isPlaying = speakingKey === msgKey;
                  const isTtsLoading = ttsLoadingKey === msgKey;
                  return (
                    <div
                      key={idx}
                      className={`rounded-xl px-3 py-2.5 text-xs sm:text-sm ${
                        isUser
                          ? 'bg-[var(--wf-accent-soft)]/70 border border-[var(--wf-accent)]/25 text-[var(--wf-ink)] ml-4 sm:ml-8'
                          : 'bg-[var(--wf-bg)] border border-[var(--wf-border)] text-[var(--wf-ink)] mr-4 sm:mr-8 space-y-1.5'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-semibold text-[var(--wf-muted)] flex items-center gap-1">
                          {isUser ? (
                            <>
                              {msg.source === 'voice' && (
                                <Mic className="w-3 h-3 text-[var(--wf-accent-text)]" />
                              )}
                              <span>{msg.source === 'voice' ? 'Вы (голосом)' : 'Вы'}</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3 h-3 text-[var(--wf-accent-text)]" />
                              <span>Gemini</span>
                            </>
                          )}
                        </span>
                        {!isUser && (
                          <button
                            type="button"
                            onClick={() => void playAssistantSpeech(msg.text, msgKey)}
                            disabled={isTtsLoading}
                            aria-label={isPlaying ? 'Остановить озвучку' : 'Прослушать ответ Gemini'}
                            className="text-[11px] font-medium text-[var(--wf-accent-text)] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            {isTtsLoading ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : isPlaying ? (
                              <VolumeX className="w-3 h-3" />
                            ) : (
                              <Volume2 className="w-3 h-3" />
                            )}
                            <span>{isPlaying ? 'Стоп' : 'Озвучить'}</span>
                          </button>
                        )}
                      </div>
                      <p className="leading-relaxed whitespace-pre-line">{msg.text}</p>
                    </div>
                  );
                })}

                {chatLoading && (
                  <div className="rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] px-3 py-2.5 text-xs text-[var(--wf-muted)] flex items-center gap-2 mr-4 sm:mr-8">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--wf-accent-text)]" />
                    <span>Gemini осмысливает реплику…</span>
                  </div>
                )}
              </div>

              {/* Live Agreed Notes Card (Clean summary of conversation, NOT a generated project card) */}
              <aside className="lg:col-span-4 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] p-3 space-y-2 text-xs">
                <p className="text-[11px] font-bold text-[var(--wf-accent-text)]">
                  Зафиксировано в диалоге
                </p>
                {!hasAgreedNotes ? (
                  <p className="text-[11px] text-[var(--wf-muted)]">
                    По мере разговора здесь появятся ключевые договорённости: суть, горизонт и ограничения.
                  </p>
                ) : (
                  <dl className="space-y-1.5 text-[11px]">
                    {agreedBrief.titleHint && (
                      <div>
                        <dt className="text-[var(--wf-muted)] font-medium">Тема:</dt>
                        <dd className="text-[var(--wf-ink)] font-semibold">{agreedBrief.titleHint}</dd>
                      </div>
                    )}
                    {agreedBrief.goal && (
                      <div>
                        <dt className="text-[var(--wf-muted)] font-medium">Цель:</dt>
                        <dd className="text-[var(--wf-ink)]">{agreedBrief.goal}</dd>
                      </div>
                    )}
                    {agreedBrief.horizon && (
                      <div>
                        <dt className="text-[var(--wf-muted)] font-medium">Срок / результат:</dt>
                        <dd className="text-[var(--wf-ink)]">{agreedBrief.horizon}</dd>
                      </div>
                    )}
                    {agreedBrief.constraints.length > 0 && (
                      <div>
                        <dt className="text-[var(--wf-muted)] font-medium">Ограничения:</dt>
                        <dd className="text-[var(--wf-ink)]">
                          {agreedBrief.constraints.join('; ')}
                        </dd>
                      </div>
                    )}
                    {agreedBrief.nextMove && (
                      <div>
                        <dt className="text-[var(--wf-muted)] font-medium">Старт:</dt>
                        <dd className="text-[var(--wf-ink)]">{agreedBrief.nextMove}</dd>
                      </div>
                    )}
                  </dl>
                )}

                {openQuestions.length > 0 && (
                  <div className="pt-2 border-t border-[var(--wf-surface-muted)] space-y-1">
                    <p className="text-[11px] font-semibold text-[var(--wf-muted)]">Ещё обсудить:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[var(--wf-ink)]">
                      {openQuestions.map((q, i) => (
                        <li key={i}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </aside>
            </div>
          )}

          {/* Active Voice Recorder Bar OR Standard Input Bar */}
          {isRecording ? (
            <div className="rounded-xl border border-red-400/50 bg-red-500/10 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
                <span className="text-xs sm:text-sm font-semibold text-[var(--wf-ink)] tabular-nums">
                  Идёт запись голоса · {formatTimer(recordingSeconds)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(true)}
                  className="min-h-[36px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs font-medium text-[var(--wf-muted)] cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(false)}
                  className="min-h-[36px] px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <MicOff className="w-3.5 h-3.5" />
                  <span>Остановить и отправить</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void startVoiceRecording(false)}
                className="min-h-[42px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-50"
              >
                <Mic className="w-4 h-4" />
                <span>{messages.length === 0 ? 'Говорить с Gemini' : 'Ответить голосом'}</span>
              </button>

              <div className="flex-1 min-w-0 flex gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => handleEnterSubmit(e, false)}
                  disabled={isBusy}
                  placeholder={
                    messages.length === 0
                      ? 'Или напишите идею / запрос для обсуждения…'
                      : 'Или уточните голосом / текстом…'
                  }
                  className="flex-1 min-w-0 h-[42px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs sm:text-sm text-[var(--wf-ink)]"
                />
                <button
                  type="button"
                  disabled={isBusy || !inputText.trim()}
                  onClick={() => void sendChatTurn({ text: inputText, source: 'text' })}
                  aria-label="Отправить сообщение в обсуждение"
                  className="min-h-[42px] px-3.5 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Отправить</span>
                </button>
              </div>
            </div>
          )}

          {/* Explicit Assembly Trigger — ONLY happens when user asks to assemble from the discussion */}
          {messages.length > 0 && (
            <div
              className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2.5 ${
                readyToAssemble
                  ? 'border-[var(--wf-accent)]/45 bg-[var(--wf-accent-soft)]/70'
                  : 'border-[var(--wf-border)] bg-[var(--wf-bg)]'
              }`}
            >
              <div className="text-xs">
                <p className="font-semibold text-[var(--wf-ink)]">
                  {readyToAssemble
                    ? 'Ключевые вводные согласованы — можно собирать проект'
                    : 'Можно продолжить диалог или уже собрать структуру'}
                </p>
                <p className="text-[11px] text-[var(--wf-muted)]">
                  {readyToAssemble
                    ? 'Gemini один раз глубоко соберёт карточку, этапы и риски по всему диалогу.'
                    : 'Если чувствуете, что уже всё обсудили, нажмите кнопку справа.'}
                </p>
              </div>

              <button
                type="button"
                disabled={isBusy || isRecording}
                onClick={() => void handleAssembleFromDiscussion()}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50 ${
                  readyToAssemble
                    ? 'bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] hover:opacity-90'
                    : 'border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] hover:border-[var(--wf-accent)]'
                }`}
              >
                {assembleLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Собираю проект…</span>
                  </>
                ) : (
                  <>
                    <span>Собрать план проекта</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: ASSEMBLED PLAN & TARGETED REFINEMENT */}
      {step === 'review' && proposal && (
        <div className="space-y-3.5">
          {/* Voice / Text Correction Bar */}
          <div className="rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-accent)]/35 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[var(--wf-ink)]">
                Точечная корректировка плана (голосом или текстом)
              </p>
              {proposalHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleUndoRefinement}
                  className="text-[11px] font-semibold text-[var(--wf-accent-text)] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Отменить последнюю правку</span>
                </button>
              )}
            </div>

            {isRecording ? (
              <div className="rounded-xl border border-red-400/50 bg-red-500/10 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
                  <span className="text-xs font-semibold text-[var(--wf-ink)] tabular-nums">
                    Запись правки · {formatTimer(recordingSeconds)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(true)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-muted)] cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(false)}
                    className="min-h-[34px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <MicOff className="w-3.5 h-3.5" />
                    <span>Применить голос</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void startVoiceRecording(true)}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Поправить голосом</span>
                </button>
                <div className="flex-1 min-w-0 flex gap-2">
                  <input
                    type="text"
                    value={correctionText}
                    onChange={(e) => setCorrectionText(e.target.value)}
                    onKeyDown={(e) => handleEnterSubmit(e, true)}
                    disabled={isBusy}
                    placeholder="Например: переведи в Пилот, убери лишний этап…"
                    className="flex-1 min-w-0 h-[38px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  />
                  <button
                    type="button"
                    disabled={isBusy || !correctionText.trim()}
                    onClick={() => void sendRefineTurn({ text: correctionText })}
                    aria-label="Скорректировать план"
                    className="min-h-[38px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:border-[var(--wf-accent)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 cursor-pointer disabled:opacity-45 shrink-0"
                  >
                    {refineLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">Скорректировать</span>
                    <span className="sm:hidden">Править</span>
                  </button>
                </div>
              </div>
            )}

            {refineNote && (
              <div className="rounded-lg bg-[var(--wf-surface)] border border-[var(--wf-border)] px-3 py-2 text-xs text-[var(--wf-ink)] flex items-center justify-between gap-2">
                <span>{refineNote}</span>
                <button
                  type="button"
                  onClick={() => void playAssistantSpeech(refineNote, 'refine-note')}
                  className="text-[11px] font-medium text-[var(--wf-accent-text)] hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {speakingKey === 'refine-note' ? (
                    <VolumeX className="w-3 h-3" />
                  ) : (
                    <Volume2 className="w-3 h-3" />
                  )}
                  <span>{speakingKey === 'refine-note' ? 'Стоп' : 'Озвучить'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Summary Note */}
          <div className="rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] p-3 space-y-1">
            <p className="text-[11px] font-semibold text-[var(--wf-accent-text)]">Итог сборки по диалогу</p>
            <p className="text-xs sm:text-sm text-[var(--wf-ink)] leading-relaxed">
              {proposal.analysisSummary}
            </p>
          </div>

          {/* Editable Create Fields vs Edit Diffs */}
          {mode === 'create' ? (
            <div className="rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] p-3 space-y-2.5 text-xs">
              <p className="text-xs font-bold text-[var(--wf-ink)]">Основные параметры (можно поправить руками)</p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[var(--wf-muted)] mb-1">Название</label>
                  <input
                    type="text"
                    value={proposal.name}
                    onChange={(e) => updateProposalField('name', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.preventDefault();
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--wf-muted)] mb-1">Категория</label>
                  <select
                    value={proposal.portfolioCategory}
                    onChange={(e) =>
                      updateProposalField('portfolioCategory', e.target.value as PortfolioCategory)
                    }
                    className="w-full h-9 px-2 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  >
                    <option value="strategic">Стратегический</option>
                    <option value="operating">Действующий</option>
                    <option value="pilot">Пилот</option>
                    <option value="personal">Личное</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--wf-muted)] mb-1">Статус</label>
                    <select
                      value={proposal.status}
                      onChange={(e) => updateProposalField('status', e.target.value as ProjectStatus)}
                      className="w-full h-9 px-1.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[11px] text-[var(--wf-ink)]"
                    >
                      <option value="active">Активен</option>
                      <option value="pilot">Пилот</option>
                      <option value="waiting">Ожидание</option>
                      <option value="later">На потом</option>
                      <option value="completed">Завершён</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--wf-muted)] mb-1">Приор.</label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={proposal.priority}
                      onChange={(e) =>
                        updateProposalField('priority', Math.max(1, Number(e.target.value) || 1))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.preventDefault();
                      }}
                      className="w-full h-9 px-2 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--wf-muted)] mb-1">Суть и цель</label>
                  <textarea
                    rows={3}
                    value={proposal.purpose}
                    onChange={(e) => updateProposalField('purpose', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] leading-relaxed"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--wf-muted)] mb-1">
                    Ожидаемый результат
                  </label>
                  <textarea
                    rows={3}
                    value={proposal.expectedOutcome}
                    onChange={(e) => updateProposalField('expectedOutcome', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] leading-relaxed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--wf-muted)] mb-1">
                    Ближайший чекпоинт
                  </label>
                  <textarea
                    rows={2}
                    value={proposal.nearestResult}
                    onChange={(e) => updateProposalField('nearestResult', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] leading-relaxed"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--wf-muted)] mb-1">Первый шаг</label>
                  <textarea
                    rows={2}
                    value={proposal.nextStep}
                    onChange={(e) => updateProposalField('nextStep', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] leading-relaxed"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] p-3 space-y-2">
              <p className="text-xs font-bold text-[var(--wf-ink)]">
                Предлагаемые изменения полей ({fieldDiffs.length})
              </p>
              {fieldDiffs.length === 0 ? (
                <p className="text-xs text-[var(--wf-muted)]">
                  Базовые текстовые поля не менялись — дополнения ниже в этапах, рисках и задачах.
                </p>
              ) : (
                <div className="space-y-2">
                  {fieldDiffs.map((diff) => {
                    const checked = selectedDiffKeys.has(diff.key);
                    return (
                      <button
                        key={diff.key}
                        type="button"
                        onClick={() => toggleDiffKey(diff.key)}
                        className="w-full text-left rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:border-[var(--wf-accent)] p-2.5 flex items-start gap-2 cursor-pointer"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--wf-muted)] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 space-y-1 text-xs">
                          <span className="font-semibold text-[var(--wf-ink)] block">{diff.label}</span>
                          <p className="text-[var(--wf-muted)] line-through">{diff.before}</p>
                          <p className="text-[var(--wf-ink)] font-medium">{diff.after}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Stages, tasks, risks, blockers checklists */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {candidateStages.length > 0 && (
              <div className="rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] p-3 space-y-2">
                <p className="text-xs font-bold text-[var(--wf-ink)]">
                  {mode === 'create' ? 'Этапы проекта' : 'Добавить этапы'} ({candidateStages.length})
                </p>
                <div className="space-y-1.5">
                  {candidateStages.map((stage, idx) => {
                    const checked = selectedStages.has(idx);
                    return (
                      <button
                        key={`${stage}-${idx}`}
                        type="button"
                        onClick={() => toggleIndex(setSelectedStages, idx)}
                        className="w-full text-left flex items-start gap-2 text-xs text-[var(--wf-ink)] cursor-pointer py-0.5"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--wf-muted)] shrink-0 mt-0.5" />
                        )}
                        <span>{stage}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {candidateTasks.length > 0 && (
              <div className="rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] p-3 space-y-2">
                <p className="text-xs font-bold text-[var(--wf-ink)]">
                  {mode === 'create' ? 'Первые задачи' : 'Добавить задачи в работу'} ({candidateTasks.length})
                </p>
                <div className="space-y-1.5">
                  {candidateTasks.map((taskTitle, idx) => {
                    const checked = selectedTasks.has(idx);
                    return (
                      <button
                        key={`${taskTitle}-${idx}`}
                        type="button"
                        onClick={() => toggleIndex(setSelectedTasks, idx)}
                        className="w-full text-left flex items-start gap-2 text-xs text-[var(--wf-ink)] cursor-pointer py-0.5"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--wf-muted)] shrink-0 mt-0.5" />
                        )}
                        <span>{taskTitle}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {candidateRisks.length > 0 && (
              <div className="rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] p-3 space-y-2">
                <p className="text-xs font-bold text-[var(--wf-ink)]">
                  Риски ({candidateRisks.length})
                </p>
                <div className="space-y-1.5">
                  {candidateRisks.map((risk, idx) => {
                    const checked = selectedRisks.has(idx);
                    return (
                      <button
                        key={`${risk.title}-${idx}`}
                        type="button"
                        onClick={() => toggleIndex(setSelectedRisks, idx)}
                        className="w-full text-left flex items-start gap-2 text-xs text-[var(--wf-ink)] cursor-pointer py-0.5"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--wf-muted)] shrink-0 mt-0.5" />
                        )}
                        <span>
                          {risk.title}{' '}
                          <span className="text-[11px] text-[var(--wf-muted)]">
                            ({RISK_LEVEL_LABELS[risk.level]})
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {candidateBlockers.length > 0 && (
              <div className="rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] p-3 space-y-2">
                <p className="text-xs font-bold text-[var(--wf-ink)]">
                  Блокеры и ограничения ({candidateBlockers.length})
                </p>
                <div className="space-y-1.5">
                  {candidateBlockers.map((blocker, idx) => {
                    const checked = selectedBlockers.has(idx);
                    return (
                      <button
                        key={`${blocker}-${idx}`}
                        type="button"
                        onClick={() => toggleIndex(setSelectedBlockers, idx)}
                        className="w-full text-left flex items-start gap-2 text-xs text-[var(--wf-ink)] cursor-pointer py-0.5"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--wf-muted)] shrink-0 mt-0.5" />
                        )}
                        <span>{blocker}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {proposal.blindSpots.length > 0 && (
            <div className="rounded-xl bg-[var(--wf-warn-bg)] border border-[var(--wf-warn-border)] p-3 space-y-1.5">
              <p className="text-xs font-semibold text-[var(--wf-warn-text)] flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Что проверить (слепые пятна)</span>
              </p>
              <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--wf-warn-text)]">
                {proposal.blindSpots.map((spot, i) => (
                  <li key={i}>{spot}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Step 2 Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setStep('discuss')}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Назад к обсуждению</span>
            </button>

            <button
              type="button"
              onClick={() => setStep('confirm')}
              className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <span>{mode === 'create' ? 'Согласовано: к созданию' : 'Согласовано: к применению'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: FINAL CREATION / APPLY CONFIRMATION */}
      {step === 'confirm' && proposal && (
        <div className="space-y-3.5">
          <div className="rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-accent)]/40 p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 text-[var(--wf-accent-text)] font-bold">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {mode === 'create'
                  ? 'Всё согласовано — проверьте карточку перед созданием'
                  : 'Всё согласовано — проверьте изменения перед сохранением'}
              </span>
            </div>

            <div className="space-y-1.5 pt-1 border-t border-[var(--wf-surface-muted)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--wf-ink)]">{proposal.name}</span>
                <span className="text-[11px] font-semibold text-[var(--wf-accent-text)]">
                  {CATEGORY_LABELS[proposal.portfolioCategory]} · {STATUS_LABELS[proposal.status]} · Приоритет №
                  {proposal.priority}
                </span>
              </div>
              {proposal.purpose && (
                <p className="text-[var(--wf-ink)]">
                  <strong className="text-[var(--wf-muted)]">Цель:</strong> {proposal.purpose}
                </p>
              )}
              {proposal.expectedOutcome && (
                <p className="text-[var(--wf-ink)]">
                  <strong className="text-[var(--wf-muted)]">Результат:</strong> {proposal.expectedOutcome}
                </p>
              )}
              {proposal.nextStep && (
                <p className="text-[var(--wf-ink)]">
                  <strong className="text-[var(--wf-muted)]">Первый шаг:</strong> {proposal.nextStep}
                </p>
              )}
              <p className="text-[11px] text-[var(--wf-muted)] pt-1 tabular-nums">
                {mode === 'edit' ? `Полей к обновлению: ${selectedDiffKeys.size} · ` : ''}
                Этапов: {selectedStages.size} · Задач: {selectedTasks.size} · Рисков: {selectedRisks.size} ·
                Блокеров: {selectedBlockers.size}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setStep('review')}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>К корректировке</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {mode === 'create' ? (
                <>
                  {onApplyCreateForm && (
                    <button
                      type="button"
                      onClick={() => {
                        const sel = buildSelection();
                        if (sel) onApplyCreateForm(sel);
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-surface-muted)] text-xs font-semibold text-[var(--wf-ink)] cursor-pointer"
                    >
                      Перенести в ручную форму
                    </button>
                  )}
                  {onCreateDirectly && (
                    <button
                      type="button"
                      onClick={() => {
                        const sel = buildSelection();
                        if (sel) onCreateDirectly(sel);
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Создать проект</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  {onCopyToManualEditor && (
                    <button
                      type="button"
                      onClick={() => onCopyToManualEditor(proposal)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-surface-muted)] text-xs font-semibold text-[var(--wf-ink)] cursor-pointer"
                    >
                      Открыть в ручном редакторе
                    </button>
                  )}
                  {onApplyEditSelection && (
                    <button
                      type="button"
                      onClick={() => {
                        const sel = buildSelection();
                        if (sel) onApplyEditSelection(sel);
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Применить изменения</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
