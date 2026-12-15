"use client";

import { useRef, useState } from "react";
import { Lock } from "lucide-react";
import { saveControlProfile } from "@/lib/api-client";
import type { ControlProfileState } from "@/lib/control-contract";
import { PROFILE_DESCRIPTIONS } from "@/lib/monitoring-profile";
import { PROFILE_ICONS } from "@/components/ui/profile";
import styles from "./control.module.css";

type ProfileId = ControlProfileState["active"];

/**
 * Chooses which TESIS checkout and config template Settings, Doctor, and
 * launches use. The server owns the mapping to paths; the request carries only
 * an enum member. Switching never starts a run and never touches a checkout.
 */
export function ProfileSwitcher({
  state,
  controlEnabled,
  runActive,
  blockedReason = null,
  onChanged,
}: {
  state: ControlProfileState | null | undefined;
  controlEnabled: boolean;
  runActive: boolean;
  /** Extra local reason to hold the switch, e.g. unsaved Settings edits. */
  blockedReason?: string | null;
  onChanged: () => void;
}) {
  const [pending, setPending] = useState<ProfileId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  if (!state) return null;
  const disabledReason = state.pinned
    ? "Pinned by TESIS_CONTROL_PROFILE on this server."
    : !controlEnabled
      ? "The control plane is read-only."
      : runActive
        ? "An experiment is running. Cancel it before switching profiles."
        : blockedReason;
  const active = state.options.find((option) => option.id === state.active);

  async function choose(profile: ProfileId) {
    if (profile === state!.active || disabledReason || pending) return;
    const label = state!.options.find((option) => option.id === profile)?.label ?? profile;
    if (!window.confirm(`Switch the control profile to ${label}? Settings, Doctor, and new launches will use its checkout and config template. Existing results are not changed.`)) return;
    const ticket = ++request.current;
    setPending(profile);
    setError(null);
    try {
      await saveControlProfile(profile);
      if (ticket === request.current) onChanged();
    } catch (cause) {
      if (ticket === request.current) setError(cause instanceof Error ? cause.message : "Profile change failed");
    } finally {
      if (ticket === request.current) setPending(null);
    }
  }

  return (
    <section className={styles.profileSwitcher} aria-labelledby="control-profile-title">
      <div className={styles.profileSwitcherHead}>
        <h2 id="control-profile-title">Monitoring profile</h2>
        {disabledReason && <span className={styles.profileLocked}><Lock size={13} aria-hidden="true" />{disabledReason}</span>}
      </div>
      <div className="profile-filter" role="radiogroup" aria-label="Control profile" aria-describedby="control-profile-detail">
        {state.options.map((option) => {
          const Icon = PROFILE_ICONS[option.id];
          const checked = option.id === state.active;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={checked}
              disabled={Boolean(disabledReason) || Boolean(pending) || (!option.checkoutConfigured && !checked)}
              title={option.checkoutConfigured ? PROFILE_DESCRIPTIONS[option.id] : "Checkout root is not configured on this server"}
              onClick={() => void choose(option.id)}
            >
              <Icon size={14} aria-hidden="true" />
              {option.label}
              {pending === option.id && <span className="sr-only"> (switching)</span>}
            </button>
          );
        })}
      </div>
      <p id="control-profile-detail" className="helper-copy">
        {active ? <>Checkout <code>{active.checkoutRoot}</code> · template <code>{active.sourceConfig}</code>. </> : null}
        Live sandbox and provider runs still need explicit authorization at launch.
      </p>
      {error && <p className="notice notice-error" role="alert">{error}</p>}
    </section>
  );
}
