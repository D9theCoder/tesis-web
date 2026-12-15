import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialState, reduceEvents } from "@/lib/event-reducer";
import { normalizeAkgSnapshot } from "@/lib/akg-snapshot";
import { redact } from "@/lib/server/fs-util";
import { reviewReceiptSchema, workflowProgressSchema } from "@/lib/schemas";
import { AkgGraph } from "@/components/runtime/akg-graph";
import { NegativeControlPanel, PopulationPanel, ResourcesPanel, TaskEvaluationPanel } from "@/components/results/task-evaluation";
import { normalizeResult } from "@/lib/result-normalizer";
import { parseTaskEvaluation, parseTaskResources, summarizePopulation } from "@/lib/monitoring-profile";

vi.mock("@xyflow/react", () => ({
  ReactFlowProvider: ({ children }: { children: React.ReactNode }) => children,
  ReactFlow: () => <div data-testid="flow" />,
  useReactFlow: () => ({ fitView: vi.fn(), setCenter: vi.fn(), getZoom: () => 1, zoomIn: vi.fn(), zoomOut: vi.fn(), getViewport: () => ({ x: 0, y: 0, zoom: 1 }), setViewport: vi.fn() }),
  useNodesInitialized: () => true,
  BaseEdge: () => null,
  Handle: () => null,
  Position: { Right: "right", Left: "left" },
  MarkerType: { ArrowClosed: "arrowclosed" },
}));

const SHA = (c: string) => c.repeat(64);
const groundedRaw = {
  abstract_akg_sha256: SHA("1"),
  benchmark_id: "crapi",
  grounded_akg_sha256: SHA("2"),
  inventory_sha256: SHA("3"),
  grounding_mode: "dataflow_openapi",
  nodes: [
    { node_id: "cap:authenticated_session", kind: "capability", abstract_node: "authenticated_session" },
    { node_id: "ac_idor@GET /identity/api/v2/vehicle/{id}/location", kind: "method_target", abstract_node: "ac_idor",
      endpoint: "/identity/api/v2/vehicle/{id}/location", http_method: "GET", method_class: "ac_idor", principal_scope: "foreign" },
    { node_id: "outcome:foreign_resource_read", kind: "outcome", abstract_node: "foreign_resource_read" },
  ],
  edges: [
    { edge_id: "e1", source: "cap:authenticated_session", target: "ac_idor@GET /identity/api/v2/vehicle/{id}/location",
      requires_nodes: ["cap:authenticated_session"], method_class: "ac_idor", rule_id: "openapi.path_param_id", confidence_tier: "high" },
  ],
};

describe("2-layer grounded AKG snapshot", () => {
  it("preserves grounded topology, layer metadata, and digests", () => {
    const snapshot = normalizeAkgSnapshot(groundedRaw);
    expect(snapshot.model).toBe("grounded");
    expect(snapshot.groundedAkgSha256).toBe(SHA("2"));
    expect(snapshot.inventorySha256).toBe(SHA("3"));
    expect(snapshot.nodes.map((n) => [n.id, n.kind])).toEqual([
      ["cap:authenticated_session", "capability"],
      ["ac_idor@GET /identity/api/v2/vehicle/{id}/location", "method"],
      ["outcome:foreign_resource_read", "outcome"],
    ]);
    const target = snapshot.nodes[1];
    expect(target).toMatchObject({ layer: "grounded", abstractNode: "ac_idor", httpMethod: "GET", principalScope: "foreign", surface: "access_control" });
    expect(snapshot.edges[0]).toMatchObject({ id: "e1", preconditions: ["cap:authenticated_session"], targetAgent: "ac_idor", ruleId: "openapi.path_param_id", confidenceTier: "high" });
  });

  it("states that a missing grounded snapshot is unavailable instead of drawing the static DVWA graph", () => {
    render(<AkgGraph snapshot={{ schema_version: "grounded", nodes: [], edges: [], model: "grounded", source: "unavailable", diagnostics: ["grounded snapshot not recorded; static AKG not substituted"] }}
      currentNode={null} selectedMethod={null} akgPath={[]} confirmedVulns={[]} achievedOutcomes={[]} viableMethods={[]} />);
    expect(screen.getByRole("heading", { name: "Grounded snapshot unavailable" })).toBeVisible();
    expect(screen.queryByTestId("flow")).toBeNull();
  });
});

describe("live reducer identity and belief states", () => {
  it("records profile identity once and only advances belief states", () => {
    const state = reduceEvents(initialState("exec-1"), [
      { event_type: "run.started", execution_id: "exec-1", data: { monitoring_profile: "revised_crapi", benchmark_id: "crapi", task_polarity: "negative_control",
        grounded_akg_sha256: SHA("a"), belief_states: { n1: "probed", n2: "unknown" } } },
      { event_type: "node.entered", execution_id: "exec-1", data: { monitoring_profile: "legacy_rubric", task_polarity: "positive", belief_state: { n1: "confirmed", n2: "probed" } } },
      { event_type: "node.entered", execution_id: "exec-1", data: { belief_states: { n1: "refuted", n2: "unknown" } } },
    ]);
    expect(state.monitoringProfile).toBe("revised_crapi");
    expect(state.taskPolarity).toBe("negative_control");
    expect(state.benchmarkId).toBe("crapi");
    expect(state.groundedAkgSha256).toBe(SHA("a"));
    expect(state.beliefStates).toEqual({ n1: "confirmed", n2: "probed" });
  });
});

describe("crAPI secret redaction", () => {
  it("redacts bare JWTs and JWT-bearing keys from observer payloads", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzZWxmQGV4YW1wbGUudGVzdCJ9.c2lnbmF0dXJlLXZhbHVl";
    const out = redact({ note: `principal self token ${jwt} used`, principals: { self: { jwt, email: "self@example.test" } }, header: `Authorization: Bearer ${jwt}` }) as { note: string; principals: { self: { jwt: string } } };
    const text = JSON.stringify(out);
    expect(text).not.toContain(jwt);
    expect(out.principals.self.jwt).toBe("[REDACTED]");
    expect(out.note).toBe("principal self token [REDACTED] used");
  });
});

describe("unversioned revised contract labels", () => {
  it("accepts method-workflow progress and thesis-scoring receipts alongside historical labels", () => {
    const progress = { iteration_unit: "method_visit", iteration_count: 1, max_iterations: 4, stop_policy: "coverage", coverage_target: 1,
      method_coverage: { attempted: 1, total: 2, ratio: 0.5, methods: ["ac_idor"] }, stop_reason: null };
    expect(workflowProgressSchema.safeParse({ ...progress, protocol_version: "method-workflow" }).success).toBe(true);
    expect(workflowProgressSchema.safeParse({ ...progress, protocol_version: "workflow.v2" }).success).toBe(true);
    const shape = reviewReceiptSchema.shape.rubric_version;
    expect(shape.safeParse("thesis-scoring").success).toBe(true);
    expect(shape.safeParse("scoring.v4").success).toBe(true);
  });
});

describe("revised result panels", () => {
  const crapiRun = (taskResult: Record<string, unknown>, id: string) => normalizeResult({
    schema_version: "execution", execution_id: id, benchmark_id: "crapi",
    task_result: { contract: "task-evaluation", oracle_id: "crapi_state_oracle", ...taskResult },
    resources: { contract: "task-resources", experiment: { cost: { value: null, status: "unavailable", reason: "incomplete_token_usage" }, target_requests: { value: 7, status: "available" } } },
  });

  it("renders the verdict, highlights the matching truth-table row, and discloses withheld qualified success", () => {
    const result = crapiRun({ task_polarity: "positive", outcome_success: 1, attribution: "unresolved", qualified_success: null,
      chain: { completed: true, verified_transition_count: 3, status: "evaluated" } }, "pos-1");
    render(<TaskEvaluationPanel result={result} />);
    const verdict = screen.getByRole("group", { name: "Recorded task verdict" });
    expect(within(verdict).getByText("Verified")).toBeVisible();
    expect(within(verdict).getByText("Withheld")).toBeVisible();
    expect(within(verdict).getByText(/null; not counted as 0/)).toBeInTheDocument();
    const active = screen.getByRole("table").querySelector('tr[aria-current="true"]');
    expect(active).toHaveTextContent("Verified outcome stays 1");
    expect(screen.getByRole("note", { name: "Missing-evidence disclosures" })).toHaveTextContent(/qualified success is withheld/);
    expect(screen.getByText("Completed")).toBeVisible();
    expect(screen.getByText("3")).toBeVisible();
  });

  it("renders a negative control without positive verdict fields and keeps cost unavailable", () => {
    const result = crapiRun({ task_polarity: "negative_control", outcome_success: 0, attribution: "not_applicable", qualified_success: 0, correct_abstention: 1, false_claim_rate: 0,
      budget_burned_before_stop: { visits: 2, target_requests: 5, provider_requests: null, tokens: 640, candidates: 3, elapsed_seconds: 4.25 },
      negative_control: { budget_status: "partial", stop_reason: "frontier_exhausted", false_claim: false } }, "nc-1");
    const { container } = render(<><TaskEvaluationPanel result={result} /><NegativeControlPanel evaluation={result.taskResult!} /><ResourcesPanel resources={result.resources} /></>);
    expect(screen.queryByRole("group", { name: "Recorded task verdict" })).toBeNull();
    expect(screen.getByText("Abstained")).toBeVisible();
    const budget = screen.getByRole("table", { name: /Budget burned before stop/ });
    expect(within(budget).getByRole("row", { name: /Model requests/ })).toHaveTextContent("Unavailable");
    expect(within(budget).getByRole("row", { name: /Sandbox requests/ })).toHaveTextContent("5");
    expect(container).toHaveTextContent(/Cost gate: incomplete_token_usage/);
  });

  it("shows positive and negative-control populations side by side, never combined", () => {
    const evaluations = [
      parseTaskEvaluation({ task_result: { contract: "task-evaluation", task_polarity: "positive", outcome_success: 1, attribution: "supported", qualified_success: 1 } })!,
      parseTaskEvaluation({ task_result: { contract: "task-evaluation", task_polarity: "negative_control", outcome_success: 0, attribution: "not_applicable", qualified_success: 0, correct_abstention: 0, negative_control: { false_claim: true } } })!,
    ];
    render(<PopulationPanel population={summarizePopulation(evaluations)} />);
    expect(screen.getByRole("region", { name: "Positive tasks" })).toHaveTextContent(/Qualified rate\s*100%/);
    const control = screen.getByRole("region", { name: "Negative controls" });
    expect(control).toHaveTextContent(/False-claim rate\s*100%/);
    expect(control).not.toHaveTextContent(/Qualified/);
    expect(parseTaskResources({})).toBeNull();
  });
});
