import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;

/** Caisse classique : cube orange (comme dans Serato). */
export function CrateIcon(props: P) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden {...props}>
      <path d="M8 1.5 14 4.5v7L8 14.5 2 11.5v-7z" fill="#e9963a" />
      <path d="M8 1.5 14 4.5 8 7.5 2 4.5z" fill="#f6b45a" />
      <path d="M8 7.5v7l6-3v-7z" fill="#c8761f" />
    </svg>
  );
}

/** Caisse intelligente : cube bleu marqué « S ». */
export function SmartCrateIcon(props: P) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden {...props}>
      <path d="M8 1.5 14 4.5v7L8 14.5 2 11.5v-7z" fill="#3d8fe0" />
      <path d="M8 1.5 14 4.5 8 7.5 2 4.5z" fill="#6cb0f0" />
      <path d="M8 7.5v7l6-3v-7z" fill="#2a6fb8" />
      <text x="10.9" y="12.6" fontSize="6.5" fontWeight="700" textAnchor="middle" fill="#fff" fontFamily="system-ui, sans-serif">S</text>
    </svg>
  );
}

export function FolderIcon(props: P) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden {...props}>
      <path d="M1.5 4a1 1 0 0 1 1-1h3.6l1.4 1.5h6a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function AllIcon(props: P) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden {...props}>
      <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <path d="M8 1.5v13M1.5 8h13M3.4 3.4l9.2 9.2M12.6 3.4l-9.2 9.2" />
      </g>
    </svg>
  );
}

export function Chevron({ open, ...props }: P & { open: boolean }) {
  return (
    <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden style={{ transform: open ? 'rotate(90deg)' : undefined, transition: 'transform .12s' }} {...props}>
      <path d="M3 1.5 7 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function SearchIcon(props: P) {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden {...props}>
      <circle cx="6.8" cy="6.8" r="4.8" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="m10.4 10.4 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function LockIcon(props: P) {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden {...props}>
      <rect x="3" y="7" width="10" height="7.5" rx="1.2" fill="currentColor" />
      <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function InfoIcon(props: P) {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden {...props}>
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 7v4.5M8 4.6v.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function PaletteIcon(props: P) {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden {...props}>
      <path d="M8 1.5a6.5 6.5 0 1 0 0 13c1 0 1.4-.7 1-1.6-.4-.9.2-1.9 1.2-1.9h1.3A3 3 0 0 0 14.5 8 6.5 6.5 0 0 0 8 1.5z" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="5" cy="7" r="1" fill="currentColor" />
      <circle cx="8" cy="4.6" r="1" fill="currentColor" />
      <circle cx="11" cy="6.6" r="1" fill="currentColor" />
    </svg>
  );
}

export function UndoIcon(props: P) {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden {...props}>
      <path d="M5.5 3 2.5 6l3 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 6h6.5a4 4 0 0 1 0 8H7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function RedoIcon(props: P) {
  return <UndoIcon style={{ transform: 'scaleX(-1)' }} {...props} />;
}

export function Logo() {
  return (
    <span className="logo" aria-label="DJHUB">
      <span className="logo-word">djhub</span>
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden>
        <circle cx="10" cy="10" r="9" fill="#1e88e5" />
        <g fill="#fff">
          <rect x="5" y="8" width="1.6" height="4" rx=".8" />
          <rect x="7.6" y="5.5" width="1.6" height="9" rx=".8" />
          <rect x="10.2" y="7" width="1.6" height="6" rx=".8" />
          <rect x="12.8" y="8.8" width="1.6" height="2.4" rx=".8" />
        </g>
      </svg>
      <span className="logo-sub">Library</span>
    </span>
  );
}
