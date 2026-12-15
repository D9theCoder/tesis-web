import path from "node:path";
import { readSource, isSafeId, redact, rootCheckoutFamily } from "@/lib/server/fs-util";
import { AKG_SNAPSHOT } from "@/lib/akg-static";
import { resolveRun, RetrievalError } from "@/lib/server/resolve-run";
import { retrievalResponse } from "@/lib/server/api-response";
import { mergeArtifact, record } from "@/lib/artifact-contract";
import { classifyMonitoringProfile, isRevisedProfile, recordedBeliefStates, recordedBenchmarkId, recordedDigests } from "@/lib/monitoring-profile";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
/**
 * AKG snapshot for one execution.
 *
 * - A captured runtime snapshot file wins (legacy static or revised).
 * - Revised runs otherwise use the grounded snapshot frozen in the artifact
 *   (`final_state.grounded_akg_snapshot`), with its recorded digests.
 * - A revised run with no grounded snapshot is reported unavailable; it never
 *   falls back to the static DVWA graph. Legacy runs keep the static fallback.
 */
export async function GET(req: Request) {
  return retrievalResponse(async () => {
    const executionId = new URL(req.url).searchParams.get("executionId");
    if (executionId && !isSafeId(executionId)) throw new RetrievalError("Invalid execution ID", 400);
    const run = executionId ? await resolveRun(executionId) : null;
    if (executionId && !run) throw new RetrievalError("Run not found", 404);
    const merged = run ? { ...(run.descriptor ?? {}), ...run.metadata, ...mergeArtifact(run.raw ?? {}) } : {};
    const profile = run ? classifyMonitoringProfile(merged, rootCheckoutFamily(run.root)).profile : "unknown";
    const digests = recordedDigests(merged);
    const identity = { monitoringProfile: profile, benchmarkId: recordedBenchmarkId(merged),
      groundedAkgSha256: digests.groundedAkgSha256, inventorySha256: digests.inventorySha256, beliefStates: recordedBeliefStates(merged) };
    if (run?.snapshotPath) {
      const source = await readSource(run.snapshotPath), raw = record(source.raw);
      if (Array.isArray(raw.nodes) && Array.isArray(raw.edges)) return redact({ ...raw, source: "captured", executionId,
        ownerExecutionId: run.snapshotOwnerExecutionId ?? run.executionId, sha256: source.sha256,
        sourcePath: `${source.root.id}/${path.relative(source.root.path, source.path)}`, ...identity,
        // Digests recorded in the snapshot itself win over artifact-level copies.
        groundedAkgSha256: raw.grounded_akg_sha256 ?? identity.groundedAkgSha256, inventorySha256: raw.inventory_sha256 ?? identity.inventorySha256 });
    }
    const state = record(run?.raw?.final_state ?? run?.raw?.state);
    const grounded = record(state.grounded_akg_snapshot ?? run?.raw?.grounded_akg_snapshot);
    if (run && Array.isArray(grounded.nodes) && Array.isArray(grounded.edges)) {
      return redact({ ...grounded, ...identity, model: "grounded", source: "grounded", executionId, ownerExecutionId: run.executionId,
        sha256: run.sha256, sourcePath: run.primaryPath ? `${run.root.id}/${path.relative(run.root.path, run.primaryPath)}#/final_state/grounded_akg_snapshot` : undefined,
        groundedAkgSha256: grounded.grounded_akg_sha256 ?? identity.groundedAkgSha256, inventorySha256: grounded.inventory_sha256 ?? identity.inventorySha256 });
    }
    if (isRevisedProfile(profile)) {
      return { schema_version: "grounded-akg", nodes: [], edges: [], model: "grounded", source: "unavailable", executionId,
        ownerExecutionId: null, ...identity, diagnostics: ["grounded_snapshot_unavailable; the static DVWA graph is not substituted for a revised run"] };
    }
    return { ...AKG_SNAPSHOT, model: "static", source: "static", executionId, ownerExecutionId: null, monitoringProfile: profile, diagnostics: ["captured_snapshot_unavailable; static fallback"] };
  });
}
