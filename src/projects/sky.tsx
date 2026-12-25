import { dayOfDate, lastDateOfMonth } from './days';
import type { LineView } from './line-view';
import type { Project } from './repository';

interface Colors {
  /** The point in the project where the sky looks like this, from 0 to 1. */
  at: number;
  /** From the top down to the horizon. The top always has the color of the page's top row. */
  sky: string[];
  water: string;
  farHill: string;
  nearHill: string;
}

export const SKY_STOPS = ['0%', '38%', '62%', '84%', '100%'];
const INK = '#1b2140';
const NIGHT: Colors = {
  at: 0,
  sky: [INK, '#1c2350', '#2f3069', '#5d4a80', '#a86c86'],
  water: '#38305f',
  farHill: '#4a3f72',
  nearHill: '#2c2854',
};
const SUNRISE: Colors = {
  at: 0.65,
  sky: [INK, '#2c3364', '#7b5485', '#e07a5f', '#ffc79a'],
  water: '#9c4f68',
  farHill: '#b9606c',
  nearHill: '#8a4766',
};
const DAYLIGHT: Colors = {
  at: 1,
  sky: [INK, '#1f56a0', '#4a86c4', '#a9cfe6', '#ffedc4'],
  water: '#2b659f',
  farHill: '#6f9fc4',
  nearHill: '#3f79ab',
};

function mix(from: string, to: string, share: number): string {
  const channel = (start: number) => {
    const [a, b] = [from, to].map((color) => Number.parseInt(color.slice(start, start + 2), 16));
    const value = Math.round((a ?? 0) + ((b ?? 0) - (a ?? 0)) * share);
    return value.toString(16).padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

/**
 * How far the project is, from 0 on the first day to 1 on the last day. Without
 * an end date, each month has its own sunrise.
 */
export function progressOf(project: Project, today: string): number {
  const { startDate, dayCount, finishedOn } = project;
  if (finishedOn || dayCount === 1) return 1;
  if (dayCount === null) {
    const date = project.archivedOn ?? today;
    const dayOfMonth = Number(date.slice(8));
    return date < startDate ? 0 : (dayOfMonth - 1) / (Number(lastDateOfMonth(date).slice(8)) - 1);
  }
  const day = Math.min(Math.max(dayOfDate(startDate, today), 1), dayCount);
  return (day - 1) / (dayCount - 1);
}

export function colorsAt(progress: number): Colors {
  const [from, to] = progress <= SUNRISE.at ? [NIGHT, SUNRISE] : [SUNRISE, DAYLIGHT];
  const share = (progress - from.at) / (to.at - from.at);
  return {
    at: progress,
    sky: from.sky.map((color, index) => mix(color, to.sky[index] ?? color, share)),
    water: mix(from.water, to.water, share),
    farHill: mix(from.farHill, to.farHill, share),
    nearHill: mix(from.nearHill, to.nearHill, share),
  };
}

export const STARS = [
  [36, 14, 1.8],
  [47, 44, 1.1],
  [55, 22, 1.5],
  [62, 58, 1.9],
  [68, 15, 1.2],
  [74, 38, 2.2],
  [80, 70, 1.3],
  [85, 24, 1.6],
  [91, 52, 1.3],
  [96, 16, 1.9],
];

/** The hills left and right of the line, in a box of 1200 by 90. */
export const HILLS = [
  { path: 'M0 34C90 14 150 40 250 58S430 84 560 90H0Z', isNear: false },
  { path: 'M0 66C80 52 170 70 330 90H0Z', isNear: true },
  { path: 'M1200 22C1130 12 1090 44 1010 60S900 84 840 90H1200Z', isNear: false },
  { path: 'M1200 58C1140 50 1080 76 990 90H1200Z', isNear: true },
];

/** The stars are gone before the project ends. */
export const starLight = (progress: number) => Math.max(0, 1 - progress * 1.35).toFixed(2);

/** Night on the first day, sunrise in the second half, and full daylight on the last day. */
export const Sky = ({ progress }: { progress: number }) => {
  const { sky, farHill, nearHill } = colorsAt(progress);
  return (
    <>
      <svg class="sky-art" aria-hidden="true">
        <linearGradient id="sky" x2="0" y2="1">
          {sky.map((color, index) => (
            <stop offset={SKY_STOPS[index]} stop-color={color} />
          ))}
        </linearGradient>
        <rect width="100%" height="100%" fill="url(#sky)" />
        <g class="sky-stars" fill="#fff" opacity={starLight(progress)}>
          {STARS.map(([x, y, radius]) => (
            <circle cx={`${x}%`} cy={`${(y ?? 0) / 2}%`} r={radius} />
          ))}
        </g>
      </svg>
      <svg class="sky-hills" aria-hidden="true" viewBox="0 0 1200 90" preserveAspectRatio="none">
        {HILLS.map(({ path, isNear }) => (
          <path d={path} fill={isNear ? nearHill : farHill} />
        ))}
      </svg>
    </>
  );
};

/**
 * The sun stands above today on the line, and it climbs faster near the end.
 * When the line shows another month, there is no sun.
 */
export const Sun = ({ progress, view }: { progress: number; view: LineView }) => {
  const { first, last, current } = view;
  if (current < first || current > last) return null;
  const x = ((current - first + 0.5) / (last - first + 1)) * 100;
  const y = 107 - 34 * progress ** 3;
  return (
    <svg class="sky-sun" aria-hidden="true">
      <svg x={`${x.toFixed(2)}%`} y={`${y.toFixed(2)}%`} overflow="visible" aria-hidden="true">
        <g class="sun-rise">
          <circle class="sun-glow-far" fill="#ffd9a8" opacity="0.2" />
          <circle class="sun-glow" fill="#ffd9a8" opacity="0.4" />
          <circle class="sun-disk" fill="#fff1d6" />
        </g>
      </svg>
    </svg>
  );
};

/** The ground below the horizon, which gets as dark as the top of the sky. */
export const Water = ({ progress }: { progress: number }) => (
  <svg class="sky-art" aria-hidden="true">
    <linearGradient id="water" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="170">
      <stop stop-color={colorsAt(progress).water} />
      <stop offset="1" stop-color={INK} />
    </linearGradient>
    <rect width="100%" height="100%" fill="url(#water)" />
  </svg>
);
