import type { SVGProps } from "react";

type Props = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...props }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function SearchIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </Icon>
  );
}

export function HeartIcon({ filled, ...props }: Props & { filled?: boolean }) {
  return (
    <Icon {...props} fill={filled ? "currentColor" : "none"}>
      <path d="M12 20.2 4.3 12.8a5.1 5.1 0 0 1 0-7.2 5.1 5.1 0 0 1 7.2 0l.5.5.5-.5a5.1 5.1 0 0 1 7.2 0 5.1 5.1 0 0 1 0 7.2Z" />
    </Icon>
  );
}

export function XIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  );
}

export function PlusIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

export function CheckIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m5 12.5 4.5 4.5L19 6.5" />
    </Icon>
  );
}

export function PlayIcon(props: Props) {
  return (
    <Icon {...props} fill="currentColor" stroke="none">
      <path d="M8 5.2c0-.8.9-1.3 1.6-.9l9.2 6.8c.6.4.6 1.4 0 1.8l-9.2 6.8c-.7.4-1.6-.1-1.6-.9Z" />
    </Icon>
  );
}

export function ArrowLeftIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </Icon>
  );
}

export function ChevronLeftIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m15 5-7 7 7 7" />
    </Icon>
  );
}

export function ChevronRightIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m9 5 7 7-7 7" />
    </Icon>
  );
}

export function ChevronDownIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m5 9 7 7 7-7" />
    </Icon>
  );
}

export function UserIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.5 20c.8-3.5 3.7-5.4 7.5-5.4s6.7 1.9 7.5 5.4" />
    </Icon>
  );
}

export function StarIcon({ filled = true, ...props }: Props & { filled?: boolean }) {
  return (
    <Icon {...props} fill={filled ? "currentColor" : "none"} stroke={filled ? "none" : "currentColor"}>
      <path d="m12 3.6 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8Z" />
    </Icon>
  );
}

export function ClockIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Icon>
  );
}

export function BookmarkIcon({ filled, ...props }: Props & { filled?: boolean }) {
  return (
    <Icon {...props} fill={filled ? "currentColor" : "none"}>
      <path d="M6 4.5h12v16l-6-4-6 4Z" />
    </Icon>
  );
}

export function CompassIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15.8 8.2-2 5.6-5.6 2 2-5.6Z" />
    </Icon>
  );
}

export function GridIcon(props: Props) {
  return (
    <Icon {...props}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </Icon>
  );
}

export function SlidersIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </Icon>
  );
}

export function LogOutIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M14 5h4.5v14H14M10 8l-4 4 4 4M6 12h9" />
    </Icon>
  );
}

export function DownloadIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 4v11M8 11l4 4 4-4M5 19.5h14" />
    </Icon>
  );
}

export function TrashIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M5 7h14M10 7V4.5h4V7M7 7l.8 13h8.4L17 7M10 10.5v6M14 10.5v6" />
    </Icon>
  );
}

export function InfoIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 10.5V16M12 7.6v.2" />
    </Icon>
  );
}

export function ExternalIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M13 5h6v6M19 5l-8 8" />
      <path d="M18 14v4.5H5.5V6H10" />
    </Icon>
  );
}

export function FilmIcon(props: Props) {
  return (
    <Icon {...props}>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <path d="M3.5 9h17M3.5 15h17M8 5v14M16 5v14" />
    </Icon>
  );
}

export function ShuffleIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M4 7h3l10 10h3M4 17h3l3-3M14 7h6M17 4l3 3-3 3M17 14l3 3-3 3" />
    </Icon>
  );
}


export function EyeOffIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M4 4l16 16M10.6 6.2A9.8 9.8 0 0 1 12 6c4.5 0 7.5 3.3 9 6a15 15 0 0 1-3 3.6M6.2 7.7A15 15 0 0 0 3 12c1.5 2.7 4.5 6 9 6 1 0 1.9-.2 2.8-.5" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </Icon>
  );
}

export function GlobeIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5S14.4 18.1 12 20.5C9.6 18.1 8.5 15.2 8.5 12S9.6 5.9 12 3.5Z" />
    </Icon>
  );
}
