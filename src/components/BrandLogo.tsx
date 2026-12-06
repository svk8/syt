import React from 'react';

export type BrandVariant = 'sut' | 'focus';

export interface BrandInfo {
  id: BrandVariant;
  name: string;
  tagline: string;
  description: string;
}

export const BRAND_VARIANTS: BrandInfo[] = [
  {
    id: 'sut',
    name: 'Суть',
    tagline: 'Минимализм и концентрация на главном действии',
    description: 'Лаконичный типографический знак с динамичным акцентным скосом над литерой «ь». Идеален для фокусировки без информационного шума.',
  },
  {
    id: 'focus',
    name: 'Фокус',
    tagline: 'Прицел на результаты и необратимые решения',
    description: 'Прецизионный приборный знак с концентрической мишенью и центрированной акцентной визирной точкой.',
  },
];

interface BrandLogoProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  variant?: BrandVariant;
  showTagline?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-5 w-auto',
  sm: 'h-6 w-auto',
  md: 'h-7 w-auto',
  lg: 'h-10 w-auto',
  xl: 'h-12 w-auto',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = '',
  size = 'md',
  variant,
  showTagline = true,
}) => {
  const activeVariant: BrandVariant =
    variant ||
    (() => {
      try {
        const stored = window.localStorage.getItem('weekflow_brand_variant');
        if (stored === 'focus') {
          return 'focus';
        }
      } catch {
        // ignore
      }
      return 'sut';
    })();

  const baseClasses = `${SIZE_CLASSES[size]} text-[var(--wf-ink)] select-none shrink-0 ${className}`.trim();

  // 1. «Суть» — Минималистичный типографический логотип
  if (activeVariant === 'sut') {
    const svgElement = (
      <svg
        viewBox="0 0 1230 390"
        role="img"
        aria-label="Суть"
        className={baseClasses}
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          fill="currentColor"
          d="M 349 92 A 188 152.5 0 1 0 351 237 L 281 233 A 127 105 0 1 1 282 99 Z"
        />
        <path
          fill="currentColor"
          d="M 358 93 L 403 93 L 490 208 L 467 240 Z"
        />
        <path
          fill="currentColor"
          d="M 604 93 L 662 93 L 442 386 L 382 386 Z"
        />
        <path
          fill="currentColor"
          d="M 688 93 L 895 93 L 895 137 L 810 137 L 810 310 L 757 310 L 757 137 L 670 137 Z"
        />
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M 925 93 L 977 93 L 977 150 L 1060 150 C 1126 150 1161 182 1161 230 C 1161 278 1126 310 1060 310 L 985 310 C 942 310 925 282 925 245 Z M 978 195 L 1052 195 C 1086 195 1107 208 1107 229 C 1107 250 1086 263 1052 263 L 978 263 Z"
        />
        <path
          className="wf-logo-accent transition-colors duration-200"
          d="M 1136 1 L 1227 1 L 1158 92 L 1067 92 Z"
        />
      </svg>
    );

    if (!showTagline) {
      return svgElement;
    }

    return (
      <div className={`inline-flex items-center gap-2.5 sm:gap-3 ${className}`}>
        {svgElement}
        <div className="h-6 sm:h-7 w-[1px] bg-[var(--wf-border)] shrink-0" />
        <div className="text-[10px] sm:text-[11px] font-medium leading-tight text-[var(--wf-muted)] whitespace-nowrap">
          <div>Не теряй</div>
          <div>главное.</div>
        </div>
      </div>
    );
  }

  // 2. «Фокус» — Скорректирован по тем же пропорциям и габаритам viewBox 0 0 1230 390
  return (
    <svg
      viewBox="0 0 1230 390"
      role="img"
      aria-label="Фокус"
      className={baseClasses}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Precision reticle matching left boundary of Суть */}
      <g transform="translate(10, 5)">
        <circle
          cx="270"
          cy="190"
          r="115"
          fill="none"
          stroke="currentColor"
          strokeWidth="24"
          strokeDasharray="140 35"
        />
        <line x1="270" y1="35" x2="270" y2="105" stroke="currentColor" strokeWidth="20" strokeLinecap="round" />
        <line x1="270" y1="275" x2="270" y2="345" stroke="currentColor" strokeWidth="20" strokeLinecap="round" />
        <line x1="115" y1="190" x2="185" y2="190" stroke="currentColor" strokeWidth="20" strokeLinecap="round" />
        <line x1="355" y1="190" x2="425" y2="190" stroke="currentColor" strokeWidth="20" strokeLinecap="round" />
        <circle
          cx="270"
          cy="190"
          r="42"
          className="wf-logo-accent transition-colors duration-200"
        />
      </g>
      {/* Typography: ФОКУС */}
      <text
        x="455"
        y="262"
        fill="currentColor"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontWeight="800"
        fontSize="172"
        letterSpacing="8"
      >
        ФОКУС
      </text>
      {/* Accent matching rightmost angle of Суть */}
      <path
        className="wf-logo-accent transition-colors duration-200"
        d="M 1136 1 L 1227 1 L 1158 92 L 1067 92 Z"
      />
    </svg>
  );
};
