/**
 * Stroke icons for chrome and actions. Labels stay visible: an icon never replaces the
 * words that name the control. Status marks stay in StatusMark and are not reused here.
 */

import type { ReactNode } from 'react';

export const ICON_NAMES = [
  'bolt',
  'sun',
  'moon',
  'corpora',
  'training',
  'models',
  'agents',
  'teams',
  'runs',
  'knowledge',
  'plus',
  'play',
  'download',
  'refresh',
  'close',
  'save',
  'edit',
  'clone',
  'trash',
  'ingest',
  'board',
  'die',
  'schematic',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

const PATHS: Record<IconName, ReactNode> = {
  bolt: <path d="M9 1.5 L3.5 9 H8 L7 14.5 L12.5 7 H8 Z" />,
  sun: (
    <>
      <circle cx="8" cy="8" r="2.6" />
      <path d="M8 1.4 V3.1 M8 12.9 V14.6 M1.4 8 H3.1 M12.9 8 H14.6 M3.2 3.2 L4.4 4.4 M11.6 11.6 L12.8 12.8 M12.8 3.2 L11.6 4.4 M4.4 11.6 L3.2 12.8" />
    </>
  ),
  moon: <path d="M10.6 2.4 A5.6 5.6 0 1 0 13.4 11.2 A4.4 4.4 0 0 1 10.6 2.4 Z" />,
  corpora: (
    <>
      <path d="M3 3.2 H11.2 A1.2 1.2 0 0 1 12.4 4.4 V13.2 H4.2 A1.2 1.2 0 0 1 3 12 Z" />
      <path d="M3 12.2 H12.4" />
      <path d="M5.2 5.6 H10.2 M5.2 8 H9.2" />
    </>
  ),
  training: <path d="M2.2 8.2 H4.4 L5.8 4.2 L8.2 12 L9.8 7.2 H13.8" />,
  models: (
    <>
      <rect x="3.2" y="3.2" width="9.6" height="9.6" rx="1.2" />
      <path d="M6 1.8 V3.2 M10 1.8 V3.2 M6 12.8 V14.2 M10 12.8 V14.2 M1.8 6 H3.2 M1.8 10 H3.2 M12.8 6 H14.2 M12.8 10 H14.2" />
    </>
  ),
  agents: (
    <>
      <circle cx="8" cy="5.2" r="2.2" />
      <path d="M3.4 13.2 C3.8 10.4 5.4 9 8 9 C10.6 9 12.2 10.4 12.6 13.2" />
    </>
  ),
  teams: (
    <>
      <circle cx="5.6" cy="5.4" r="1.8" />
      <circle cx="10.6" cy="5.8" r="1.5" />
      <path d="M2.4 13 C2.7 10.8 4 9.6 5.6 9.6 C7.2 9.6 8.4 10.6 8.8 12.4" />
      <path d="M8.6 12.2 C9 10.6 10 9.8 11.2 9.8 C12.4 9.8 13.3 10.6 13.6 12.2" />
    </>
  ),
  runs: <path d="M4.2 2.8 L13 8 L4.2 13.2 Z" />,
  knowledge: (
    <>
      <path d="M3.2 3.4 H7.2 A1.6 1.6 0 0 1 8.8 5 V13.2 H4.4 A1.2 1.2 0 0 1 3.2 12 Z" />
      <path d="M12.8 3.4 H8.8 A1.6 1.6 0 0 0 7.2 5" />
      <path d="M8.8 5 V13.2 H11.6 A1.2 1.2 0 0 0 12.8 12 Z" />
    </>
  ),
  plus: <path d="M8 3 V13 M3 8 H13" />,
  play: <path d="M4.4 2.8 L13 8 L4.4 13.2 Z" />,
  download: (
    <>
      <path d="M8 2.6 V10.2" />
      <path d="M4.8 7.6 L8 10.8 L11.2 7.6" />
      <path d="M3 13.2 H13" />
    </>
  ),
  refresh: (
    <>
      <path d="M12.6 6.2 A4.8 4.8 0 1 0 12.2 10.4" />
      <path d="M12.8 3.2 V6.4 H9.6" />
    </>
  ),
  close: <path d="M4 4 L12 12 M12 4 L4 12" />,
  save: (
    <>
      <path d="M3.2 3.2 H10.4 L12.8 5.6 V12.8 H3.2 Z" />
      <path d="M5.4 3.2 V6.4 H10.2 V3.2" />
      <path d="M5.4 12.8 V9.2 H10.6 V12.8" />
    </>
  ),
  edit: (
    <>
      <path d="M9.6 3.2 L12.8 6.4 L6.2 13 H3 V9.8 Z" />
      <path d="M8.4 4.4 L11.6 7.6" />
    </>
  ),
  clone: (
    <>
      <rect x="5.2" y="5.2" width="7.4" height="7.4" rx="1" />
      <path d="M10.6 5.2 V3.8 A1 1 0 0 0 9.6 2.8 H3.8 A1 1 0 0 0 2.8 3.8 V9.6 A1 1 0 0 0 3.8 10.6 H5.2" />
    </>
  ),
  trash: (
    <>
      <path d="M3.4 4.6 H12.6" />
      <path d="M6.2 4.6 V3.2 H9.8 V4.6" />
      <path d="M4.6 4.6 L5.2 13 H10.8 L11.4 4.6" />
    </>
  ),
  ingest: (
    <>
      <path d="M8 13.2 V5.4" />
      <path d="M4.8 8.2 L8 5 L11.2 8.2" />
      <path d="M3 3.2 H13" />
    </>
  ),
  board: <rect x="2.4" y="4.2" width="11.2" height="7.6" rx="0.8" />,
  die: (
    <>
      <rect x="4" y="4" width="8" height="8" rx="0.6" />
      <path d="M6.4 4 V2.6 M9.6 4 V2.6 M6.4 12 V13.4 M9.6 12 V13.4 M4 6.4 H2.6 M4 9.6 H2.6 M12 6.4 H13.4 M12 9.6 H13.4" />
    </>
  ),
  schematic: (
    <>
      <path d="M2.6 4.2 H6.2 V8 H9.8 V11.8 H13.4" />
      <circle cx="2.6" cy="4.2" r="1" />
      <circle cx="13.4" cy="11.8" r="1" />
    </>
  ),
};

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}
