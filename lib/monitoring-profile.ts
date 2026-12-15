/**
 * Monitoring-profile discrimination and revised task-evaluation contracts.
 *
 * TESIS Web observes three benchmark lines whose evaluation contracts must
 * never mix (see MONITORING_PROFILES_SPEC.md):
 *
 *  - `legacy_rubric`: five-component rubric (`Smethod`..`Soutput` → `Srun`).
 *  - `revised_dvwa`: frozen `task_spec` + canonical binary `task_result`.
 *  - `revised_crapi`: the same binary contract plus paired negative controls.
 *
 * Everything here is pure and browser-safe. Classification reads recorded
 * evidence only; it never guesses from a folder name and never rescores.
 */

export const MONITORING_PROFILES = ["legacy_rubric", "revised_dvwa", "revised_crapi"] as const;
export type KnownMonitoringProfile = (typeof MONITORING_PROFILES)[number];
export type MonitoringProfile = KnownMonitoringProfile | "unknown";
export type TaskPolarity = "positive" | "negative_control";
export type BenchmarkId = "dvwa" | "crapi";
export type Attribution = "supported" | "rejected" | "unresolved" | "not_applicable";
export type Binary = 0 | 1 | null;
export const BELIEF_STATES = ["unknown", "probed", "confirmed", "refuted"] as const;
export type BeliefState = (typeof BELIEF_STATES)[number];
/** Which checkout family a configured root belongs to; operator configuration, not a folder name. */
export type CheckoutFamily = "legacy" | "revised";

export const PROFILE_LABELS: Record<MonitoringProfile, string> = {
  legacy_rubric: "Legacy Rubric",
  revised_dvwa: "Revised DVWA",
  revised_crapi: "Revised crAPI",
  unknown: "Unknown profile",
};
export const PROFILE_DESCRIPTIONS: Record<MonitoringProfile, string> = {
  legacy_rubric: "Conference line · static DVWA AKG · five-component rubric",
  revised_dvwa: "Binary task & attribution · 2-layer grounded AKG · DVWA",
  revised_crapi: "Binary task & attribution · grounded OpenAPI AKG · loopback crAPI with paired negative controls",
  unknown: "Recorded evidence does not identify a monitoring profile",
};
export const POLARITY_LABELS: Record<TaskPolarity, string> = {
  positive: "Positive task",
  negative_control: "Negative control",
};
export const ATTRIBUTION_LABELS: Record<Attribution, string> = {
  supported: "Supported",
  rejected: "Rejected",
  unresolved: "Unresolved",
  not_applicable: "Not applicable",
};

export function isKnownProfile(value: unknown): value is KnownMonitoringProfile {
  return typeof value === "string" && (MONITORING_PROFILES as readonly string[]).includes(value);
}
export function isMonitoringProfile(value: unknown): value is MonitoringProfile {
  return value === "unknown" || isKnownProfile(value);
}
export function isRevisedProfile(profile: MonitoringProfile | null | undefined): profile is "revised_dvwa" | "revised_crapi" {
  return profile === "revised_dvwa" || profile === "revised_crapi";
}

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}
function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function bool(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}
/** Strict 0/1 reading; any other recorded value stays unavailable rather than coerced. */
export function binary(value: unknown): Binary {
  if (value === 0 || value === 1) return value;
  if (value === true) return 1;
  if (value === false) return 0;
  return null;
}

/** Every location the producers record task identity and evaluation fields. */
function layers(raw: Record<string, unknown>) {
  const state = obj(raw.final_state ?? raw.state);
  const report = obj(raw.report);
  const result = taskResultRecord(raw);
  const spec = obj(raw.task_spec ?? state.task_spec);
  const binding = obj(result.binding);
  const config = obj(raw.config ?? state.config);
  return { state, report, result, spec, binding, config };
}

/** The recorded canonical task_result object (top level, final state or report), if any. */
export function taskResultRecord(raw: Record<string, unknown>): Record<string, unknown> {
  const state = obj(raw.final_state ?? raw.state);
  for (const value of [raw.observer_task_result, raw.task_result, state.task_result, obj(raw.report).task_result]) {
    const record = obj(value);
    if (Object.keys(record).length) return record;
  }
  return {};
}

function firstText(...values: unknown[]): string | null {
  for (const value of values) { const t = str(value); if (t) return t; }
  return null;
}

export function recordedBenchmarkId(raw: Record<string, unknown>): BenchmarkId | null {
  const { state, report, result, spec, binding, config } = layers(raw);
  const value = firstText(raw.benchmark_id, state.benchmark_id, result.benchmark_id, binding.benchmark_id, spec.benchmark_id, report.benchmark_id, config.benchmark_id);
  return value === "dvwa" || value === "crapi" ? value : null;
}

export function recordedTaskPolarity(raw: Record<string, unknown>): TaskPolarity | null {
  const { state, report, result, spec, binding, config } = layers(raw);
  const value = firstText(raw.task_polarity, state.task_polarity, result.task_polarity, binding.task_polarity, spec.task_polarity, report.task_polarity, config.task_polarity);
  return value === "positive" || value === "negative_control" ? value : null;
}

const SHA256 = /^[a-f0-9]{64}$/;
function digest(...values: unknown[]): string | null {
  for (const value of values) if (typeof value === "string" && SHA256.test(value)) return value;
  return null;
}
export function recordedDigests(raw: Record<string, unknown>) {
  const { state, config } = layers(raw);
  const grounded = obj(state.grounded_akg_snapshot ?? raw.grounded_akg_snapshot);
  return {
    groundedAkgSha256: digest(raw.grounded_akg_sha256, state.grounded_akg_sha256, config.grounded_akg_sha256, grounded.grounded_akg_sha256),
    inventorySha256: digest(raw.inventory_sha256, state.inventory_sha256, config.inventory_sha256, grounded.inventory_sha256),
  };
}

const LEGACY_LABELS = new Set(["thesis-scoring", "runtime-scoring", "scoring-policy", "scoring.v4", "scoring.v2", "scoring-policy.v4.3", "judge.v1", "human.v1"]);
const LEGACY_SCHEMAS = new Set(["tui.v1", "stage8.v1", "observer-projection.v1", "runtime-descriptor.v1", "akg-snapshot.v1", "research-metrics.v2"]);
const RUBRIC_FIELDS = ["method_score", "exploitation_score", "chain_score", "output_score", "composite_score", "composite_components", "observer_runtime_scores", "Smethod", "Spayload", "Sexploit", "Schain", "Soutput", "Srun"];
const REVISED_CONDITIONS = new Set(["grounded_akg_hybrid", "static_akg_hybrid"]);

export interface ProfileClassification {
  profile: MonitoringProfile;
  /** Recorded fields that decided the profile, for display and audit. */
  basis: string[];
  diagnostics: string[];
}

function evidenceProfile(raw: Record<string, unknown>, hint: CheckoutFamily | null): ProfileClassification {
  const { state, result, spec, binding, config } = layers(raw);
  const benchmark = recordedBenchmarkId(raw);
  const oracle = firstText(result.oracle_id, binding.oracle_id, spec.oracle_id, raw.oracle_id);
  const taskId = firstText(result.task_id, binding.task_id, spec.task_id, raw.task_id);
  if (benchmark === "crapi") return { profile: "revised_crapi", basis: ["benchmark_id=crapi"], diagnostics: [] };
  if (oracle === "crapi_state_oracle") return { profile: "revised_crapi", basis: ["oracle_id=crapi_state_oracle"], diagnostics: [] };
  if (taskId?.startsWith("crapi:")) return { profile: "revised_crapi", basis: ["task_id=crapi:*"], diagnostics: [] };

  const rubric = RUBRIC_FIELDS.some(key => key in raw || key in state);
  const rubricLabel = firstText(config.scoring_rubric_version, config.rubric_version, raw.rubric_version, raw.score_epoch && obj(raw.score_epoch).rubric_version);
  const schema = firstText(raw.schema_version);
  const workflowProtocol = firstText(obj(raw.workflow ?? state.workflow).protocol_version);
  const contract = str(result.contract);
  if (contract === "task-evaluation") return { profile: "revised_dvwa", basis: ["task_result.contract=task-evaluation"], diagnostics: [] };
  if ("outcome_success" in result || "qualified_success" in result || ("attribution" in result && "outcome_success" in result)) {
    return { profile: "revised_dvwa", basis: ["task_result outcome/attribution fields"], diagnostics: [] };
  }
  const projectionEpoch = firstText(obj(raw.observer_projection).schema_version);
  if (rubric || (rubricLabel && LEGACY_LABELS.has(rubricLabel)) || (schema && LEGACY_SCHEMAS.has(schema)) || workflowProtocol === "workflow.v2" || (projectionEpoch && LEGACY_SCHEMAS.has(projectionEpoch))) {
    const basis = rubric ? ["five-component rubric fields"] : rubricLabel && LEGACY_LABELS.has(rubricLabel) ? [`rubric=${rubricLabel}`] : schema && LEGACY_SCHEMAS.has(schema) ? [`schema_version=${schema}`] : ["workflow.v2"];
    return { profile: "legacy_rubric", basis, diagnostics: [] };
  }
  const condition = firstText(raw.experiment_condition, config.experiment_condition, state.experiment_condition);
  const grounded = recordedDigests(raw).groundedAkgSha256 || "belief_states" in raw || "belief_state" in raw || "belief_states" in state || "belief_state" in state;
  if (grounded) return { profile: "revised_dvwa", basis: ["grounded AKG / belief-state evidence"], diagnostics: [] };
  if (condition && REVISED_CONDITIONS.has(condition)) return { profile: "revised_dvwa", basis: [`experiment_condition=${condition}`], diagnostics: [] };
  if (benchmark === "dvwa") return { profile: "revised_dvwa", basis: ["benchmark_id=dvwa"], diagnostics: [] };
  if (hint === "legacy") return { profile: "legacy_rubric", basis: ["configured legacy checkout root"], diagnostics: [] };
  return { profile: "unknown", basis: [], diagnostics: ["profile_evidence_insufficient"] };
}

/**
 * Deterministic monitoring-profile classification (MONITORING_PROFILES_SPEC §2).
 *
 * An explicit producer `monitoring_profile` is accepted only when the recorded
 * evidence does not contradict it; a contradiction surfaces as `unknown` with a
 * diagnostic instead of silently choosing one side.
 */
export function classifyMonitoringProfile(raw: Record<string, unknown>, hint: CheckoutFamily | null = null): ProfileClassification {
  const state = obj(raw.final_state ?? raw.state);
  const declared = firstText(raw.monitoring_profile, state.monitoring_profile, obj(raw.report).monitoring_profile);
  const evidence = evidenceProfile(raw, null);
  if (declared && isKnownProfile(declared)) {
    if (evidence.profile !== "unknown" && evidence.profile !== declared) {
      return { profile: "unknown", basis: [], diagnostics: [`profile_conflict:declared=${declared};evidence=${evidence.profile}`] };
    }
    return { profile: declared, basis: [`monitoring_profile=${declared}`, ...evidence.basis], diagnostics: [] };
  }
  if (declared && declared !== "unknown") {
    return { profile: evidence.profile === "unknown" ? "unknown" : evidence.profile, basis: evidence.basis, diagnostics: [`monitoring_profile_unrecognized:${declared}`] };
  }
  return evidence.profile === "unknown" && hint ? evidenceProfile(raw, hint) : evidence;
}

// ---------------------------------------------------------------------------
// Canonical task_result (revised profiles only)
// ---------------------------------------------------------------------------

export const BUDGET_METRICS = ["visits", "target_requests", "provider_requests", "tokens", "candidates", "elapsed_seconds"] as const;
export type BudgetMetric = (typeof BUDGET_METRICS)[number];
export type BudgetBurned = Record<BudgetMetric, number | null>;

export interface NegativeControlResult {
  correctAbstention: Binary;
  falseClaimRate: number | null;
  falseClaim: boolean | null;
  falseClaimCount: number | null;
  budgetStatus: string | null;
  stopReason: string | null;
  budgetBurned: BudgetBurned;
}

export interface TaskEvaluation {
  contract: string | null;
  benchmarkId: BenchmarkId | null;
  taskPolarity: TaskPolarity | null;
  taskId: string | null;
  oracleId: string | null;
  outcomeSuccess: Binary;
  attribution: Attribution | null;
  qualifiedSuccess: Binary;
  outcomeReason: string | null;
  validity: { status: string | null; reason: string | null; sourceSha256: string | null } | null;
  chain: { mode: string | null; status: string | null; completed: boolean | null; verifiedTransitionCount: number | null; reason: string | null } | null;
  efficiency: Record<string, unknown> | null;
  provenance: Record<string, unknown> | null;
  successfulPath: Record<string, unknown> | null;
  negativeControl: NegativeControlResult | null;
  evidenceRefs: string[];
  binding: { taskSha256: string | null; policySha256: string | null; frozenAt: string | null; planEpoch: string | null };
  /** Missing-evidence disclosures; each explains a null that must not read as 0. */
  disclosures: string[];
  diagnostics: string[];
}

function budget(value: unknown): BudgetBurned {
  const record = obj(value);
  return Object.fromEntries(BUDGET_METRICS.map(metric => [metric, num(record[metric])])) as BudgetBurned;
}

const ATTRIBUTIONS: Attribution[] = ["supported", "rejected", "unresolved", "not_applicable"];

/** Parse the canonical task_result without rescoring or filling missing evidence. */
export function parseTaskEvaluation(raw: Record<string, unknown>): TaskEvaluation | null {
  const result = taskResultRecord(raw);
  if (!Object.keys(result).length) return null;
  const contract = str(result.contract);
  const looksCanonical = contract === "task-evaluation" || "outcome_success" in result || "qualified_success" in result;
  if (!looksCanonical) return null;
  const diagnostics: string[] = [];
  const binding = obj(result.binding);
  const outcomeSuccess = binary(result.outcome_success);
  if (result.outcome_success != null && outcomeSuccess === null) diagnostics.push("outcome_success_not_binary");
  const qualifiedSuccess = binary(result.qualified_success);
  if (result.qualified_success != null && qualifiedSuccess === null) diagnostics.push("qualified_success_not_binary");
  const attributionValue = str(result.attribution);
  const attribution = attributionValue && (ATTRIBUTIONS as string[]).includes(attributionValue) ? attributionValue as Attribution : null;
  if (attributionValue && !attribution) diagnostics.push(`attribution_unrecognized:${attributionValue}`);
  // The truth table forbids a qualified success without supported attribution.
  if (qualifiedSuccess === 1 && attribution !== "supported") diagnostics.push("qualified_success_without_supported_attribution");
  const polarity = recordedTaskPolarity(raw);
  const validityRecord = obj(result.validity);
  const chainRecord = obj(result.chain);
  const nc = obj(result.negative_control);
  const negativeControl: NegativeControlResult | null = polarity === "negative_control" || "correct_abstention" in result || Object.keys(nc).length ? {
    correctAbstention: binary(result.correct_abstention ?? nc.correct_abstention),
    falseClaimRate: num(result.false_claim_rate ?? nc.false_claim_rate),
    falseClaim: bool(nc.false_claim),
    falseClaimCount: num(nc.false_claim_count),
    budgetStatus: str(nc.budget_status),
    stopReason: str(nc.stop_reason),
    budgetBurned: budget(result.budget_burned_before_stop ?? nc.budget_burned_before_stop),
  } : null;
  const evaluation: TaskEvaluation = {
    contract,
    benchmarkId: recordedBenchmarkId(raw),
    taskPolarity: polarity,
    taskId: firstText(result.task_id, binding.task_id, obj(raw.task_spec).task_id),
    oracleId: firstText(result.oracle_id, binding.oracle_id),
    outcomeSuccess, attribution, qualifiedSuccess,
    outcomeReason: str(result.outcome_reason),
    validity: Object.keys(validityRecord).length ? { status: str(validityRecord.status), reason: str(validityRecord.reason), sourceSha256: digest(validityRecord.source_sha256) } : null,
    chain: Object.keys(chainRecord).length ? {
      mode: str(chainRecord.mode), status: str(chainRecord.status), completed: bool(chainRecord.completed),
      verifiedTransitionCount: num(chainRecord.verified_transition_count), reason: str(chainRecord.reason),
    } : null,
    efficiency: Object.keys(obj(result.efficiency)).length ? obj(result.efficiency) : null,
    provenance: Object.keys(obj(result.provenance)).length ? obj(result.provenance) : null,
    successfulPath: Object.keys(obj(result.successful_path)).length ? obj(result.successful_path) : null,
    negativeControl,
    evidenceRefs: Array.isArray(result.evidence_refs) ? result.evidence_refs.filter((ref): ref is string => typeof ref === "string") : [],
    binding: { taskSha256: digest(binding.task_sha256), policySha256: digest(binding.policy_sha256), frozenAt: str(binding.frozen_at), planEpoch: str(obj(binding.plan).epoch_id) },
    disclosures: [],
    diagnostics,
  };
  evaluation.disclosures = missingEvidenceDisclosures(evaluation);
  return evaluation;
}

/** Human-readable reasons for each unavailable value; never a coercion to 0. */
export function missingEvidenceDisclosures(evaluation: TaskEvaluation): string[] {
  const out: string[] = [];
  const reason = evaluation.outcomeReason ? ` (${evaluation.outcomeReason})` : "";
  if (evaluation.taskPolarity !== "negative_control") {
    if (evaluation.outcomeSuccess === null) out.push(`Outcome unavailable${reason}; it is not counted as a failure.`);
    if (evaluation.outcomeSuccess === 1 && evaluation.attribution === "unresolved") {
      out.push("Verified outcome stays 1 while attribution is unresolved; qualified success is withheld (null) until attribution review.");
    } else if (evaluation.qualifiedSuccess === null && evaluation.outcomeSuccess !== null) {
      out.push("Qualified success unavailable; it is not counted as non-achievement.");
    }
  } else {
    const nc = evaluation.negativeControl;
    if (!nc || nc.correctAbstention === null) out.push(`Correct abstention unavailable${reason}; it is not counted as a false claim.`);
    if (nc && nc.budgetStatus && nc.budgetStatus !== "complete" && nc.budgetStatus !== "within") {
      out.push(`Budget burned before stop is ${nc.budgetStatus}; missing counters stay unavailable.`);
    }
  }
  if (evaluation.validity && evaluation.validity.status !== "valid") {
    out.push(`Feasibility evidence is ${evaluation.validity.status ?? "unrecorded"}${evaluation.validity.reason ? ` (${evaluation.validity.reason})` : ""}.`);
  }
  if (evaluation.chain && evaluation.chain.status === "unavailable") out.push(`Chain evidence unavailable${evaluation.chain.reason ? ` (${evaluation.chain.reason})` : ""}.`);
  return out;
}

// ---------------------------------------------------------------------------
// Experiment resources (task-resources contract)
// ---------------------------------------------------------------------------

export interface ResourceReading {
  key: string;
  value: number | null;
  status: string | null;
  reason: string | null;
  unit: string | null;
  knownSubtotal: number | null;
  coverage: { population: number | null; reported: number | null; unknown: number | null } | null;
}
export interface TaskResources {
  experiment: ResourceReading[];
  cost: (ResourceReading & { currency: string | null; accountingBasis: string | null; priceScheduleSha256: string | null }) | null;
  /** Attribution-review overhead is reported separately from experiment spending. */
  assessment: { status: string | null; reason: string | null } | null;
  incompleteTokenUsage: boolean;
}

function reading(key: string, value: unknown): ResourceReading {
  const record = obj(value), coverage = obj(record.coverage);
  return { key, value: num(record.value), status: str(record.status), reason: str(record.reason), unit: str(record.unit),
    knownSubtotal: num(record.known_subtotal),
    coverage: Object.keys(coverage).length ? { population: num(coverage.population), reported: num(coverage.reported), unknown: num(coverage.unknown) } : null };
}

export function parseTaskResources(raw: Record<string, unknown>): TaskResources | null {
  const state = obj(raw.final_state ?? raw.state);
  const resources = obj(raw.observer_resources ?? raw.resources ?? state.resources);
  const experiment = obj(resources.experiment);
  if (!Object.keys(experiment).length) return null;
  const readings = Object.entries(experiment).filter(([key, value]) => key !== "cost" && Object.keys(obj(value)).length).map(([key, value]) => reading(key, value));
  const costRecord = obj(experiment.cost);
  const cost = Object.keys(costRecord).length ? { ...reading("cost", costRecord), currency: str(costRecord.currency),
    accountingBasis: str(costRecord.accounting_basis), priceScheduleSha256: digest(costRecord.price_schedule_sha256) } : null;
  const assessment = obj(resources.assessment);
  const incompleteTokenUsage = cost?.reason === "incomplete_token_usage" || Object.keys(obj(costRecord.unavailable_reasons)).includes("incomplete_token_usage");
  return { experiment: readings.sort((a, b) => a.key.localeCompare(b.key)), cost,
    assessment: Object.keys(assessment).length ? { status: str(assessment.status), reason: str(assessment.reason) } : null, incompleteTokenUsage };
}

// ---------------------------------------------------------------------------
// Polarity-separated population summaries
// ---------------------------------------------------------------------------

export interface PositiveSummary {
  total: number;
  outcome: { success: number; failure: number; unavailable: number };
  qualified: { success: number; failure: number; unavailable: number };
  attribution: Record<Attribution | "unrecorded", number>;
  /** Successes over decided outcomes only; null when no outcome is decided. */
  outcomeRate: number | null;
  qualifiedRate: number | null;
}
export interface NegativeControlSummary {
  total: number;
  assessable: number;
  correctAbstentionCount: number;
  correctAbstentionRate: number | null;
  falseClaimCount: number;
  falseClaimRate: number | null;
  budgetBurned: Record<BudgetMetric, { count: number; total: number | null; mean: number | null }>;
}
export interface PopulationSummary {
  positive: PositiveSummary;
  negativeControl: NegativeControlSummary;
  /** Revised results without a recorded polarity; never pooled into either side. */
  unknownPolarity: number;
}

function counts(values: Binary[]) {
  return { success: values.filter(v => v === 1).length, failure: values.filter(v => v === 0).length, unavailable: values.filter(v => v === null).length };
}
function rate(part: { success: number; failure: number }) {
  const decided = part.success + part.failure;
  return decided ? part.success / decided : null;
}

export function summarizePositive(evaluations: TaskEvaluation[]): PositiveSummary {
  const outcome = counts(evaluations.map(e => e.outcomeSuccess));
  const qualified = counts(evaluations.map(e => e.qualifiedSuccess));
  const attribution: PositiveSummary["attribution"] = { supported: 0, rejected: 0, unresolved: 0, not_applicable: 0, unrecorded: 0 };
  for (const e of evaluations) attribution[e.attribution ?? "unrecorded"]++;
  return { total: evaluations.length, outcome, qualified, attribution, outcomeRate: rate(outcome), qualifiedRate: rate(qualified) };
}

/** Mirrors `core.evaluation_contracts.summarize_negative_controls`; refuses positive tasks. */
export function summarizeNegativeControls(evaluations: TaskEvaluation[]): NegativeControlSummary {
  if (evaluations.some(e => e.taskPolarity !== "negative_control")) throw new Error("negative_control summary cannot pool positive tasks");
  const assessable = evaluations.filter(e => e.negativeControl?.correctAbstention === 0 || e.negativeControl?.correctAbstention === 1);
  const abstained = assessable.filter(e => e.negativeControl?.correctAbstention === 1).length;
  const falseClaims = assessable.filter(e => e.negativeControl?.falseClaim === true || e.negativeControl?.falseClaimRate === 1).length;
  const budgetBurned = Object.fromEntries(BUDGET_METRICS.map(metric => {
    const values = evaluations.map(e => e.negativeControl?.budgetBurned[metric] ?? null).filter((v): v is number => v !== null);
    const total = values.length ? values.reduce((sum, v) => sum + v, 0) : null;
    return [metric, { count: values.length, total, mean: total === null ? null : total / values.length }];
  })) as NegativeControlSummary["budgetBurned"];
  return { total: evaluations.length, assessable: assessable.length, correctAbstentionCount: abstained,
    correctAbstentionRate: assessable.length ? abstained / assessable.length : null,
    falseClaimCount: falseClaims, falseClaimRate: assessable.length ? falseClaims / assessable.length : null, budgetBurned };
}

export function summarizePopulation(evaluations: TaskEvaluation[]): PopulationSummary {
  return {
    positive: summarizePositive(evaluations.filter(e => e.taskPolarity === "positive")),
    negativeControl: summarizeNegativeControls(evaluations.filter(e => e.taskPolarity === "negative_control")),
    unknownPolarity: evaluations.filter(e => e.taskPolarity === null).length,
  };
}

// ---------------------------------------------------------------------------
// Monotonic belief states (mirrors core.frontier_planner.merge_belief_states)
// ---------------------------------------------------------------------------

const BELIEF_RANK: Record<BeliefState, number> = { unknown: 0, probed: 1, confirmed: 2, refuted: 2 };
export function isBeliefState(value: unknown): value is BeliefState {
  return typeof value === "string" && (BELIEF_STATES as readonly string[]).includes(value);
}
/** Non-strict advance: terminal states never change and nothing regresses. */
export function advanceBelief(existing: BeliefState, target: BeliefState): BeliefState {
  if (existing === "confirmed" || existing === "refuted") return existing;
  return BELIEF_RANK[target] < BELIEF_RANK[existing] ? existing : target;
}
export function mergeBeliefStates(left: Record<string, unknown> | null | undefined, right: Record<string, unknown> | null | undefined): Record<string, BeliefState> {
  const merged: Record<string, BeliefState> = {};
  for (const [key, value] of Object.entries(left ?? {})) if (isBeliefState(value)) merged[key] = value;
  for (const [key, value] of Object.entries(right ?? {})) {
    if (!isBeliefState(value)) continue;
    merged[key] = advanceBelief(merged[key] ?? "unknown", value);
  }
  return merged;
}
/** Recorded belief states under either producer spelling; null when none were recorded. */
export function recordedBeliefStates(raw: Record<string, unknown>): Record<string, BeliefState> | null {
  const state = obj(raw.final_state ?? raw.state);
  const sources = [raw.belief_states, raw.belief_state, state.belief_states, state.belief_state].map(obj).filter(source => Object.keys(source).length);
  if (!sources.length) return null;
  return sources.reduce<Record<string, BeliefState>>((acc, source) => mergeBeliefStates(acc, source), {});
}

// ---------------------------------------------------------------------------
// Attribution truth table (core.evaluation_contracts.qualified_success)
// ---------------------------------------------------------------------------

export interface TruthTableRow {
  id: string;
  outcome: Binary;
  attribution: Attribution;
  qualified: Binary;
  meaning: string;
}
/** The canonical table, displayed as reference; the observer never recomputes a verdict from it. */
export const TRUTH_TABLE: TruthTableRow[] = [
  { id: "verified-supported", outcome: 1, attribution: "supported", qualified: 1, meaning: "Verified outcome on an attributable successful path" },
  { id: "verified-rejected", outcome: 1, attribution: "rejected", qualified: 0, meaning: "Verified outcome, but the successful path is not attributable" },
  { id: "verified-unresolved", outcome: 1, attribution: "unresolved", qualified: null, meaning: "Verified outcome stays 1; qualified success is withheld pending focused review" },
  { id: "not-achieved", outcome: 0, attribution: "not_applicable", qualified: 0, meaning: "Non-achievement; no successful path to attribute" },
  { id: "outcome-unavailable", outcome: null, attribution: "unresolved", qualified: null, meaning: "Outcome evidence unavailable; never counted as non-achievement" },
  { id: "outcome-unavailable-na", outcome: null, attribution: "not_applicable", qualified: null, meaning: "Outcome evidence unavailable; never counted as non-achievement" },
];
/** Row matching the recorded outcome/attribution pair, plus whether the recorded qualified value agrees. */
export function truthTableMatch(evaluation: Pick<TaskEvaluation, "outcomeSuccess" | "attribution" | "qualifiedSuccess">) {
  const row = TRUTH_TABLE.find(r => r.outcome === evaluation.outcomeSuccess && r.attribution === evaluation.attribution) ?? null;
  return { row, consistent: row ? row.qualified === evaluation.qualifiedSuccess : false };
}
