/* icons.tsx : one original icon set. 24px grid, 1.8 stroke, round caps. "Filled" twins mark the selected tab. */
import type { ReactNode, SVGProps } from 'react';

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  /** Width and height in px. Default 24. */
  readonly size?: number;
}

export type IconComponent = (props: IconProps) => ReactNode;

function Line({ size = 24, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={size < 20 ? 2.1 : 1.8} // small icons would look thinner than the text beside them
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

function Solid({ size = 24, viewBox = '0 0 24 24', children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox={viewBox} fill="currentColor" aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

const STAR_PATH =
  'M11.42 4.08Q12 2.7 12.58 4.08L14.48 8.56Q14.67 9.02 15.17 9.06L20.02 9.48Q21.51 9.61 20.38 10.59L16.71 13.78Q16.33 14.11 16.44 14.59L17.54 19.33Q17.88 20.79 16.59 20.02L12.43 17.51Q12 17.25 11.57 17.51L7.41 20.02Q6.12 20.79 6.46 19.33L7.56 14.59Q7.67 14.11 7.29 13.78L3.62 10.59Q2.49 9.61 3.98 9.48L8.83 9.06Q9.33 9.02 9.52 8.56Z';

/** A filled dot inside a line icon. */
const Dot = ({ x, y, r = 1.15 }: { x: number; y: number; r?: number }) => <circle cx={x} cy={y} r={r} fill="currentColor" stroke="none" />;

/* ---- tab bar ---- */

export const CardsIcon: IconComponent = (p) => (
  <Line {...p}>
    <rect x="9.25" y="5.15" width="10.2" height="14.2" rx="2.4" transform="rotate(9 14.35 12.25)" />
    <path d="M9.9 5H6.05a2.4 2.4 0 0 0-2.4 2.4v9.4a2.4 2.4 0 0 0 2.4 2.4H7.5" transform="rotate(-11 8.75 12.1)" />
    <path d="M14.35 9.7l1.95 2.55-1.95 2.55-1.95-2.55z" transform="rotate(9 14.35 12.25)" fill="currentColor" stroke="none" />
  </Line>
);
export const CardsFilledIcon: IconComponent = (p) => (
  <Solid {...p}>
    <path
      fillRule="evenodd"
      transform="rotate(9 14.35 12.25)"
      d="M11.65 4.25h5.4a3.3 3.3 0 0 1 3.3 3.3v9.4a3.3 3.3 0 0 1-3.3 3.3h-5.4a3.3 3.3 0 0 1-3.3-3.3v-9.4a3.3 3.3 0 0 1 3.3-3.3Zm2.7 4.9-2.35 3.1 2.35 3.1 2.35-3.1Z"
    />
    <path d="M1.93 8.43Q1.33 5.39 4.38 4.8L7.56 4.18Q8.05 4.09 7.97 4.58L5.46 20.41Q5.39 20.9 4.9 21L4.89 21Q4.39 21.1 3.8 18.05Z" />
  </Solid>
);

export const HistoryIcon: IconComponent = (p) => (
  <Line {...p}>
    <circle cx="12" cy="12" r="8.8" />
    <path d="M12 6.9v5.3l3.5 2.1" />
  </Line>
);
export const HistoryFilledIcon: IconComponent = (p) => (
  <Solid {...p}>
    <path
      fillRule="evenodd"
      d="M12 2.3a9.7 9.7 0 1 1 0 19.4 9.7 9.7 0 0 1 0-19.4Zm0 3.7a.9.9 0 0 0-.9.9v5.3c0 .32.17.61.44.77l3.5 2.1a.9.9 0 1 0 .92-1.54l-3.06-1.84V6.9A.9.9 0 0 0 12 6Z"
    />
  </Solid>
);

export const GridIcon: IconComponent = (p) => (
  <Line {...p}>
    <rect x="3.6" y="3.6" width="16.8" height="16.8" rx="4.4" />
    <path d="M3.6 16h4.6v-4h4V8h4V3.6" />
  </Line>
);
export const GridFilledIcon: IconComponent = (p) => (
  <Solid {...p}>
    <path d="M8 2.7h8.05v5.05a.55.55 0 0 1-.55.55h-3.7a.55.55 0 0 0-.55.55v2.9a.55.55 0 0 1-.55.55H7.9a.55.55 0 0 0-.55.55v2.9a.55.55 0 0 1-.55.55H2.7V8A5.3 5.3 0 0 1 8 2.7Z" />
    <path d="M17.75 2.98a5.3 5.3 0 0 1 3.55 5V16a5.3 5.3 0 0 1-5.3 5.3H8a5.3 5.3 0 0 1-5-3.55h5.5a.55.55 0 0 0 .55-.55v-2.9a.55.55 0 0 1 .55-.55h2.8a.55.55 0 0 0 .55-.55v-2.9a.55.55 0 0 1 .55-.55h3.7a.55.55 0 0 0 .55-.55Z" opacity=".5" />
  </Solid>
);

export const ChartIcon: IconComponent = (p) => (
  <Line {...p}>
    <rect x="3.6" y="13" width="4.4" height="7.4" rx="1.5" />
    <rect x="9.8" y="8.6" width="4.4" height="11.8" rx="1.5" />
    <rect x="16" y="3.6" width="4.4" height="16.8" rx="1.5" />
  </Line>
);
export const ChartFilledIcon: IconComponent = (p) => (
  <Solid {...p}>
    <rect x="2.7" y="12.1" width="5.4" height="9.2" rx="1.9" />
    <rect x="9.3" y="7.7" width="5.4" height="13.6" rx="1.9" />
    <rect x="15.9" y="2.7" width="5.4" height="18.6" rx="1.9" />
  </Solid>
);

/* ---- navigation ---- */

export const BackIcon: IconComponent = (p) => <Line {...p}><path d="M14.9 5.2 8.1 12l6.8 6.8" /></Line>;
export const CloseIcon: IconComponent = (p) => <Line {...p}><path d="M6.4 6.4l11.2 11.2M17.6 6.4 6.4 17.6" /></Line>;
export const MoreIcon: IconComponent = (p) => <Solid {...p}><circle cx="5.4" cy="12" r="1.75" /><circle cx="12" cy="12" r="1.75" /><circle cx="18.6" cy="12" r="1.75" /></Solid>;
export const ChevronRightIcon: IconComponent = (p) => <Line {...p}><path d="M9.1 5.2 15.9 12l-6.8 6.8" /></Line>;
export const ChevronLeftIcon: IconComponent = BackIcon;
export const ChevronDownIcon: IconComponent = (p) => <Line {...p}><path d="M5.2 9.1 12 15.9l6.8-6.8" /></Line>;
export const ChevronUpIcon: IconComponent = (p) => <Line {...p}><path d="M5.2 14.9 12 8.1l6.8 6.8" /></Line>;
/** The mark of a choice that opens in place. */
export const ChevronUpDownIcon: IconComponent = (p) => <Line {...p}><path d="M6.9 8.7 12 3.6l5.1 5.1M6.9 15.3 12 20.4l5.1-5.1" /></Line>;
export const LeaveIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M13.6 4.2H8a2.7 2.7 0 0 0-2.7 2.7v10.2A2.7 2.7 0 0 0 8 19.8h5.6" />
    <path d="M11.2 12h9.2M17 8.4l3.6 3.6-3.6 3.6" />
  </Line>
);

/* ---- actions ---- */

export const PlusIcon: IconComponent = (p) => <Line {...p}><path d="M12 5v14M5 12h14" /></Line>;
export const MinusIcon: IconComponent = (p) => <Line {...p}><path d="M5 12h14" /></Line>;
export const CheckIcon: IconComponent = (p) => <Line {...p}><path d="M4.9 12.9l4.7 4.7L19.1 7" /></Line>;
export const RetryIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M4.6 9.2a8.2 8.2 0 1 1-.6 4.1" />
    <path d="M4.2 4.4v5h5" />
  </Line>
);
export const ShareIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M8.3 9.3H7.2a2.4 2.4 0 0 0-2.4 2.4v6.4a2.4 2.4 0 0 0 2.4 2.4h9.6a2.4 2.4 0 0 0 2.4-2.4v-6.4a2.4 2.4 0 0 0-2.4-2.4h-1.1" />
    <path d="M12 14.4V3.5M8.4 6.9 12 3.3l3.6 3.6" />
  </Line>
);
export const CopyIcon: IconComponent = (p) => <Line {...p}><rect x="8.6" y="7.8" width="11" height="13" rx="2.6" /><path d="M15.4 4.9a2.6 2.6 0 0 0-2.4-1.7H7a2.6 2.6 0 0 0-2.6 2.6v7.8a2.6 2.6 0 0 0 1.8 2.5" /></Line>;
export const ImportIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M8.3 9.3H7.2a2.4 2.4 0 0 0-2.4 2.4v6.4a2.4 2.4 0 0 0 2.4 2.4h9.6a2.4 2.4 0 0 0 2.4-2.4v-6.4a2.4 2.4 0 0 0-2.4-2.4h-1.1" />
    <path d="M12 3.5v11M8.4 11 12 14.6l3.6-3.6" />
  </Line>
);
export const TrashIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M4.4 6.5h15.2M9.3 6.3V5a1.5 1.5 0 0 1 1.5-1.5h2.4A1.5 1.5 0 0 1 14.7 5v1.3" />
    <path d="M6.2 6.7 7 18.3a2.3 2.3 0 0 0 2.3 2.2h5.4a2.3 2.3 0 0 0 2.3-2.2l.8-11.6M10.2 10.7l.3 5.7M13.8 10.7l-.3 5.7" />
  </Line>
);
export const SearchIcon: IconComponent = (p) => <Line {...p}><circle cx="10.6" cy="10.6" r="6.8" /><path d="M15.7 15.7l4.7 4.7" /></Line>;
export const FilterIcon: IconComponent = (p) => <Line {...p}><path d="M3.9 7h16.2M6.9 12h10.2M10 17h4" /></Line>;
export const PlayIcon: IconComponent = (p) => <Solid {...p}><path d="M7.2 5.3c0-1.5 1.6-2.4 2.9-1.7l10.3 6.7c1.2.8 1.2 2.6 0 3.4L10.1 20.4c-1.3.8-2.9-.1-2.9-1.7Z" /></Solid>;
export const PauseIcon: IconComponent = (p) => <Solid {...p}><rect x="5.6" y="4.2" width="4.6" height="15.6" rx="1.6" /><rect x="13.8" y="4.2" width="4.6" height="15.6" rx="1.6" /></Solid>;
export const SkipIcon: IconComponent = (p) => <Solid {...p}><path d="M3.6 7c0-1.3 1.4-2.1 2.5-1.4l8 5c1 .6 1 2.1 0 2.8l-8 5c-1.1.7-2.5-.1-2.5-1.4Z" /><rect x="17.4" y="5" width="3" height="14" rx="1.5" /></Solid>;
/* As video editors draw them: the bar stands behind the arrow for one step, and in front of two arrows for "back to the start". */
export const StepIcon: IconComponent = (p) => <Solid {...p}><rect x="4" y="5" width="2.7" height="14" rx="1.35" /><path d="M9.6 6.9c0-1.4 1.5-2.2 2.7-1.5l7.4 5c1.1.8 1.1 2.4 0 3.2l-7.4 5c-1.2.7-2.7-.1-2.7-1.5Z" /></Solid>;
export const StepBackIcon: IconComponent = (p) => <Solid {...p}><rect x="17.3" y="5" width="2.7" height="14" rx="1.35" /><path d="M14.4 6.9c0-1.4-1.5-2.2-2.7-1.5l-7.4 5c-1.1.8-1.1 2.4 0 3.2l7.4 5c1.2.7 2.7-.1 2.7-1.5Z" /></Solid>;
export const StartIcon: IconComponent = (p) => (
  <Solid {...p}>
    <rect x="2.8" y="5" width="2.7" height="14" rx="1.35" />
    <path d="M13.4 7.6c0-1.3-1.4-2-2.4-1.3l-5 4.3c-.9.7-.9 2.1 0 2.8l5 4.3c1 .7 2.4 0 2.4-1.3Z" />
    <path d="M21.6 7.6c0-1.3-1.4-2-2.4-1.3l-5 4.3c-.9.7-.9 2.1 0 2.8l5 4.3c1 .7 2.4 0 2.4-1.3Z" />
  </Solid>
);

/* ---- meaning ---- */

export const InfoIcon: IconComponent = (p) => <Line {...p}><circle cx="12" cy="12" r="8.8" /><path d="M12 11.4v5" /><Dot x={12} y={7.9} /></Line>;
export const QuestionIcon: IconComponent = (p) => (
  <Line {...p}>
    <circle cx="12" cy="12" r="8.8" />
    <path d="M9.5 9.6a2.55 2.55 0 1 1 4 2.1c-.95.65-1.5 1.15-1.5 2.1" />
    <Dot x={12} y={16.7} />
  </Line>
);
export const HintIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M9.3 16.9c0-1.5-.6-2.4-1.5-3.4a6.1 6.1 0 1 1 8.4 0c-.9 1-1.5 1.9-1.5 3.4Z" />
    <path d="M9.9 20.3h4.2" />
  </Line>
);
export const WarningIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M10.1 4.7 3.2 16.9a2.2 2.2 0 0 0 1.9 3.3h13.8a2.2 2.2 0 0 0 1.9-3.3L13.9 4.7a2.2 2.2 0 0 0-3.8 0Z" />
    <path d="M12 9.4v4.2" />
    <Dot x={12} y={16.7} />
  </Line>
);
export const EyeIcon: IconComponent = (p) => <Line {...p}><path d="M2.8 12c2-4 5.3-6.1 9.2-6.1s7.2 2.1 9.2 6.1c-2 4-5.3 6.1-9.2 6.1S4.8 16 2.8 12Z" /><circle cx="12" cy="12" r="2.9" /></Line>;
export const EyeOffIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M6.2 7.5C4.8 8.6 3.7 10.1 2.8 12c2 4 5.3 6.1 9.2 6.1 1.7 0 3.2-.4 4.6-1.1M9.7 6.2c.7-.2 1.5-.3 2.3-.3 3.9 0 7.2 2.1 9.2 6.1-.6 1.2-1.3 2.2-2.1 3" />
    <path d="M9.9 10a2.9 2.9 0 0 0 4.1 4.1M4 4l16 16" />
  </Line>
);
export const TargetIcon: IconComponent = (p) => <Line {...p}><circle cx="12" cy="12" r="8.8" /><circle cx="12" cy="12" r="4.7" /><Dot x={12} y={12} r={1.4} /></Line>;
export const BoltIcon: IconComponent = (p) => <Line {...p}><path d="M13.3 3.2 5.5 13.2h5.1l-1 7.6 8-10.3h-5.2Z" /></Line>;
export const TrophyIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M7.2 4.1h9.6v5.5a4.8 4.8 0 0 1-9.6 0Z" />
    <path d="M7.2 5.8H4.1v1.3a3.6 3.6 0 0 0 3.4 3.6M16.8 5.8h3.1v1.3a3.6 3.6 0 0 1-3.4 3.6M12 14.5v3M8 20.3c.4-1.7 2-2.8 4-2.8s3.6 1.1 4 2.8Z" />
  </Line>
);
export const StarIcon: IconComponent = (p) => <Solid {...p}><path d={STAR_PATH} /></Solid>;
export const TrendUpIcon: IconComponent = (p) => <Line {...p}><path d="M3.6 16.9 9.4 11l3.7 3.7 7.2-7.3M14.9 7.2h5.5v5.5" /></Line>;
export const TrendDownIcon: IconComponent = (p) => <Line {...p}><path d="M3.6 7.1 9.4 13l3.7-3.7 7.2 7.3M14.9 16.8h5.5v-5.5" /></Line>;
export const DiceIcon: IconComponent = (p) => (
  <Line {...p}>
    <rect x="3.8" y="3.8" width="16.4" height="16.4" rx="4.6" />
    <Dot x={8.5} y={8.5} r={1.35} />
    <Dot x={15.5} y={8.5} r={1.35} />
    <Dot x={12} y={12} r={1.35} />
    <Dot x={8.5} y={15.5} r={1.35} />
    <Dot x={15.5} y={15.5} r={1.35} />
  </Line>
);
export const ScaleIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M12 3.8v16.4M8 20.2h8M5.2 7.2c2.3.6 4.6-1.2 6.8-1.2s4.5 1.8 6.8 1.2" />
    <path d="M2.9 13.6 5.2 7.4l2.3 6.2a2.5 2.5 0 0 1-4.6 0ZM16.5 13.6l2.3-6.2 2.3 6.2a2.5 2.5 0 0 1-4.6 0Z" />
  </Line>
);

/* ---- settings ---- */

export const GearIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M9.36 5.51Q10.38 5.09 10.48 3.99L10.51 3.7Q10.6 2.76 11.55 2.76L12.45 2.76Q13.4 2.76 13.49 3.7L13.52 3.99Q13.62 5.09 14.64 5.51L14.73 5.54Q15.74 5.97 16.59 5.27L16.82 5.08Q17.55 4.47 18.22 5.15L18.85 5.78Q19.53 6.45 18.92 7.18L18.73 7.41Q18.03 8.26 18.46 9.27L18.49 9.36Q18.91 10.38 20.01 10.48L20.3 10.51Q21.24 10.6 21.24 11.55L21.24 12.45Q21.24 13.4 20.3 13.49L20.01 13.52Q18.91 13.62 18.49 14.64L18.46 14.73Q18.03 15.74 18.73 16.59L18.92 16.82Q19.53 17.55 18.85 18.22L18.22 18.85Q17.55 19.53 16.82 18.92L16.59 18.73Q15.74 18.03 14.73 18.46L14.64 18.49Q13.62 18.91 13.52 20.01L13.49 20.3Q13.4 21.24 12.45 21.24L11.55 21.24Q10.6 21.24 10.51 20.3L10.48 20.01Q10.38 18.91 9.36 18.49L9.27 18.46Q8.26 18.03 7.41 18.73L7.18 18.92Q6.45 19.53 5.78 18.85L5.15 18.22Q4.47 17.55 5.08 16.82L5.27 16.59Q5.97 15.74 5.54 14.73L5.51 14.64Q5.09 13.62 3.99 13.52L3.7 13.49Q2.76 13.4 2.76 12.45L2.76 11.55Q2.76 10.6 3.7 10.51L3.99 10.48Q5.09 10.38 5.51 9.36L5.54 9.27Q5.97 8.26 5.27 7.41L5.08 7.18Q4.47 6.45 5.15 5.78L5.78 5.15Q6.45 4.47 7.18 5.08L7.41 5.27Q8.26 5.97 9.27 5.54Z" />
    <circle cx="12" cy="12" r="2.9" />
  </Line>
);
const SPEAKER = 'M3.6 9.9v4.2a1.3 1.3 0 0 0 1.3 1.3h2.4l3.9 3.2a.9.9 0 0 0 1.5-.7V6.1a.9.9 0 0 0-1.5-.7L7.3 8.6H4.9a1.3 1.3 0 0 0-1.3 1.3Z';
export const SoundOnIcon: IconComponent = (p) => <Line {...p}><path d={SPEAKER} /><path d="M16 9.2a4.2 4.2 0 0 1 0 5.6M18.7 6.5a8 8 0 0 1 0 11" /></Line>;
export const SoundOffIcon: IconComponent = (p) => <Line {...p}><path d={SPEAKER} /><path d="M16.3 9.7l4.6 4.6M20.9 9.7l-4.6 4.6" /></Line>;
export const SlidersIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M3.7 7.2h7.9M16.4 7.2h3.9M3.7 16.8h3.9M12.4 16.8h7.9" />
    <circle cx="14" cy="7.2" r="2.4" />
    <circle cx="10" cy="16.8" r="2.4" />
  </Line>
);
export const DropIcon: IconComponent = (p) => <Line {...p}><path d="M12 3.2c3.5 3.7 6.2 7 6.2 10.5a6.2 6.2 0 0 1-12.4 0C5.8 10.2 8.5 6.9 12 3.2Z" /><path d="M9 14.2a3 3 0 0 0 2.5 2.8" /></Line>;
export const SpeedIcon: IconComponent = (p) => <Line {...p}><path d="M5.9 18.4a8.8 8.8 0 1 1 12.2 0" /><path d="M12 13.2l3.7-4.6" /><Dot x={12} y={13.2} r={1.5} /></Line>;
export const HapticsIcon: IconComponent = (p) => <Line {...p}><rect x="8.1" y="4.2" width="7.8" height="15.6" rx="2.2" /><path d="M4.9 8.8v6.4M2.2 10.6v2.8M19.1 8.8v6.4M21.8 10.6v2.8" /></Line>;
export const KeyboardIcon: IconComponent = (p) => (
  <Line {...p}>
    <rect x="2.8" y="6" width="18.4" height="12" rx="2.8" />
    <path d="M9 14.7h6" />
    <Dot x={6.6} y={9.9} r={1} />
    <Dot x={10.2} y={9.9} r={1} />
    <Dot x={13.8} y={9.9} r={1} />
    <Dot x={17.4} y={9.9} r={1} />
  </Line>
);
export const PaletteIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M12 3.2a8.8 8.8 0 1 0 0 17.6c1.3 0 2-.8 2-1.8 0-1.5-1-1.7-1-2.9 0-1 .8-1.7 1.9-1.7h2.2c2.2 0 3.7-1.5 3.7-3.6 0-4.4-4-7.6-8.8-7.6Z" />
    <Dot x={7.5} y={12.4} r={1.25} />
    <Dot x={9.7} y={8.2} r={1.25} />
    <Dot x={14.5} y={7.9} r={1.25} />
  </Line>
);
export const PeopleIcon: IconComponent = (p) => (
  <Line {...p}>
    <circle cx="9.2" cy="8" r="3.5" />
    <path d="M2.8 19.3c.5-3.4 3.1-5.3 6.4-5.3s5.9 1.9 6.4 5.3" />
    <path d="M15.6 4.9a3.3 3.3 0 0 1 0 6.2M18 14.5c1.7.8 2.9 2.4 3.2 4.5" />
  </Line>
);
export const BookIcon: IconComponent = (p) => <Line {...p}><path d="M12 6.7C10.3 5.3 7.7 4.7 4 4.8v13c3.7-.1 6.3.6 8 2 1.7-1.4 4.3-2.1 8-2v-13c-3.7-.1-6.3.5-8 1.9ZM12 6.7v13.1" /></Line>;
export const LevelIcon: IconComponent = (p) => <Line {...p}><path d="M12 5 2.7 9.6 12 14.2l9.3-4.6Z" /><path d="M6.6 11.7v4.2c1.4 1.5 3.3 2.2 5.4 2.2s4-.7 5.4-2.2v-4.2M21.3 9.8v5.2" /></Line>;
export const WalletIcon: IconComponent = (p) => (
  <Line {...p}>
    <path d="M17.8 7.6V6.3a2 2 0 0 0-2.5-1.9L5 6.9a2 2 0 0 0-1.5 2v8.3a2.7 2.7 0 0 0 2.7 2.7h11.6a2.7 2.7 0 0 0 2.7-2.7v-6.9a2.7 2.7 0 0 0-2.7-2.7H6" />
    <Dot x={16.4} y={13.7} r={1.35} />
  </Line>
);

/* ---- poker ---- */

export const ChipIcon: IconComponent = (p) => (
  <Line {...p}>
    <circle cx="12" cy="12" r="8.8" />
    <path d="M12 3.3V5.9M19.53 7.65L17.28 8.95M19.53 16.35L17.28 15.05M12 20.7V18.1M4.47 16.35L6.72 15.05M4.47 7.65L6.72 8.95" />
    <path d="M12 8.1 15.1 12 12 15.9 8.9 12Z" fill="currentColor" stroke="none" />
  </Line>
);

/** Suit outlines on a 100 × 100 grid. Drawn, never typed: iOS may turn suit characters into emoji. */
export const SUIT_PATHS = {
  c: 'M50 6a20 20 0 0 1 16.5 31.3A20.5 20.5 0 1 1 54 74c.6 10 4 17 11 21H35c7-4 10.4-11 11-21A20.5 20.5 0 1 1 33.5 37.3 20 20 0 0 1 50 6Z',
  d: 'M50 4C60 22 73 38 87 50 73 62 60 78 50 96 40 78 27 62 13 50 27 38 40 22 50 4Z',
  h: 'M50 90C22 65 6 49 6 30 6 16 16 7 28 7c10 0 18 6 22 15C54 13 62 7 72 7c12 0 22 9 22 23 0 19-16 35-44 60Z',
  s: 'M50 5C57 24 92 41 92 63c0 13-9 21-20 21-7 0-13-3-17-8 1 9 4 15 10 19H35c6-4 9-10 10-19-4 5-10 8-17 8C17 84 8 76 8 63 8 41 43 24 50 5Z',
} as const;

export const ClubIcon: IconComponent = (p) => <Solid viewBox="0 0 100 100" {...p}><path d={SUIT_PATHS.c} /></Solid>;
export const DiamondIcon: IconComponent = (p) => <Solid viewBox="0 0 100 100" {...p}><path d={SUIT_PATHS.d} /></Solid>;
export const HeartIcon: IconComponent = (p) => <Solid viewBox="0 0 100 100" {...p}><path d={SUIT_PATHS.h} /></Solid>;
export const SpadeIcon: IconComponent = (p) => <Solid viewBox="0 0 100 100" {...p}><path d={SUIT_PATHS.s} /></Solid>;
