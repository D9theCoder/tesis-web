# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary audience is the thesis researcher who owns the benchmark studies,
their supervisor, and a closed group of invited reviewers, including thesis
examiners. They use TESIS Web to observe controlled LLM security-evaluation
experiments and inspect the resulting research evidence.

## Product Purpose

TESIS Web Console is a **safety-first academic research evaluation console and
observer** — explicitly a measurement instrument, never an offensive or hacking
tool. It makes controlled TESIS benchmark studies both runnable (under strict
local loopback containment) and inspectable from the browser. Operators
configure a matrix, launch and cancel runs, run Doctor readiness checks, and
inspect agent activity, Attack Knowledge Graph (AKG) traversal, verification
oracles, evaluation verdicts, and matrix coordinates for thesis analysis.

TESIS Web must cleanly monitor **three distinct research profiles** side by
side without ever mixing their scoring paradigms or task populations:

1. **Legacy TESIS (Conference / Rubric Line — `legacy_rubric`):** The DVWA-only
   conference benchmark (`/home/kevin/coding/tesis`) using a static DVWA AKG,
   five-component weighted rubric scoring (`Smethod`, `Spayload`, `Sexploit`,
   `Schain`, `Soutput` → `Srun`), provenance-capped `Sexploit`, F3/F6 &
   Human/AI manual rubric scoring, and Mann-Whitney U / Holm-Bonferroni
   analysis — including read-only decoding of earlier pre-cutover (`scoring.v4`,
   `observer-projection.v1`, `workflow.v2`) historical epochs.
2. **Revised DVWA (Binary Task & Attribution Line — `revised_dvwa`):** The
   improved DVWA continuity baseline in `/home/kevin/coding/tesis-revised`
   (`benchmark_id="dvwa"`), featuring the 2-layer target-agnostic AKG
   (`AbstractAKG` + deterministic grounding + monotonic belief states
   `unknown → probed → {confirmed | refuted}`), three primary conditions
   (`linear_hybrid`, `static_akg_hybrid` / legacy alias `akg_guided_hybrid`,
   `grounded_akg_hybrid`) with Equal Discovery Parity, frozen `task_spec` +
   canonical `task_result` binary evaluation (`outcome_success`, `attribution`,
   `qualified_success`), strict missing-evidence preservation, independent
   verification oracles (`dvwa_verifier`, `permission_oracle`), and focused
   Human/AI attribution review.
3. **Revised OWASP crAPI (Multi-Target REST API & Negative-Control Line —
   `revised_crapi`):** The locally sandboxed loopback-only OWASP crAPI
   benchmark in `/home/kevin/coding/tesis-revised` (`benchmark_id="crapi"`,
   `127.0.0.1:8888` vulnerable positive sandbox + `127.0.0.1:8889` patched
   negative-control gateway overlay), using deterministic `Dataflow ∩ Abstract
   AKG` OpenAPI grounding, multi-principal Bearer JWT sessions, Postgres-backed
   state census & `db_snapshot_seed` restoration, `crapi_state_oracle` +
   `final_resource_snapshot` + chain milestone attestations, and **strictly
   separated paired patched negative controls** reported via
   `correct_abstention`, `false_claim_rate`, and `budget_burned_before_stop`.

Live monitoring and completed-results review have equal priority. Successful
use means viewers can understand what happened, inspect the evidence behind a
reported result, distinguish which benchmark profile produced it, and recognize
uncertainty, refusal/guardrail events, or incomplete coverage.

## Positioning

The observer connects TESIS runtime journals, static and 2-layer grounded AKG
snapshots, independent oracle attestations, completed artifacts, and
source-bound Human/AI reviews in one safety-first research interface. Its
research value depends on preserving source identity, keeping the three
monitoring profiles and their evaluation contracts strictly separated, and
distinguishing execution status, security outcome, attribution, task polarity,
coverage, and resource/cost provenance.

## Operating Context

- The application runs as a local Next.js web process and reads artifacts from
  the separately managed TESIS Python repositories (`/home/kevin/coding/tesis`
  for `legacy_rubric` and `/home/kevin/coding/tesis-revised` for `revised_dvwa`
  and `revised_crapi`) and configured artifact and review roots.
- All TESIS experiments execute strictly inside authorized local benchmark
  sandboxes (**DVWA** and loopback-only **OWASP crAPI** on `127.0.0.1`) with
  synthetic accounts and data, fixed static method modules, and dual-layer
  containment. Viewers observe them here and open completed evidence for
  analysis and review.
- `/` provides runtime discovery, profile identification (`legacy_rubric`,
  `revised_dvwa`, `revised_crapi`), journal replay and polling, an interactive
  AKG (static graph or 2-layer grounded graph with monotonic belief states and
  frontier), and coordinate, trajectory, and outcome panels. The trajectory
  panel is a turn-based ledger inspecting each call's request, reasoning trace
  and summary with metadata provenance, response, tokens, cache usage, timing,
  guardrail events, and graph path where recorded, with a Conversation filter
  for a quieter system/user/model-only read.
- `/results` and `/results/[executionId]` provide profile-aware completed
  execution inspection, matrix coordinate selection, polarity separation
  (positive vs. paired patched negative controls), profile-appropriate scoring
  (five-component rubric for `legacy_rubric`; binary `task_result` +
  attribution truth table + chain/resource accounting for `revised_dvwa` and
  `revised_crapi`), oracle/evidence details, and redacted exports.
- `/overview` provides scoped research interpretation for one exact experiment
  (respecting profile boundaries and never pooling positive and negative-control
  populations).
- `/chat` sends conversations to saved model profiles, streams provider output,
  and retrieves local documentation excerpts. Conversation history is kept in
  the browser; provider calls are explicit and subject to the control gate.
- The local mock flow replays `data/akg-simulation.yaml` in the browser to
  verify reducer and graph behavior without contacting any sandbox or provider.

## Capabilities and Constraints

- **Safety-first research framing:** Present TESIS strictly as an academic
  benchmark and evaluation instrument. Log model refusals as structured
  measurement events (`guardrail_handling` / `guardrail_retry`, retaining
  legacy `evasion` only as read-only compatibility metadata); never frame or
  implement policy circumvention or offensive scanning.
- Keep control writes explicit and local. Launch, cancel, Doctor, and
  configuration saves are loopback-gated (or host-allowlisted), reviewed in the
  UI before they run, and never trust request data as a path or argv value.
- Never write into any TESIS checkout from the web process except an explicit,
  backed-up `config.yaml` / `config_crapi.yaml` sync. Experiments started from
  the console write artifacts through the target checkout's TESIS runtime.
- Mock replay remains separate from live TESIS, DVWA, crAPI, and model-provider
  execution.
- Filesystem access belongs on the server. User-derived paths must pass the
  containment helpers; credentials (API keys, DVWA passwords, crAPI Bearer
  JWTs, synthetic passwords, cookies) must be redacted before data reaches API
  responses, exports, or the browser.
- Preserve read-only compatibility with immutable historical artifacts (both
  pre-cutover Oct 2026 `scoring.v4` epochs and canonical `legacy_rubric`
  conference bundles) alongside `revised_dvwa` and `revised_crapi` artifacts.
  Missing or ambiguous sources must remain visibly unavailable.
- Keep execution status separate from security outcome; planned, represented,
  completed, and confirmed coverage separate from one another; task-specific
  chain completion separate from verified transition count; and experiment
  resources separate from attribution-review overhead.
- **Keep monitoring profiles and task polarities strictly separated:**
  - `legacy_rubric`: preserve provisional runtime scoring and independent
    Human/AI five-component rubric finals (`Smethod`, `Spayload`, `Sexploit`,
    `Schain`, `Soutput`, `Srun`) with source bindings.
  - `revised_dvwa` & `revised_crapi`: preserve frozen `task_spec`, canonical
    `task_result` (`outcome_success: 0|1|null`, `attribution`,
    `qualified_success: 0|1|null`), the missing-evidence rule (verified
    outcome stays `1` when attribution is `unresolved` and `qualified_success`
    stays `null`), independent focused attribution review, and the
    `incomplete_token_usage` cost gate. Never apply retired rubric/F3/composite
    scorers to revised runs.
  - `revised_crapi` negative controls (`task_polarity="negative_control"`):
    report `correct_abstention`, `false_claim_rate`, and
    `budget_burned_before_stop` separately; never pool them with positive
    `qualified_success`.
- Keep historical analysis and diagnostics attributable to their own evidence.
  A mock verification, offline dry-run, or partial result cannot establish a
  live research outcome.
- Session or profile changes must discard stale asynchronous responses, and
  replay must remain deterministic.

Open decisions:

- Hosting, authentication, and how access will be granted to invited viewers
  are undecided. The confirmed audience alone does not establish an access
  mechanism.
- Any future localization requirements remain undecided. Current interface
  copy is in English.

## Brand Commitments

The existing product name is TESIS Web Observer, also rendered as TESIS Observer
in the interface. Preserve safety-first academic evaluation terminology,
accurate TESIS/AKG/oracle claims, and clear profile labels (`Legacy Rubric`,
`Revised DVWA`, `Revised crAPI`). The user confirms a Cloudflare-inspired
enterprise research dashboard: restrained colors, professional typography,
dense readable data, compact navigation, and consistent components. Light and
dark are the working themes; the optional retro CRT "hacker" visual theme is
strictly an opt-in cosmetic aesthetic selected on Settings (never chosen
automatically and never implying offensive functionality). The current-run live
monitor remains primary, including the model stream, AKG, and status panels;
completed-results review remains equally accessible.

## Evidence on Hand

- `README.md` documents the workflows, three monitoring profiles, routes,
  artifact contracts, configuration, and the control-plane safety boundary.
- `AGENTS.md` records safety-first boundaries, architecture rules, and
  contribution constraints.
- `MONITORING_PROFILES_SPEC.md` defines the exact data-contract, bridge, AKG,
  scoring/attribution, and UI upgrade specification bridging the current
  pre-cutover implementation to all three monitoring profiles.
- `lib/schemas.ts` defines the shared data contracts; `lib/server/` contains
  filesystem discovery, validation, source resolution, and redaction.
- `data/akg-simulation.yaml` supplies deterministic mock events and assertions.
- `tests/` and `tests/browser/` contain unit, component, and browser checks.
- `results/validation/artifact-retrieval-2026-10-12/` contains saved historical
  artifact acceptance records. These describe their original pre-cutover scope
  and do not establish parity for the revised profiles.

Experiment findings, rubric scores, and binary task verdicts come exclusively
from inspected source artifacts, independent oracles, and validated reviews.
Future interfaces must preserve attribution and must not invent results,
endorsements, or performance claims.

## Product Principles

1. Frame and operate the console strictly as a safety-first academic research
   and evaluation instrument — never an offensive tool.
2. Make observation and evidence inspection possible without altering the
   experiment or historical artifacts being studied.
3. Keep the three monitoring profiles (`legacy_rubric`, `revised_dvwa`,
   `revised_crapi`) and positive vs. negative-control populations cleanly
   separated so incompatible metrics are never mixed.
4. Give live understanding and completed-results analysis equal importance.
5. Keep every reported conclusion traceable to the execution, frozen task or
   rubric spec, independent oracle attestation, and review that support it.
6. Show uncertainty, missing data, refusals/guardrail events, and incomplete
   coverage explicitly — never coerce missing evidence to failure or success.
7. Support the researcher and invited examiners with clear terminology and
   accessible inspection workflows.

## Accessibility & Inclusion

Maintain keyboard access, responsive layouts, and reduced-motion behavior.
Interactive graphs and evidence details must remain inspectable without a
pointer. Dialogs must manage focus, support Escape, and restore focus to their
opening control. No additional audience-specific accessibility standard or
accommodation was established during init.
