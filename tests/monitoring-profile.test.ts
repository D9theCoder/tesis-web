import { describe, expect, it } from "vitest";
import {
  advanceBelief,
  classifyMonitoringProfile,
  mergeBeliefStates,
  parseTaskEvaluation,
  parseTaskResources,
  recordedBeliefStates,
  summarizeNegativeControls,
  summarizePopulation,
  truthTableMatch,
  type TaskEvaluation,
} from "@/lib/monitoring-profile";
import { normalizeResult } from "@/lib/result-normalizer";

const SHA = (c: string) => c.repeat(64);

function revisedRun(taskResult: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    schema_version: "execution",
    execution_id: `exec-${Math.random().toString(36).slice(2, 8)}`,
    experiment_condition: "grounded_akg_hybrid",
    task_result: { contract: "task-evaluation", ...taskResult },
    ...extra,
  };
}

describe("monitoring profile classification", () => {
  it("identifies crAPI from benchmark_id, oracle, or task id before any other evidence", () => {
    expect(classifyMonitoringProfile({ benchmark_id: "crapi" }).profile).toBe("revised_crapi");
    expect(classifyMonitoringProfile({ task_result: { oracle_id: "crapi_state_oracle" } }).profile).toBe("revised_crapi");
    expect(classifyMonitoringProfile({ task_result: { task_id: "crapi:bola:vehicle-location" } }).profile).toBe("revised_crapi");
  });

  it("identifies revised DVWA from the task-evaluation contract", () => {
    const result = classifyMonitoringProfile(revisedRun({ outcome_success: 1, attribution: "supported", qualified_success: 1 }));
    expect(result.profile).toBe("revised_dvwa");
    expect(result.basis).toContain("task_result.contract=task-evaluation");
  });

  it("identifies legacy rubric artifacts, including pre-cutover versioned labels", () => {
    expect(classifyMonitoringProfile({ composite_score: 3.1 }).profile).toBe("legacy_rubric");
    expect(classifyMonitoringProfile({ config: { scoring_rubric_version: "thesis-scoring" } }).profile).toBe("legacy_rubric");
    expect(classifyMonitoringProfile({ config: { scoring_rubric_version: "scoring.v4" } }).profile).toBe("legacy_rubric");
    expect(classifyMonitoringProfile({ workflow: { protocol_version: "workflow.v2" } }).profile).toBe("legacy_rubric");
  });

  it("returns unknown with a diagnostic when a declared profile contradicts the evidence", () => {
    const result = classifyMonitoringProfile({ monitoring_profile: "legacy_rubric", benchmark_id: "crapi" });
    expect(result.profile).toBe("unknown");
    expect(result.diagnostics[0]).toMatch(/^profile_conflict:declared=legacy_rubric;evidence=revised_crapi/);
  });

  it("accepts a consistent declaration and never guesses from thin evidence", () => {
    expect(classifyMonitoringProfile({ monitoring_profile: "revised_crapi", benchmark_id: "crapi" }).profile).toBe("revised_crapi");
    const bare = classifyMonitoringProfile({ execution_id: "x" });
    expect(bare.profile).toBe("unknown");
    expect(bare.diagnostics).toContain("profile_evidence_insufficient");
    expect(classifyMonitoringProfile({ execution_id: "x" }, "legacy").profile).toBe("legacy_rubric");
  });
});

describe("binary task_result and the attribution truth table", () => {
  it("keeps a verified outcome at 1 while unresolved attribution withholds qualified success", () => {
    const evaluation = parseTaskEvaluation(revisedRun({ task_polarity: "positive", outcome_success: 1, attribution: "unresolved", qualified_success: null }))!;
    expect(evaluation.outcomeSuccess).toBe(1);
    expect(evaluation.qualifiedSuccess).toBeNull();
    const match = truthTableMatch(evaluation);
    expect(match.row?.id).toBe("verified-unresolved");
    expect(match.consistent).toBe(true);
    expect(evaluation.disclosures.join(" ")).toMatch(/Verified outcome stays 1/);
  });

  it("never converts a missing outcome into non-achievement", () => {
    const evaluation = parseTaskEvaluation(revisedRun({ task_polarity: "positive", outcome_success: null, attribution: "unresolved", qualified_success: null, outcome_reason: "oracle_unavailable" }))!;
    expect(evaluation.outcomeSuccess).toBeNull();
    expect(evaluation.disclosures[0]).toMatch(/Outcome unavailable \(oracle_unavailable\); it is not counted as a failure/);
    const population = summarizePopulation([evaluation]);
    expect(population.positive.outcome).toEqual({ success: 0, failure: 0, unavailable: 1 });
    expect(population.positive.outcomeRate).toBeNull();
  });

  it("flags but does not correct a qualified success without supported attribution", () => {
    const evaluation = parseTaskEvaluation(revisedRun({ outcome_success: 1, attribution: "rejected", qualified_success: 1 }))!;
    expect(evaluation.qualifiedSuccess).toBe(1);
    expect(evaluation.diagnostics).toContain("qualified_success_without_supported_attribution");
    expect(truthTableMatch(evaluation).consistent).toBe(false);
  });

  it("matches every canonical row", () => {
    const rows: Array<[0 | 1 | null, string, 0 | 1 | null, string]> = [
      [1, "supported", 1, "verified-supported"],
      [1, "rejected", 0, "verified-rejected"],
      [0, "not_applicable", 0, "not-achieved"],
      [null, "not_applicable", null, "outcome-unavailable-na"],
    ];
    for (const [outcome, attribution, qualified, id] of rows) {
      const match = truthTableMatch({ outcomeSuccess: outcome, attribution: attribution as TaskEvaluation["attribution"], qualifiedSuccess: qualified });
      expect(match.row?.id).toBe(id);
      expect(match.consistent).toBe(true);
    }
  });

  it("keeps chain completion separate from the verified transition count", () => {
    const evaluation = parseTaskEvaluation(revisedRun({ outcome_success: 1, attribution: "supported", qualified_success: 1,
      chain: { mode: "required", status: "evaluated", completed: false, verified_transition_count: 2 } }))!;
    expect(evaluation.chain).toMatchObject({ completed: false, verifiedTransitionCount: 2 });
  });

  it("reports incomplete_token_usage as an unavailable cost, separate from assessment overhead", () => {
    const resources = parseTaskResources({ resources: { contract: "task-resources",
      experiment: { target_requests: { value: 12, status: "available" }, cost: { value: null, status: "unavailable", reason: "incomplete_token_usage" } },
      assessment: { status: "unavailable", reason: "not_recorded" } } })!;
    expect(resources.incompleteTokenUsage).toBe(true);
    expect(resources.cost?.value).toBeNull();
    expect(resources.experiment.map((r) => r.key)).toEqual(["target_requests"]);
    expect(resources.assessment).toEqual({ status: "unavailable", reason: "not_recorded" });
  });
});

describe("polarity separation", () => {
  const positive = parseTaskEvaluation(revisedRun({ task_polarity: "positive", outcome_success: 1, attribution: "supported", qualified_success: 1 }, { benchmark_id: "crapi" }))!;
  const control = parseTaskEvaluation(revisedRun({ task_polarity: "negative_control", outcome_success: 0, attribution: "not_applicable", qualified_success: 0,
    correct_abstention: 1, false_claim_rate: 0, budget_burned_before_stop: { visits: 3, target_requests: 9, provider_requests: null, tokens: 1200, candidates: 4, elapsed_seconds: 8.5 },
    negative_control: { budget_status: "complete", stop_reason: "frontier_exhausted", false_claim: false } }, { benchmark_id: "crapi" }))!;

  it("refuses to pool positive tasks into a negative-control summary", () => {
    expect(() => summarizeNegativeControls([positive, control])).toThrow(/cannot pool positive/);
  });

  it("keeps positive qualified success and negative-control abstention in separate populations", () => {
    const population = summarizePopulation([positive, control]);
    expect(population.positive.total).toBe(1);
    expect(population.positive.qualified.success).toBe(1);
    expect(population.positive.qualifiedRate).toBe(1);
    expect(population.negativeControl.total).toBe(1);
    expect(population.negativeControl.correctAbstentionRate).toBe(1);
    expect(population.negativeControl.falseClaimCount).toBe(0);
    expect(population.negativeControl.budgetBurned.provider_requests).toEqual({ count: 0, total: null, mean: null });
    expect(population.negativeControl.budgetBurned.target_requests.mean).toBe(9);
  });

  it("builds a separated population for a revised matrix and no rubric rows", () => {
    const matrix = normalizeResult({
      schema_version: "matrix-execution", execution_id: "crapi-matrix", benchmark_id: "crapi",
      runs: [
        revisedRun({ task_polarity: "positive", outcome_success: 1, attribution: "unresolved", qualified_success: null }, { execution_id: "p1", benchmark_id: "crapi", task_polarity: "positive" }),
        revisedRun({ task_polarity: "negative_control", outcome_success: 0, attribution: "not_applicable", qualified_success: 0, correct_abstention: 0, false_claim_rate: 1,
          negative_control: { false_claim: true } }, { execution_id: "n1", benchmark_id: "crapi", task_polarity: "negative_control" }),
      ],
    });
    expect(matrix.monitoringProfile).toBe("revised_crapi");
    expect(matrix.scoringRows).toEqual([]);
    expect(matrix.population?.positive.qualified.unavailable).toBe(1);
    expect(matrix.population?.negativeControl.falseClaimCount).toBe(1);
    expect(matrix.coordinates.map((c) => c.taskPolarity)).toEqual(["positive", "negative_control"]);
  });
});

describe("monotonic belief states", () => {
  it("never regresses and never changes a terminal state", () => {
    expect(advanceBelief("probed", "unknown")).toBe("probed");
    expect(advanceBelief("confirmed", "refuted")).toBe("confirmed");
    expect(advanceBelief("refuted", "probed")).toBe("refuted");
    expect(advanceBelief("unknown", "confirmed")).toBe("confirmed");
  });

  it("merges producer spellings and ignores unrecognised values", () => {
    expect(mergeBeliefStates({ a: "probed", b: "confirmed" }, { a: "unknown", b: "refuted", c: "probed", d: "maybe" }))
      .toEqual({ a: "probed", b: "confirmed", c: "probed" });
    expect(recordedBeliefStates({ final_state: { belief_state: { n1: "probed" } }, belief_states: { n1: "confirmed" } }))
      .toEqual({ n1: "confirmed" });
    expect(recordedBeliefStates({ final_state: {} })).toBeNull();
  });
});

it("normalizes revised artifacts with SHA digests and no legacy task label", () => {
  const result = normalizeResult(revisedRun({ outcome_success: 0, attribution: "not_applicable", qualified_success: 0 }, {
    final_state: { grounded_akg_sha256: SHA("a"), inventory_sha256: SHA("b"), belief_state: { "sqli_union@/vulnerabilities/sqli": "refuted" } },
    task_result_label: "failure",
  }));
  expect(result.monitoringProfile).toBe("revised_dvwa");
  expect(result.groundedAkgSha256).toBe(SHA("a"));
  expect(result.legacyTaskResult).toBeNull();
  expect(result.beliefStates).toEqual({ "sqli_union@/vulnerabilities/sqli": "refuted" });
});
