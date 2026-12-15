import { readFileSync, promises as fs } from "node:fs";
import path from "node:path";

import { legacyRoot, revisedRoot } from "@/lib/server/fs-util";
import { MONITORING_PROFILES, PROFILE_LABELS, isKnownProfile, type KnownMonitoringProfile } from "@/lib/monitoring-profile";

/**
 * Active control profile for the runtime control plane.
 *
 * The profile is an enum chosen by the operator. It only ever selects a
 * server-side checkout root and config template from this fixed table; a
 * request value never reaches a filesystem path, argv, or environment
 * variable directly.
 *
 * Resolution order: `TESIS_CONTROL_PROFILE` (operator pin) → the web-owned
 * selection file → `legacy_rubric` (the historical single-checkout default,
 * which keeps `.tesis-web/config.yaml` and `TESIS_ROOT/config.yaml`).
 */

export type ControlProfile = KnownMonitoringProfile;
export const CONTROL_PROFILES = MONITORING_PROFILES;

/** Web-owned state directory; duplicated from paths.ts to avoid an import cycle. */
function stateDirectory(): string {
  const configured = process.env.TESIS_WEB_STATE_DIR?.trim();
  return configured ? path.resolve(configured) : path.join(process.cwd(), ".tesis-web");
}
function selectionPath(): string {
  return path.join(stateDirectory(), "control-profile.json");
}

export function pinnedControlProfile(): ControlProfile | null {
  const pinned = process.env.TESIS_CONTROL_PROFILE?.trim();
  return isKnownProfile(pinned) ? pinned : null;
}

export function activeControlProfile(): ControlProfile {
  const pinned = pinnedControlProfile();
  if (pinned) return pinned;
  try {
    const saved = (JSON.parse(readFileSync(selectionPath(), "utf8")) as { profile?: unknown }).profile;
    if (isKnownProfile(saved)) return saved;
  } catch {
    /* No saved selection yet. */
  }
  return "legacy_rubric";
}

export async function saveControlProfile(profile: ControlProfile): Promise<void> {
  await fs.mkdir(stateDirectory(), { recursive: true });
  const target = selectionPath(), temporary = `${target}.${process.pid}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify({ profile, savedAt: new Date().toISOString() })}\n`, { encoding: "utf8", mode: 0o600 });
  await fs.rename(temporary, target);
}

/** Checkout that owns a profile: the legacy conference line or the revised line. */
export function checkoutRootFor(profile: ControlProfile = activeControlProfile()): string {
  return profile === "legacy_rubric" ? legacyRoot() : revisedRoot();
}

/** TESIS config template a profile is seeded from and synced back to. */
export function sourceConfigNameFor(profile: ControlProfile = activeControlProfile()): string {
  return profile === "revised_crapi" ? "config_crapi.yaml" : "config.yaml";
}

/** Optional per-checkout interpreter override, then the shared TESIS_PYTHON. */
export function pythonOverrideFor(profile: ControlProfile = activeControlProfile()): string | null {
  const scoped = profile === "legacy_rubric" ? process.env.TESIS_LEGACY_PYTHON : process.env.TESIS_REVISED_PYTHON;
  return scoped?.trim() || process.env.TESIS_PYTHON?.trim() || null;
}

export type ControlProfileOption = {
  id: ControlProfile;
  label: string;
  checkoutRoot: string;
  sourceConfig: string;
  checkoutConfigured: boolean;
};

export function controlProfileOptions(): ControlProfileOption[] {
  return CONTROL_PROFILES.map((id) => ({
    id,
    label: PROFILE_LABELS[id],
    checkoutRoot: checkoutRootFor(id),
    sourceConfig: path.join(checkoutRootFor(id), sourceConfigNameFor(id)),
    checkoutConfigured: id === "legacy_rubric" ? !!(process.env.TESIS_LEGACY_ROOT?.trim() || process.env.TESIS_ROOT?.trim())
      : !!(process.env.TESIS_REVISED_ROOT?.trim() || process.env.TESIS_ROOT?.trim()),
  }));
}
