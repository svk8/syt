export type ThemeMode = 'light' | 'dark';
export type PaletteId = 'teal-navy' | 'stone-petrol' | 'crisp-cobalt' | 'sage-slate';

export interface PaletteTokens {
  bg: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  ink: string;
  muted: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentText: string;
  navActiveBg: string;
  navActiveText: string;
}

export interface PaletteSwatchClasses {
  bgClass: string;
  inkClass: string;
  accentClass: string;
}

export interface PalettePreset {
  id: PaletteId;
  shortName: string;
  name: string;
  description: string;
  light: PaletteTokens;
  dark: PaletteTokens;
  lightSwatch: PaletteSwatchClasses;
  darkSwatch: PaletteSwatchClasses;
}

export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: 'teal-navy',
    shortName: '1. Бирюза',
    name: 'Бирюза и морской графит',
    description: 'Чистый прохладный фон, глубокий морской текст и чёткий бирюзовый акцент.',
    light: {
      bg: '#F6F8FA',
      surface: '#FFFFFF',
      surfaceMuted: '#EEF2F6',
      border: '#E2E8F0',
      ink: '#0F2744',
      muted: '#64748B',
      accent: '#0D9488',
      accentHover: '#0F766E',
      accentSoft: '#F0FDFA',
      accentText: '#0F766E',
      navActiveBg: '#0F2744',
      navActiveText: '#FFFFFF',
    },
    dark: {
      bg: '#0B121E',
      surface: '#131D2E',
      surfaceMuted: '#1B283D',
      border: '#273852',
      ink: '#EDF2F7',
      muted: '#94A3B8',
      accent: '#0F766E',
      accentHover: '#0D9488',
      accentSoft: '#122E35',
      accentText: '#5EEAD4',
      navActiveBg: '#1E3350',
      navActiveText: '#FFFFFF',
    },
    lightSwatch: {
      bgClass: 'bg-[#F6F8FA]',
      inkClass: 'bg-[#0F2744]',
      accentClass: 'bg-[#0D9488]',
    },
    darkSwatch: {
      bgClass: 'bg-[#0B121E]',
      inkClass: 'bg-[#1B283D]',
      accentClass: 'bg-[#5EEAD4]',
    },
  },
  {
    id: 'stone-petrol',
    shortName: '2. Петроль',
    name: 'Тёплый камень и петроль',
    description: 'Мягкий оттенок без резких бликов и глубокий сине-бирюзовый акцент.',
    light: {
      bg: '#F5F4F0',
      surface: '#FFFFFF',
      surfaceMuted: '#EBE8E1',
      border: '#E4E0D8',
      ink: '#162436',
      muted: '#63686E',
      accent: '#0E7490',
      accentHover: '#155E75',
      accentSoft: '#ECFEFF',
      accentText: '#155E75',
      navActiveBg: '#162436',
      navActiveText: '#FFFFFF',
    },
    dark: {
      bg: '#141413',
      surface: '#1D1E1D',
      surfaceMuted: '#272927',
      border: '#353835',
      ink: '#F1F0EB',
      muted: '#A3A39E',
      accent: '#0E7490',
      accentHover: '#0891B2',
      accentSoft: '#132B33',
      accentText: '#67E8F9',
      navActiveBg: '#2A3336',
      navActiveText: '#FFFFFF',
    },
    lightSwatch: {
      bgClass: 'bg-[#F5F4F0]',
      inkClass: 'bg-[#162436]',
      accentClass: 'bg-[#0E7490]',
    },
    darkSwatch: {
      bgClass: 'bg-[#141413]',
      inkClass: 'bg-[#272927]',
      accentClass: 'bg-[#67E8F9]',
    },
  },
  {
    id: 'crisp-cobalt',
    shortName: '3. Кобальт',
    name: 'Белый лист и кобальт',
    description: 'Максимально строгий, контрастный деловой стиль в духе финансового кабинета.',
    light: {
      bg: '#F8FAFC',
      surface: '#FFFFFF',
      surfaceMuted: '#EBF1F8',
      border: '#DDE4EE',
      ink: '#0B1F3A',
      muted: '#5B6B7F',
      accent: '#1D4ED8',
      accentHover: '#1E40AF',
      accentSoft: '#EFF6FF',
      accentText: '#1E40AF',
      navActiveBg: '#0B1F3A',
      navActiveText: '#FFFFFF',
    },
    dark: {
      bg: '#090F1A',
      surface: '#111A2B',
      surfaceMuted: '#19263D',
      border: '#283856',
      ink: '#EEF3FA',
      muted: '#93A5BC',
      accent: '#2563EB',
      accentHover: '#1D4ED8',
      accentSoft: '#162544',
      accentText: '#93C5FD',
      navActiveBg: '#1D335B',
      navActiveText: '#FFFFFF',
    },
    lightSwatch: {
      bgClass: 'bg-[#F8FAFC]',
      inkClass: 'bg-[#0B1F3A]',
      accentClass: 'bg-[#1D4ED8]',
    },
    darkSwatch: {
      bgClass: 'bg-[#090F1A]',
      inkClass: 'bg-[#19263D]',
      accentClass: 'bg-[#93C5FD]',
    },
  },
  {
    id: 'sage-slate',
    shortName: '4. Шалфей',
    name: 'Графит и шалфей',
    description: 'Самая тихая палитра с приглушённым минеральным зелёным для снижения напряжения.',
    light: {
      bg: '#F4F6F5',
      surface: '#FFFFFF',
      surfaceMuted: '#E7EDEA',
      border: '#DBE2DF',
      ink: '#142230',
      muted: '#5E6D68',
      accent: '#2F6F62',
      accentHover: '#23574D',
      accentSoft: '#EDF6F3',
      accentText: '#23574D',
      navActiveBg: '#142230',
      navActiveText: '#FFFFFF',
    },
    dark: {
      bg: '#0E1413',
      surface: '#161F1D',
      surfaceMuted: '#202D2A',
      border: '#2D3E3A',
      ink: '#EBF1EE',
      muted: '#92A5A0',
      accent: '#2F6F62',
      accentHover: '#398374',
      accentSoft: '#152E29',
      accentText: '#7DD3C0',
      navActiveBg: '#233A35',
      navActiveText: '#FFFFFF',
    },
    lightSwatch: {
      bgClass: 'bg-[#F4F6F5]',
      inkClass: 'bg-[#142230]',
      accentClass: 'bg-[#2F6F62]',
    },
    darkSwatch: {
      bgClass: 'bg-[#0E1413]',
      inkClass: 'bg-[#202D2A]',
      accentClass: 'bg-[#7DD3C0]',
    },
  },
];
