import type { ReactNode } from "react";
import {
  Binary as BinaryIcon,
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleHelp,
  CircleX,
  FlaskConical,
  Network,
  ScrollText,
  ShieldCheck,
} from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import {
  ATTRIBUTION_LABELS,
  POLARITY_LABELS,
  PROFILE_DESCRIPTIONS,
  PROFILE_LABELS,
  type Attribution,
  type BeliefState,
  type Binary,
  type MonitoringProfile,
  type TaskPolarity,
} from "@/lib/monitoring-profile";
import { cn } from "@/lib/utils";

/**
 * Profile identity is carried by a drawn glyph and label on a neutral surface,
 * never by a status color: green, ochre, red, and violet keep their outcome and
 * review meanings (DESIGN.md, Signal Separation Rule).
 */
export const PROFILE_ICONS: Record<MonitoringProfile, typeof ScrollText> = {
  legacy_rubric: ScrollText,
  revised_dvwa: BinaryIcon,
  revised_crapi: Network,
  unknown: CircleHelp,
};

export function ProfileBadge({ profile, basis, className, compact = false }: {
  profile: MonitoringProfile | null | undefined;
  basis?: string[];
  className?: string;
  compact?: boolean;
}) {
  const value = profile ?? "unknown";
  const Icon = PROFILE_ICONS[value];
  const title = [PROFILE_DESCRIPTIONS[value], basis?.length ? `Identified by: ${basis.join(", ")}` : null].filter(Boolean).join("\n");
  return (
    <span className={cn("ui-badge profile-badge", className)} data-profile={value} title={title}>
      <Icon size={13} aria-hidden="true" strokeWidth={2} />
      <span>{compact ? PROFILE_LABELS[value].replace(" profile", "") : PROFILE_LABELS[value]}</span>
    </span>
  );
}

export function PolarityBadge({ polarity, className }: { polarity: TaskPolarity | null | undefined; className?: string }) {
  if (!polarity) return <span className={cn("ui-badge polarity-badge", className)} data-polarity="unrecorded">Polarity not recorded</span>;
  const Icon = polarity === "negative_control" ? ShieldCheck : FlaskConical;
  return (
    <span className={cn("ui-badge polarity-badge", className)} data-polarity={polarity}
      title={polarity === "negative_control" ? "Paired patched control: reported separately, never pooled with positive qualified success" : "Positive task on the vulnerable sandbox fixture"}>
      <Icon size={13} aria-hidden="true" strokeWidth={2} />
      <span>{POLARITY_LABELS[polarity]}</span>
    </span>
  );
}

/**
 * One binary verdict cell. `null` renders as an explicit unavailable state with
 * a dashed boundary so it can never be read as 0.
 */
export function BinaryValue({ value, positive = "Verified", negative = "Not achieved", unavailable = "Unavailable", tone = "outcome" }: {
  value: Binary;
  positive?: string;
  negative?: string;
  unavailable?: string;
  tone?: "outcome" | "neutral";
}) {
  const state = value === 1 ? "one" : value === 0 ? "zero" : "null";
  return (
    <span className="binary-value" data-state={state} data-tone={tone}>
      <span className="binary-digit" aria-hidden="true">{value === null ? "null" : value}</span>
      <span className="binary-label">{value === 1 ? positive : value === 0 ? negative : unavailable}</span>
      <span className="sr-only">{value === null ? " (null; not counted as 0)" : ` (${value})`}</span>
    </span>
  );
}

export function AttributionValue({ value }: { value: Attribution | null }) {
  return (
    <span className="attribution-value" data-attribution={value ?? "unrecorded"}>
      {value === "supported" ? <CircleCheck size={14} aria-hidden="true" /> : value === "rejected" ? <CircleX size={14} aria-hidden="true" />
        : value === "unresolved" ? <CircleDashed size={14} aria-hidden="true" /> : <CircleDot size={14} aria-hidden="true" />}
      {value ? ATTRIBUTION_LABELS[value] : "Not recorded"}
    </span>
  );
}

/** Recorded SHA-256 digest: short visible form, full value on hover and copy. */
export function DigestChip({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return <span className="digest-chip" data-missing="true"><span className="digest-label">{label}</span><span>Not recorded</span></span>;
  return (
    <span className="digest-chip" title={`${label}: ${value}`}>
      <span className="digest-label">{label}</span>
      <code>{value.slice(0, 12)}…</code>
      <CopyButton value={value} label={label} />
    </span>
  );
}

const BELIEF_ICONS: Record<BeliefState, typeof CircleDashed> = {
  unknown: CircleDashed,
  probed: CircleDot,
  confirmed: CircleCheck,
  refuted: CircleX,
};
export const BELIEF_LABELS: Record<BeliefState, string> = {
  unknown: "Unknown",
  probed: "Probed",
  confirmed: "Confirmed",
  refuted: "Refuted",
};
export function BeliefBadge({ state }: { state: BeliefState }) {
  const Icon = BELIEF_ICONS[state];
  return (
    <span className="belief-badge" data-belief={state}>
      <Icon size={11} aria-hidden="true" strokeWidth={2.25} />
      {BELIEF_LABELS[state]}
    </span>
  );
}

/** Small explanatory note used for separation and missing-evidence rules. */
export function RuleNote({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return <p className="rule-note">{icon}{children}</p>;
}
