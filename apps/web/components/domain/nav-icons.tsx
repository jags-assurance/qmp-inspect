/**
 * One small line icon per sidebar section, keyed by the nav item's own label text — so a collapsed
 * sidebar still reads as "which section is which" rather than a column of identical dots. A label
 * with no match (a future nav item added without updating this map) falls back to a plain dot rather
 * than breaking, since this is cosmetic, not load-bearing.
 */
import type { SVGProps } from "react";

function Icon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    />
  );
}

const ICONS: Record<string, (props: SVGProps<SVGSVGElement>) => React.ReactElement> = {
  Planner: (p) => (
    <Icon {...p}>
      <path d="M3.5 5h13v11.5h-13zM3.5 8.5h13M7 3v3M13 3v3M6.5 11.5h2M11.5 11.5h2M6.5 14h2" />
    </Icon>
  ),
  Workflow: (p) => (
    <Icon {...p}>
      <path d="M3.5 5l1.2 1.2L7 4M3.5 10.5l1.2 1.2L7 9.5M10 5.2h6.5M10 10.7h6.5M10 16h6.5" />
      <circle cx="5" cy="16" r="1.2" />
    </Icon>
  ),
  Guide: (p) => (
    <Icon {...p}>
      <circle cx="10" cy="10" r="7" />
      <path d="M7.9 8a2.1 2.1 0 114 .7c-.4 1-1.9 1.2-1.9 2.5M10 14h.01" />
    </Icon>
  ),
  Settings: (p) => (
    <Icon {...p}>
      <path d="M3 6h7M14 6h3M3 14h3M10 14h7" />
      <circle cx="12" cy="6" r="2" />
      <circle cx="8" cy="14" r="2" />
    </Icon>
  ),
  "← JAGS Assurance": (p) => (
    <Icon {...p}>
      <circle cx="10" cy="10" r="7" />
      <path d="M11.5 7L8.5 10l3 3" />
    </Icon>
  ),
  Dashboard: (p) => (
    <Icon {...p}>
      <rect x="3" y="3" width="6" height="6" rx="1" />
      <rect x="11" y="3" width="6" height="6" rx="1" />
      <rect x="3" y="11" width="6" height="6" rx="1" />
      <rect x="11" y="11" width="6" height="6" rx="1" />
    </Icon>
  ),
  "Start work": (p) => (
    <Icon {...p}>
      <path d="M6 3.5l9 6.5-9 6.5z" strokeLinejoin="round" />
    </Icon>
  ),
  Projects: (p) => (
    <Icon {...p}>
      <path d="M3 6.5a1 1 0 011-1h4l1.5 2H16a1 1 0 011 1V15a1 1 0 01-1 1H4a1 1 0 01-1-1z" />
    </Icon>
  ),
  ITPs: (p) => (
    <Icon {...p}>
      <rect x="5" y="3" width="10" height="14" rx="1.5" />
      <path d="M7.5 7h5M7.5 10h5M7.5 13h3" />
    </Icon>
  ),
  NCRs: (p) => (
    <Icon {...p}>
      <path d="M10 3.5l7 12.5H3l7-12.5z" strokeLinejoin="round" />
      <path d="M10 8.5v3" />
      <circle cx="10" cy="13.5" r="0.75" fill="currentColor" stroke="none" />
    </Icon>
  ),
  Observations: (p) => (
    <Icon {...p}>
      <path d="M2.5 10S5.5 4.5 10 4.5 17.5 10 17.5 10 14.5 15.5 10 15.5 2.5 10 2.5 10z" />
      <circle cx="10" cy="10" r="2.25" />
    </Icon>
  ),
  "Standalone Assignments": (p) => (
    <Icon {...p}>
      <path d="M8 3h4M9 3v4.5L5.5 15a1.2 1.2 0 001 1.8h7a1.2 1.2 0 001-1.8L11 7.5V3" strokeLinejoin="round" />
    </Icon>
  ),
  "Document Vault": (p) => (
    <Icon {...p}>
      <rect x="4" y="8.5" width="12" height="8" rx="1.5" />
      <path d="M6.5 8.5V6a3.5 3.5 0 017 0v2.5" />
    </Icon>
  ),
  Handover: (p) => (
    <Icon {...p}>
      <path d="M3 10h11" />
      <path d="M10.5 6l3.5 4-3.5 4" strokeLinejoin="round" />
    </Icon>
  ),
  "Client Organisations": (p) => (
    <Icon {...p}>
      <rect x="4.5" y="3.5" width="8" height="13" rx="1" />
      <path d="M7 6.5h.01M10 6.5h.01M7 9.5h.01M10 9.5h.01M7 12.5h.01M10 12.5h.01" />
      <path d="M12.5 8.5H15a1 1 0 011 1v6.5h-3.5" />
    </Icon>
  ),
  "Master ITP Library": (p) => (
    <Icon {...p}>
      <path d="M4 4.5A1.5 1.5 0 015.5 3H10v14H5.5A1.5 1.5 0 014 15.5z" />
      <path d="M16 4.5A1.5 1.5 0 0014.5 3H10v14h4.5a1.5 1.5 0 001.5-1.5z" />
    </Icon>
  ),
  Numbering: (p) => (
    <Icon {...p}>
      <path d="M4 6.5h12M4 10h12M4 13.5h8" />
      <path d="M4 6.5v0" />
    </Icon>
  ),
  Reporting: (p) => (
    <Icon {...p}>
      <path d="M4 16V9M9 16V4M14 16v-6" />
      <path d="M3 16h13" />
    </Icon>
  ),
  "Organisation Settings": (p) => (
    <Icon {...p}>
      <circle cx="10" cy="10" r="2.5" />
      <path d="M10 3.5v2M10 14.5v2M16.5 10h-2M5.5 10h-2M14.6 5.4l-1.4 1.4M6.8 13.2l-1.4 1.4M14.6 14.6l-1.4-1.4M6.8 6.8L5.4 5.4" />
    </Icon>
  ),
  "Reports & Documents": (p) => (
    <Icon {...p}>
      <path d="M4 16V9M9 16V4M14 16v-6" />
      <path d="M3 16h13" />
    </Icon>
  ),
  "Client Management": (p) => (
    <Icon {...p}>
      <rect x="4.5" y="3.5" width="8" height="13" rx="1" />
      <path d="M7 6.5h.01M10 6.5h.01M7 9.5h.01M10 9.5h.01M7 12.5h.01M10 12.5h.01" />
      <path d="M12.5 8.5H15a1 1 0 011 1v6.5h-3.5" />
    </Icon>
  ),
  Libraries: (p) => (
    <Icon {...p}>
      <path d="M4 4.5A1.5 1.5 0 015.5 3H10v14H5.5A1.5 1.5 0 014 15.5z" />
      <path d="M16 4.5A1.5 1.5 0 0014.5 3H10v14h4.5a1.5 1.5 0 001.5-1.5z" />
    </Icon>
  ),
  "Access & Roles": (p) => (
    <Icon {...p}>
      <circle cx="7.5" cy="7" r="2.5" />
      <path d="M2.5 16c0-2.5 2.2-4.5 5-4.5s5 2 5 4.5" />
      <path d="M13 8a2 2 0 100-4 2 2 0 000 4z" />
      <path d="M12.5 11.5c1.9.4 3.5 1.9 3.5 3.7" />
    </Icon>
  ),
  "Numbering & Branding": (p) => (
    <Icon {...p}>
      <path d="M4 6.5h12M4 10h12M4 13.5h8" />
    </Icon>
  ),
  "Insights & Usage": (p) => (
    <Icon {...p}>
      <path d="M4 16V9M9 16V4M14 16v-6" />
      <path d="M3 16h13" />
    </Icon>
  ),
  "Sync & Traceability": (p) => (
    <Icon {...p}>
      <path d="M5 8.5a5 5 0 018.5-3M15 5v3.5H11.5" />
      <path d="M15 11.5a5 5 0 01-8.5 3M5 15v-3.5H8.5" />
    </Icon>
  ),
  "Staff Access": (p) => (
    <Icon {...p}>
      <circle cx="7.5" cy="7" r="2.5" />
      <path d="M2.5 16c0-2.5 2.2-4.5 5-4.5s5 2 5 4.5" />
      <path d="M13 8a2 2 0 100-4 2 2 0 000 4z" />
      <path d="M12.5 11.5c1.9.4 3.5 1.9 3.5 3.7" />
    </Icon>
  ),
};

const FALLBACK = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <circle cx="10" cy="10" r="2" fill="currentColor" stroke="none" />
  </Icon>
);

// Merged sidebar entries reuse their lead page's icon.
ICONS["Site work"] = ICONS["Start work"];
ICONS["NCRs & Observations"] = ICONS.NCRs;

export function NavIcon({ label, className }: { label: string; className?: string }) {
  const Cmp = ICONS[label] ?? FALLBACK;
  return <Cmp className={className ?? "h-4 w-4 shrink-0"} />;
}
