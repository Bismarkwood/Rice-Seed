/**
 * Icon set.
 *
 * Every glyph is drawn on a 24-unit grid with a 1.5 stroke, round caps and no
 * fills, matching the weight of the reference design's line icons. They are
 * decorative by default (`aria-hidden`); anything interactive gets its label
 * from the surrounding control.
 */
import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 16, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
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

/* ---------------------------------------------------------------- brand ---- */

export function Logo({ size = 34, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" {...rest}>
      <circle cx="20" cy="20" r="18.5" fill="none" stroke="var(--seed-green)" strokeWidth="1.6" />
      <path
        d="M29 11.5c0 8.5-4.9 13.4-12.4 13.4C16.6 16.4 21.5 11.5 29 11.5Z"
        fill="var(--seed-green-light)"
        opacity="0.9"
      />
      <path
        d="M29 11.5c0 8.5-4.9 13.4-12.4 13.4C16.6 16.4 21.5 11.5 29 11.5Z"
        fill="none"
        stroke="var(--seed-green)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M12 30c0-6.6 3.8-11.9 10.4-15.2"
        fill="none"
        stroke="var(--seed-green)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* ------------------------------------------------------------ navigation ---- */

export const IconExplore = (p: IconProps) => (
  <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" /></Icon>
);

export const IconSeeds = (p: IconProps) => (
  <Icon {...p}>
    <path d="M18 5c0 6.5-3.6 10.2-9.4 10.2C8.6 8.7 12.2 5 18 5Z" />
    <path d="M5 19c0-3.8 1.7-6.9 5-9.2" />
  </Icon>
);

export const IconAnatomy = (p: IconProps) => (
  <Icon {...p}>
    <ellipse cx="12" cy="12" rx="5.5" ry="9" />
    <path d="M12 3v18M9 9.5c1.6.8 3.4.8 5 0" />
  </Icon>
);

export const IconLessons = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5v-13Z" />
    <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5A1.5 1.5 0 0 0 20 18.5v-13Z" />
  </Icon>
);

export const IconLibrary = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3.5" y="4" width="5" height="16" rx="1.2" />
    <rect x="10.5" y="4" width="5" height="16" rx="1.2" />
    <path d="M18 5.4l3 15.2" />
  </Icon>
);

export const IconNotes = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 3.5h9L19 8v12.5H6z" />
    <path d="M15 3.5V8h4M9 12.5h7M9 16h5" />
  </Icon>
);

/* -------------------------------------------------------- viewer controls ---- */

export const IconRotate = (p: IconProps) => (
  <Icon {...p}>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.6-5.7" />
    <path d="M19.8 4.5v3.6h-3.6" />
  </Icon>
);

export const IconZoom = (p: IconProps) => (
  <Icon {...p}><circle cx="11" cy="11" r="6.5" /><path d="M15.8 15.8 21 21M8.5 11h5M11 8.5v5" /></Icon>
);

export const IconTip = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9.2 16.5a5.8 5.8 0 1 1 5.6 0v1.8H9.2z" />
    <path d="M10 21h4" />
  </Icon>
);

export const IconLabels = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12.6 3.5H20v7.4L11 20 4 13z" />
    <circle cx="16.4" cy="7.6" r="1.3" />
  </Icon>
);

export const IconReset = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.6-5.7" />
    <path d="M4.2 4.5v3.6h3.6" />
  </Icon>
);

export const IconStand = (p: IconProps) => (
  <Icon {...p}>
    <ellipse cx="12" cy="17.5" rx="8" ry="3.2" />
    <path d="M12 14V6" />
    <path d="M12 6c2.4-.7 4.1-2.4 4.5-4.6C14.1 1.8 12.4 3.5 12 6Z" />
  </Icon>
);

export const IconCube = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3.2 20 7.6v8.8L12 20.8 4 16.4V7.6z" />
    <path d="M4 7.6 12 12l8-4.4M12 12v8.8" />
  </Icon>
);

/* ------------------------------------------------------------ interface ---- */

export const IconSearch = (p: IconProps) => (
  <Icon {...p}><circle cx="11" cy="11" r="6.5" /><path d="M15.8 15.8 21 21" /></Icon>
);

export const IconBookmark = (p: IconProps) => (
  <Icon {...p}><path d="M6.5 3.5h11v17l-5.5-4-5.5 4z" /></Icon>
);

export const IconHeart = ({ filled, ...p }: IconProps & { filled?: boolean }) => (
  <Icon {...p} fill={filled ? 'currentColor' : 'none'}>
    <path d="M12 20s-7.5-4.4-7.5-9.4A4.1 4.1 0 0 1 12 7.8a4.1 4.1 0 0 1 7.5 2.8c0 5-7.5 9.4-7.5 9.4Z" />
  </Icon>
);

export const IconChevronRight = (p: IconProps) => (
  <Icon {...p}><path d="m9.5 5.5 7 6.5-7 6.5" /></Icon>
);

export const IconChevronDown = (p: IconProps) => (
  <Icon {...p}><path d="m5.5 9.5 6.5 6 6.5-6" /></Icon>
);

export const IconArrowRight = (p: IconProps) => (
  <Icon {...p}><path d="M4.5 12h14M13 6.5l5.5 5.5L13 17.5" /></Icon>
);

export const IconArrowLeft = (p: IconProps) => (
  <Icon {...p}><path d="M19.5 12h-14M11 6.5 5.5 12 11 17.5" /></Icon>
);

export const IconClose = (p: IconProps) => (
  <Icon {...p}><path d="M6 6l12 12M18 6 6 18" /></Icon>
);

export const IconMenu = (p: IconProps) => (
  <Icon {...p}><path d="M4 7h16M4 12h16M4 17h11" /></Icon>
);

export const IconMore = (p: IconProps) => (
  <Icon {...p} strokeWidth={2}><path d="M6 12h.01M12 12h.01M18 12h.01" /></Icon>
);

export const IconCheck = (p: IconProps) => (
  <Icon {...p} strokeWidth={2}><path d="m5 12.5 4.5 4.5L19 7" /></Icon>
);

export const IconPlay = (p: IconProps) => (
  <Icon {...p}><path d="M8 5.4v13.2L19 12z" /></Icon>
);

export const IconHelp = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.6 9.4A2.5 2.5 0 0 1 14.5 10c0 1.7-2.5 2-2.5 3.6M12 17h.01" />
  </Icon>
);

/* ------------------------------------------------------- education cards ---- */

export const IconLeaf = (p: IconProps) => (
  <Icon {...p}>
    <path d="M19 5c0 7.5-4.2 11.8-10.9 11.8C8.1 10.3 12.3 5 19 5Z" />
    <path d="M5 20c0-4.4 2-8 6-10.6" />
  </Icon>
);

export const IconBowl = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3.5 11h17a8.5 8.5 0 0 1-17 0Z" />
    <path d="M8.5 8c0-1.6 1.5-2 1.5-3.4M12.5 7.5c0-1.9 1.8-2.4 1.8-4" />
  </Icon>
);

export const IconEmbryo = (p: IconProps) => (
  <Icon {...p}>
    <ellipse cx="12" cy="12" rx="5.4" ry="8.6" />
    <path d="M12 17.6V9.4M12 9.4c0-1.6 1.3-2.6 2.6-2.8M12 13c-1.3-.2-2.4-1.1-2.6-2.5" />
  </Icon>
);

export const IconGermination = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 20v-7" />
    <path d="M12 13c0-2.2 1.6-3.6 3.8-3.8C15.6 11.4 14.1 13 12 13Z" />
    <path d="M12 15.5c-2.1 0-3.6-1.6-3.8-3.8 2.2.2 3.8 1.6 3.8 3.8Z" />
    <path d="M6.5 20h11" />
  </Icon>
);

export const IconGlobe = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3.2 9.5h17.6M3.2 14.5h17.6" />
    <ellipse cx="12" cy="12" rx="4" ry="9" />
  </Icon>
);

export const IconUses = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 9.5h14L17.8 20H6.2z" />
    <path d="M9 9.5V7a3 3 0 0 1 6 0v2.5" />
  </Icon>
);

/* ------------------------------------------------------------ key facts ---- */

export const IconFactType = (p: IconProps) => (
  <Icon {...p}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.2" /></Icon>
);

export const IconFactStorage = (p: IconProps) => (
  <Icon {...p}>
    <ellipse cx="12" cy="12" rx="5" ry="8" />
    <path d="M9.6 8.5c1.6 1 3.2 1 4.8 0" />
  </Icon>
);

export const IconFactGermination = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 20V11" />
    <path d="M12 11c0-2 1.5-3.2 3.4-3.4C15.2 9.6 13.9 11 12 11Z" />
    <path d="M8.6 16H5.5M18.5 16h-3.1" />
  </Icon>
);

export const IconFactImportance = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3.5 14.4 9l6 .5-4.6 3.9 1.4 5.8L12 16.1 6.8 19.2l1.4-5.8L3.6 9.5l6-.5z" />
  </Icon>
);

export const IconFactFamily = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 4v16M12 9.5 7 6.5M12 13.5 17 10.5M12 17l-5-3" />
  </Icon>
);

export const IconFactSize = (p: IconProps) => (
  <Icon {...p}><path d="M4 8v8M20 8v8M4 12h16" /></Icon>
);

/* ------------------------------------------------------------ use icons ---- */

export const IconUseFood = (p: IconProps) => (
  <Icon {...p}><path d="M7 3.5v7a2.5 2.5 0 0 0 5 0v-7M9.5 13.5V20M17 3.5c1.6 1.2 2 6.4-1 7.4V20" /></Icon>
);

export const IconUseFeed = (p: IconProps) => (
  <Icon {...p}><path d="M4 19h16M6 19V9.5l6-4.5 6 4.5V19" /><path d="M10 19v-5h4v5" /></Icon>
);

export const IconUseOil = (p: IconProps) => (
  <Icon {...p}><path d="M12 3.5c3 4 4.8 6.3 4.8 9a4.8 4.8 0 0 1-9.6 0c0-2.7 1.8-5 4.8-9Z" /></Icon>
);

export const IconUseFibre = (p: IconProps) => (
  <Icon {...p}><path d="M5 4c3 4 3 12 0 16M12 4c3 4 3 12 0 16M19 4c-3 4-3 12 0 16" /></Icon>
);

export const IconUseStarch = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="8.5" cy="14.5" r="3" /><circle cx="15" cy="16" r="2.4" /><circle cx="12.5" cy="9.5" r="2.7" />
  </Icon>
);

export const IconUseBiofuel = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3.5c2.6 3.4 4.2 5.6 4.2 8a4.2 4.2 0 0 1-8.4 0c0-2.4 1.6-4.6 4.2-8Z" />
    <path d="M9.5 20h5" />
  </Icon>
);

export const IconUseIndustrial = (p: IconProps) => (
  <Icon {...p}><path d="M4 20V10l5 3.5V10l5 3.5V10l6 4v6z" /></Icon>
);

export const IconUseProtein = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="8" cy="8" r="3.2" /><circle cx="16" cy="16" r="3.2" />
    <path d="M10.2 10.2l3.6 3.6" />
  </Icon>
);

/* -------------------------------------------------------------- climate ---- */

export const IconThermometer = (p: IconProps) => (
  <Icon {...p}>
    <path d="M14 13.5V6a2 2 0 1 0-4 0v7.5a4 4 0 1 0 4 0Z" />
  </Icon>
);

export const IconRain = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7.5 14a4 4 0 0 1 .4-8 5 5 0 0 1 9.4 1.4 3.4 3.4 0 0 1-.6 6.6" />
    <path d="M9 18l-.8 2M13 18l-.8 2M17 18l-.8 2" />
  </Icon>
);
