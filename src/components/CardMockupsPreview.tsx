import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Maximize2, Moon, Sun, X } from 'lucide-react';
import borderNewBreathingHalo from '../assets/images/border_new_breathing_halo_1796852796952.jpg';
import borderNewRailShimmer from '../assets/images/border_new_rail_shimmer_1796852797480.jpg';
import borderNewCometStreak from '../assets/images/border_new_comet_streak_1796852799591.jpg';
import borderNewDoubleHairline from '../assets/images/border_new_double_hairline_1796852798271.jpg';
import borderBeamSweep from '../assets/images/border_beam_sweep_1796852260837.jpg';
import borderDuotoneFlow from '../assets/images/border_duotone_flow_1796852262235.jpg';
import borderCornerArc from '../assets/images/border_corner_arc_1796852262450.jpg';
import borderDualPulse from '../assets/images/border_dual_pulse_1796852263171.jpg';
import borderPearlIridescent from '../assets/images/border_pearl_iridescent_1796852263930.jpg';
import { PALETTE_PRESETS, PaletteId, PaletteTokens, ThemeMode } from '../lib/palettes';

type BorderPreviewKind =
  | 'dual'
  | 'halo'
  | 'rail'
  | 'comet'
  | 'double'
  | 'beam'
  | 'duotone'
  | 'corners'
  | 'pearl';

interface BorderMockupItem {
  id: string;
  kind: BorderPreviewKind;
  title: string;
  description: string;
  motionNote: string;
  badgeTone?: 'active' | 'new' | 'default';
  src: string;
}

const ACTIVE_VARIANT: BorderMockupItem = {
  id: '4',
  kind: 'dual',
  title: '4. Двойная световая волна по периметру (−20% скорости)',
  description:
    'Применено сейчас на главном экране: два симметричных светлых блика в оттенках текущей палитры неспешно движутся навстречу друг другу.',
  motionNote: 'Оборот 8.1 сек · уже активно в приложении',
  badgeTone: 'active',
  src: borderDualPulse,
};

const NEW_FOUR_VARIANTS: BorderMockupItem[] = [
  {
    id: 'N1',
    kind: 'halo',
    title: 'Н1. Дышащий световой ореол контура',
    description:
      'Спокойный 1.5px акцентный контур с мягким синхронным «дыханием» внешнего сияния по всему скруглённому периметру.',
    motionNote: 'Цикл 6.0 сек · спокойный ореол',
    badgeTone: 'new',
    src: borderNewBreathingHalo,
  },
  {
    id: 'N2',
    kind: 'rail',
    title: 'Н2. Горизонтальный перелив верхней и нижней кромок',
    description:
      'Боковые стороны остаются спокойными, а вдоль верхней и нижней линий плавно перекатывается мягкая акцентная волна.',
    motionNote: 'Цикл 7.5 сек · рельсовый перелив',
    badgeTone: 'new',
    src: borderNewRailShimmer,
  },
  {
    id: 'N3',
    kind: 'comet',
    title: 'Н3. Одиночная комета с тающим шлейфом',
    description:
      'Один аккуратный акцентный штрих с мягко затухающим хвостом неспешно скользит по тонкому нейтральному контуру.',
    motionNote: 'Оборот 9.0 сек · мягкий шлейф',
    badgeTone: 'new',
    src: borderNewCometStreak,
  },
  {
    id: 'N4',
    kind: 'double',
    title: 'Н4. Двойная ювелирная рамка со встречным градиентом',
    description:
      'Внешняя тонкая рамка + внутренняя окантовка на отступе 3px с еле заметным встречным переливом оттенков палитры.',
    motionNote: 'Цикл 10.0 сек · двойной контур',
    badgeTone: 'new',
    src: borderNewDoubleHairline,
  },
];

const PREVIOUS_BORDER_VARIANTS: BorderMockupItem[] = [
  {
    id: '1',
    kind: 'beam',
    title: '1. Световой луч по контуру (border-beam)',
    description: 'По спокойной нейтральной рамке плавно скользит один мягкий акцентный луч.',
    motionNote: 'Оборот 7.5 сек',
    src: borderBeamSweep,
  },
  {
    id: '2',
    kind: 'duotone',
    title: '2. Двухцветный перелив палитры',
    description: 'Весь 1.5px контур плавно перетекает между акцентом и тёмным тоном навигации.',
    motionNote: 'Цикл 7.0 сек',
    src: borderDuotoneFlow,
  },
  {
    id: '3',
    kind: 'corners',
    title: '3. Диагональный перелив противоположных углов',
    description: 'Прямые грани спокойные, а две мягкие цветные дуги скользят по диагональным углам.',
    motionNote: 'Оборот 11 сек',
    src: borderCornerArc,
  },
  {
    id: '5',
    kind: 'pearl',
    title: '5. Перламутровый многоцветный перелив',
    description: 'Тонкий благородный перелив с мятным и ледяным отблеском поверх оттенков палитры.',
    motionNote: 'Цикл 9.5 сек',
    src: borderPearlIridescent,
  },
];

function buildPaletteStyleVars(tokens: PaletteTokens): React.CSSProperties {
  return {
    '--wf-bg': tokens.bg,
    '--wf-surface': tokens.surface,
    '--wf-surface-muted': tokens.surfaceMuted,
    '--wf-border': tokens.border,
    '--wf-ink': tokens.ink,
    '--wf-muted': tokens.muted,
    '--wf-accent': tokens.accent,
    '--wf-accent-hover': tokens.accentHover,
    '--wf-accent-soft': tokens.accentSoft,
    '--wf-accent-text': tokens.accentText,
    '--wf-nav-active-bg': tokens.navActiveBg,
    '--wf-nav-active-text': tokens.navActiveText,
  } as React.CSSProperties;
}

const MockupCardBody: React.FC = () => (
  <>
    <div className="flex items-center justify-between gap-2 mb-2">
      <span className="text-sm font-bold text-[var(--wf-accent-text)]">Главное сегодня</span>
      <span className="text-xs text-[var(--wf-muted)]">ИнфраПей</span>
    </div>

    <p className="text-[15px] font-bold text-[var(--wf-ink)] leading-snug mb-2.5">
      Проработать договорную связку ТКБ–AlfaBroker и ТКБ–ESB
    </p>

    <div className="flex items-center gap-2 rounded-xl bg-[var(--wf-surface-muted)] px-3 py-2 text-xs text-[var(--wf-ink)] mb-3">
      <ArrowRight className="w-3.5 h-3.5 text-[var(--wf-muted)] shrink-0" />
      <span className="truncate">
        <strong>Ближайшее действие:</strong> Свести открытые юридические вопросы
      </span>
    </div>

    <div className="flex items-center gap-2">
      <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--wf-accent)] text-white text-xs font-medium">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Выполнить
      </span>
      <span className="inline-flex items-center px-3 py-1.5 rounded-xl bg-[var(--wf-surface)] border border-[var(--wf-border)] text-xs font-medium text-[var(--wf-ink)]">
        Открыть
      </span>
    </div>
  </>
);

const LiveBorderCard: React.FC<{
  kind: BorderPreviewKind;
  tokens: PaletteTokens;
}> = ({ kind, tokens }) => {
  const renderCard = () => {
    if (kind === 'halo') {
      return (
        <section className="relative rounded-2xl bg-[var(--wf-surface)] p-4 wf-border-breathing-halo">
          <MockupCardBody />
        </section>
      );
    }

    if (kind === 'rail') {
      return (
        <section className="relative rounded-2xl p-[1.5px] overflow-hidden bg-[var(--wf-border)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 left-0 right-0 h-5 wf-border-rail-beam"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2 left-0 right-0 h-5 wf-border-rail-beam"
          />
          <div className="relative rounded-[14.5px] bg-[var(--wf-surface)] p-4">
            <MockupCardBody />
          </div>
        </section>
      );
    }

    if (kind === 'double') {
      return (
        <section className="relative rounded-2xl p-[1.5px] overflow-hidden wf-border-double-outer">
          <div className="relative rounded-[14.5px] bg-[var(--wf-surface)] p-[3px]">
            <div className="relative rounded-[12px] p-[1px] overflow-hidden wf-border-double-inner">
              <div className="relative rounded-[11px] bg-[var(--wf-surface)] p-3.5">
                <MockupCardBody />
              </div>
            </div>
          </div>
        </section>
      );
    }

    const isConicSweep = kind === 'beam' || kind === 'corners' || kind === 'dual' || kind === 'comet';
    const conicClass =
      kind === 'beam'
        ? 'wf-border-beam-conic'
        : kind === 'corners'
          ? 'wf-border-corner-arc'
          : kind === 'comet'
            ? 'wf-border-comet-streak'
            : 'wf-border-dual-pulse';
    const shellClass =
      kind === 'duotone'
        ? 'wf-border-duotone-flow'
        : kind === 'pearl'
          ? 'wf-border-pearl-iridescent'
          : 'bg-[var(--wf-border)]';

    return (
      <section className={`relative rounded-2xl p-[1.5px] overflow-hidden ${shellClass}`}>
        {isConicSweep && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute left-1/2 top-1/2 w-[230%] aspect-square -translate-x-1/2 -translate-y-1/2 ${conicClass}`}
          />
        )}
        <div className="relative rounded-[14.5px] bg-[var(--wf-surface)] p-4">
          <MockupCardBody />
        </div>
      </section>
    );
  };

  return (
    <div
      style={buildPaletteStyleVars(tokens)}
      className="bg-[var(--wf-bg)] text-[var(--wf-ink)] p-4 border-b border-slate-200"
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-medium text-[var(--wf-muted)]">
          Живой CSS-перелив (с учётом палитры)
        </span>
      </div>
      {renderCard()}
    </div>
  );
};

interface CardMockupsPreviewProps {
  onBackToApp: () => void;
}

export const CardMockupsPreview: React.FC<CardMockupsPreviewProps> = ({ onBackToApp }) => {
  const [zoomed, setZoomed] = useState<BorderMockupItem | null>(null);
  const [paletteId, setPaletteId] = useState<PaletteId>('teal-navy');
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');

  const activePreset = PALETTE_PRESETS.find((p) => p.id === paletteId) ?? PALETTE_PRESETS[0];
  const activeTokens = themeMode === 'dark' ? activePreset.dark : activePreset.light;

  const renderCardItem = (item: BorderMockupItem) => {
    const badgeClasses =
      item.badgeTone === 'active'
        ? 'bg-[#0f2744] text-white border-[#0f2744]'
        : item.badgeTone === 'new'
          ? 'bg-teal-50 text-teal-800 border-teal-200'
          : 'bg-slate-100 text-slate-700 border-slate-200';

    return (
      <article
        key={item.id}
        className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow"
      >
        <LiveBorderCard kind={item.kind} tokens={activeTokens} />

        <button
          type="button"
          onClick={() => setZoomed(item)}
          className="relative block w-full text-left group cursor-zoom-in"
        >
          <img
            src={item.src}
            alt={item.title}
            referrerPolicy="no-referrer"
            className="w-full h-auto block border-b border-slate-200"
          />
          <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0f2744]/85 text-white text-xs font-medium opacity-0 group-hover:opacity-100 transition-opacity">
            <Maximize2 className="w-3.5 h-3.5" />
            Увеличить экран
          </span>
        </button>

        <div className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#0f2744]">{item.title}</h3>
            <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${badgeClasses}`}>
              {item.motionNote}
            </span>
          </div>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{item.description}</p>
        </div>
      </article>
    );
  };

  return (
    <div className="min-h-screen bg-[#f4f7f9] text-[#0f2744] px-4 sm:px-6 py-7">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Вариант 4 (−20% скорости) и 4 новых варианта бордюра
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Вариант 4 уже включён в приложении со скоростью 8.1 сек. Ниже — живое сравнение с 4 новыми вариантами перелива контура.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-medium text-[#0f2744] hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Вернуться в приложение
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 mb-6 shadow-xs sticky top-3 z-20">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 mr-1">Палитра живого превью:</span>
            {PALETTE_PRESETS.map((preset) => {
              const selected = preset.id === paletteId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setPaletteId(preset.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#0f2744] text-white border-[#0f2744]'
                      : 'bg-slate-50 text-[#0f2744] border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      themeMode === 'dark' ? preset.darkSwatch.accentClass : preset.lightSwatch.accentClass
                    }`}
                  />
                  {preset.shortName}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setThemeMode((prev) => (prev === 'light' ? 'dark' : 'light'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-50 border border-slate-200 text-[#0f2744] hover:bg-slate-100 cursor-pointer"
          >
            {themeMode === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            {themeMode === 'light' ? 'Тёмная тема' : 'Светлая тема'}
          </button>
        </div>

        <h2 className="text-lg font-bold text-[#0f2744] mb-3">
          Текущий в приложении: Вариант 4 (замедлен на 20%)
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-10">
          {renderCardItem(ACTIVE_VARIANT)}
        </div>

        <h2 className="text-lg font-bold text-[#0f2744] mb-3">4 новых варианта перелива контура</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-10">
          {NEW_FOUR_VARIANTS.map(renderCardItem)}
        </div>

        <h2 className="text-lg font-bold text-[#0f2744] mb-3">Предыдущие варианты перелива (для сравнения)</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pb-10">
          {PREVIOUS_BORDER_VARIANTS.map(renderCardItem)}
        </div>
      </div>

      {zoomed && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomed(null)}
        >
          <div
            className="max-w-6xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-[#0f2744]">{zoomed.title}</h3>
                <p className="text-xs text-slate-600">{zoomed.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setZoomed(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={zoomed.src}
              alt={zoomed.title}
              referrerPolicy="no-referrer"
              className="w-full h-auto block max-h-[82vh] object-contain bg-slate-50"
            />
          </div>
        </div>
      )}
    </div>
  );
};
