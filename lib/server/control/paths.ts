import path from "node:path";

import {
  activeControlProfile,
  checkoutRootFor,
  pythonOverrideFor,
  sourceConfigNameFor,
  type ControlProfile,
} from "@/lib/server/control/profile";

/**
 * Server-side paths for the TESIS web control plane.
 *
 * The web never writes into a TESIS checkout: edited settings live in a
 * web-owned, profile-scoped document passed to the runtime with `--config`.
 * Artifacts still land under the selected checkout's `results/` directory
 * because the runtime resolves its relative `output_dir` against the checkout
 * it runs from. Every helper takes the control profile (an enum) and maps it
 * to a fixed server-side location.
 */

/** Repository root of this Next.js app; route handlers run with it as cwd. */
export function appRoot(): string {
  return process.cwd();
}

/** Bridge script executed by the TESIS interpreter. */
export function bridgeScriptPath(): string {
  return path.join(appRoot(), "scripts", "tesis_bridge.py");
}

/**
 * Web-owned state: the settings profiles and job registry.
 * Configurable so tests and multiple checkouts do not share a queue.
 */
export function stateDir(): string {
  const configured = process.env.TESIS_WEB_STATE_DIR?.trim();
  return configured ? path.resolve(configured) : path.join(appRoot(), ".tesis-web");
}

/** Checkout the selected profile runs from. */
export function controlRoot(profile: ControlProfile = activeControlProfile()): string {
  return checkoutRootFor(profile);
}

/**
 * Web settings document for a profile. `legacy_rubric` keeps the historical
 * `.tesis-web/config.yaml`; revised profiles get their own documents so a DVWA
 * and a crAPI study never share one config.
 */
export function profileConfigPath(profile: ControlProfile = activeControlProfile()): string {
  if (profile === "legacy_rubric") return path.join(stateDir(), "config.yaml");
  return path.join(stateDir(), "profiles", profile, "config.yaml");
}

/** The TESIS checkout document the web profile was seeded from (`config.yaml` or `config_crapi.yaml`). */
export function sourceConfigPath(profile: ControlProfile = activeControlProfile()): string {
  return path.join(checkoutRootFor(profile), sourceConfigNameFor(profile));
}

export function jobsDir(): string {
  return path.join(stateDir(), "jobs");
}

/** Provider keys entered through this UI; shared by all profiles and never returned to the browser. */
export function profileEnvPath(): string {
  return path.join(stateDir(), ".env");
}

/** Interpreter that can import the selected checkout's TESIS package. */
export function tesisPython(profile: ControlProfile = activeControlProfile()): string {
  return pythonOverrideFor(profile) ?? path.join(checkoutRootFor(profile), ".venv", "bin", "python");
}

/** Hard ceiling for short bridge calls such as schema and validation. */
export const BRIDGE_TIMEOUT_MS = 60_000;
