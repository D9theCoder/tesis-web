import type { AkgNode, AkgSnapshot } from "@/lib/schemas";
import { AKG_SNAPSHOT } from "@/lib/akg-static";
import { isMonitoringProfile, mergeBeliefStates, type BeliefState } from "@/lib/monitoring-profile";

const SHA256 = /^[a-f0-9]{64}$/;
const digest = (value: unknown) => (typeof value === "string" && SHA256.test(value) ? value : null);
const optionalText = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);

/** Static method-class prefixes map grounded targets onto the three thesis surfaces. */
function surfaceForMethod(method: string | undefined): string | undefined {
  if (!method) return undefined;
  if (method.startsWith("sqli_")) return "sqli";
  if (method.startsWith("ac_")) return "access_control";
  if (method.startsWith("bf_")) return "brute_force";
  return undefined;
}

/** Grounded (Layer 2) node kinds, mapped onto the presentation kinds the layout understands. */
function groundedKind(kind: string): AkgNode["kind"] {
  if (kind === "method_target") return "method";
  if (kind === "outcome") return "outcome";
  if (kind === "capability") return "capability";
  if (kind === "entry") return "entry";
  return "capability";
}

function groundedLabel(n: Record<string, unknown>, id: string): string {
  const method = optionalText(n.method_class);
  const endpoint = optionalText(n.endpoint);
  const verb = optionalText(n.http_method);
  if (method && endpoint) return `${method.replace(/_/g, " ")} · ${verb ? `${verb} ` : ""}${endpoint}`;
  return optionalText(n.label) ?? id.replace(/^cap:/, "").replace(/[_:]/g, " ");
}

/**
 * A recorded 2-layer grounded snapshot (`grounded_akg_snapshot`): nodes carry
 * `node_id`/`kind`, edges carry `edge_id`. Topology is preserved exactly; only
 * presentation metadata is derived.
 */
export function isGroundedSnapshot(raw: Record<string, unknown>): boolean {
  return Array.isArray(raw.nodes) && (typeof raw.grounding_mode === "string" || !!digest(raw.grounded_akg_sha256)
    || raw.nodes.some((node) => node && typeof node === "object" && "node_id" in node));
}

export function normalizeAkgSnapshot(
  raw: Record<string, unknown>,
): AkgSnapshot {
  const grounded = isGroundedSnapshot(raw);
  const nodes = Array.isArray(raw.nodes)
    ? raw.nodes.map((node): AkgNode => {
        const n = node as Record<string, unknown>;
        const id = String(n.id ?? n.node_id ?? "");
        if (grounded) {
          const method = optionalText(n.method_class) ?? optionalText(n.method);
          return {
            id,
            kind: groundedKind(String(n.kind ?? n.type ?? "")),
            type: String(n.kind ?? n.type ?? "node"),
            layer: "grounded",
            abstractNode: optionalText(n.abstract_node),
            method,
            surface: optionalText(n.surface) ?? surfaceForMethod(method),
            endpoint: optionalText(n.endpoint),
            httpMethod: optionalText(n.http_method),
            principalScope: optionalText(n.principal_scope),
            label: groundedLabel(n, id),
          };
        }
        const type = typeof n.type === "string" ? n.type : "node";
        // Python snapshots may use generic "node" for known structural nodes.
        // Enrich presentation metadata by exact ID without adding topology.
        const known = AKG_SNAPSHOT.nodes.find((entry) => entry.id === n.id);
        return {
          id,
          kind: (typeof n.kind === "string"
            ? n.kind
            : type === "node"
              ? (known?.kind ?? "node")
              : type) as AkgSnapshot["nodes"][number]["kind"],
          type,
          surface: typeof n.surface === "string" ? n.surface : undefined,
          method: typeof n.method === "string" ? n.method : undefined,
          label: String(n.label ?? id.replace(/_/g, " ")),
          payloadProfile: (n.payloadProfile ??
            n.payload_profile) as AkgSnapshot["nodes"][number]["payloadProfile"],
        };
      })
    : [];
  const edges = Array.isArray(raw.edges)
    ? raw.edges.map((edge, index) => {
        const e = edge as Record<string, unknown>;
        const requires = Array.isArray(e.requires_nodes) ? e.requires_nodes.map(String) : [];
        return {
          id: String(e.id ?? e.edge_id ?? `akg-e-${index}`),
          source: String(e.source ?? ""),
          target: String(e.target ?? ""),
          isChain: Boolean(e.isChain ?? e.is_chain),
          preconditions: Array.isArray(e.preconditions)
            ? e.preconditions.map(String)
            : requires,
          targetAgent:
            typeof (e.targetAgent ?? e.target_agent ?? e.method_class) === "string"
              ? String(e.targetAgent ?? e.target_agent ?? e.method_class)
              : undefined,
          priority: typeof e.priority === "number" ? e.priority : 100,
          ruleId: optionalText(e.rule_id),
          confidenceTier: optionalText(e.confidence_tier),
        };
      })
    : [];
  if (Array.isArray(raw.nodes) && Array.isArray(raw.edges)) {
    const beliefs = raw.beliefStates ?? raw.belief_states ?? raw.belief_state;
    return {
      schema_version: String(raw.schema_version ?? (grounded ? "grounded-akg" : "akg.v1")),
      nodes,
      edges,
      source: typeof raw.source === "string" ? raw.source : undefined,
      executionId: typeof raw.executionId === "string" ? raw.executionId : undefined,
      ownerExecutionId: typeof raw.ownerExecutionId === "string" ? raw.ownerExecutionId : undefined,
      sha256: typeof raw.sha256 === "string" ? raw.sha256 : undefined,
      sourcePath: typeof raw.sourcePath === "string" ? raw.sourcePath : undefined,
      model: raw.model === "grounded" || raw.model === "static" ? raw.model : grounded ? "grounded" : "static",
      monitoringProfile: isMonitoringProfile(raw.monitoringProfile) ? raw.monitoringProfile : undefined,
      benchmarkId: raw.benchmarkId === "dvwa" || raw.benchmarkId === "crapi" ? raw.benchmarkId
        : raw.benchmark_id === "dvwa" || raw.benchmark_id === "crapi" ? raw.benchmark_id : null,
      groundedAkgSha256: digest(raw.groundedAkgSha256 ?? raw.grounded_akg_sha256),
      inventorySha256: digest(raw.inventorySha256 ?? raw.inventory_sha256),
      abstractAkgSha256: digest(raw.abstractAkgSha256 ?? raw.abstract_akg_sha256),
      groundingMode: optionalText(raw.groundingMode ?? raw.grounding_mode) ?? null,
      beliefStates: beliefs && typeof beliefs === "object" && !Array.isArray(beliefs)
        ? mergeBeliefStates({}, beliefs as Record<string, unknown>) as Record<string, BeliefState>
        : null,
      diagnostics: Array.isArray(raw.diagnostics) ? raw.diagnostics.filter((d): d is string => typeof d === "string") : undefined,
    };
  }
  return AKG_SNAPSHOT;
}
