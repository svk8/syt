import React from 'react';
import { MainCardBorderStyle } from '../lib/palettes';

interface MainCardFrameProps {
  borderStyle?: MainCardBorderStyle;
  ariaLabelledBy?: string;
  innerClassName?: string;
  children: React.ReactNode;
}

export const MainCardFrame: React.FC<MainCardFrameProps> = ({
  borderStyle = 'dual-pulse',
  ariaLabelledBy,
  innerClassName = 'p-4 sm:p-5',
  children,
}) => {
  if (borderStyle === 'halo') {
    return (
      <section
        aria-labelledby={ariaLabelledBy}
        className={`relative rounded-2xl bg-[var(--wf-surface)] wf-border-breathing-halo ${innerClassName}`}
      >
        {children}
      </section>
    );
  }

  const isConicBorder =
    borderStyle === 'dual-pulse' ||
    borderStyle === 'corner-arc' ||
    borderStyle === 'beam' ||
    borderStyle === 'comet';

  const conicClass =
    borderStyle === 'corner-arc'
      ? 'wf-border-corner-arc'
      : borderStyle === 'beam'
        ? 'wf-border-beam-conic'
        : borderStyle === 'comet'
          ? 'wf-border-comet-streak'
          : 'wf-border-dual-pulse';

  const outerShellClass =
    borderStyle === 'pearl' ? 'wf-border-pearl-iridescent' : 'bg-[var(--wf-border)]';

  return (
    <section
      aria-labelledby={ariaLabelledBy}
      className={`relative rounded-2xl p-[1.5px] overflow-hidden ${outerShellClass}`}
    >
      {isConicBorder && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute left-1/2 top-1/2 w-[230%] aspect-square -translate-x-1/2 -translate-y-1/2 ${conicClass}`}
        />
      )}
      <div className={`relative rounded-[14.5px] bg-[var(--wf-surface)] ${innerClassName}`}>
        {children}
      </div>
    </section>
  );
};
