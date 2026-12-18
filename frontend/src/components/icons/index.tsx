const s = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

// The brand mark — the white upward chart line from the app icon / favicon.
// Sits inside the accent rounded square provided by the `.logo` box, so it
// inherits white via `currentColor`. Bolder stroke than the UI icons to match
// the icon-192 artwork.
export function LogoMark(props: React.SVGProps<SVGSVGElement>) {
  return <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" {...props}><polyline points="5 13 9 9 13 14 19 6" /></svg>;
}

export function GridIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></svg>;
}

export function WalletIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><rect x="2" y="5" width="20" height="15" rx="2" /><path d="M16 12h2" /><path d="M2 10h20" /></svg>;
}

export function ListIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><circle cx="4" cy="6" r="1" fill="currentColor" stroke="none" /><circle cx="4" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="4" cy="18" r="1" fill="currentColor" stroke="none" /></svg>;
}

export function FlagIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" /></svg>;
}

export function BudgetIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></svg>;
}

/** What if: a path that forks, for "what would happen if…". */
export function WhatIfIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><path d="M6 21V11a4 4 0 0 1 4-4h9" /><path d="M6 3v8" /><polyline points="16 4 19 7 16 10" /></svg>;
}

export function SettingsIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>;
}

export function PlusIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>;
}

export function CheckIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><polyline points="20 6 9 17 4 12" /></svg>;
}

export function MinusIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><line x1="5" y1="12" x2="19" y2="12" /></svg>;
}

export function TransferIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><polyline points="17 1 21 5 17 9" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><polyline points="7 23 3 19 7 15" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></svg>;
}

export function SunIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" /></svg>;
}

export function MoonIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>;
}

export function SearchIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>;
}

export function FilterIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" /></svg>;
}

export function RepeatIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><polyline points="17 1 21 5 17 9" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><polyline points="7 23 3 19 7 15" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" /></svg>;
}

// Two sliders: a balance set by hand (a Balance adjustment).
export function AdjustIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><line x1="4" y1="8" x2="20" y2="8" /><line x1="4" y1="16" x2="20" y2="16" /><circle cx="9" cy="8" r="2.4" fill="currentColor" /><circle cx="15" cy="16" r="2.4" fill="currentColor" /></svg>;
}

export function CalendarIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>;
}

export function UploadIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>;
}

export function EyeIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><path d="M1.5 12S5 5.5 12 5.5 22.5 12 22.5 12 19 18.5 12 18.5 1.5 12 1.5 12z" /><circle cx="12" cy="12" r="3" /></svg>;
}

export function EyeOffIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><path d="M9.9 5.7A9.8 9.8 0 0 1 12 5.5c7 0 10.5 6.5 10.5 6.5a18 18 0 0 1-3.3 4.2" /><path d="M6.4 7.4A18 18 0 0 0 1.5 12S5 18.5 12 18.5a9.9 9.9 0 0 0 4.2-.9" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /><line x1="3" y1="3" x2="21" y2="21" /></svg>;
}

// Chevrons for the account page's back link and the "View all" text links.
export function ChevronLeftIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><polyline points="15 18 9 12 15 6" /></svg>;
}

export function ChevronRightIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...s} {...props}><polyline points="9 18 15 12 9 6" /></svg>;
}
