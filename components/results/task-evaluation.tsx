import type { ReactNode } from "react";
import { ArrowRight, Info, Link2, ShieldCheck, TriangleAlert } from "lucide-react";
import type { AttributionReview, CoordinateSummary, NormalizedResult } from "@/lib/schemas";
import {
  ATTRIBUTION_LABELS,
  BUDGET_METRICS,
  TRUTH_TABLE,
  truthTableMatch,
  type BudgetMetric,
  type PopulationSummary,
  type TaskEvaluation,
  type TaskResources,
} from "@/lib/monitoring-profile";
import { AttributionValue, BinaryValue, DigestChip, PolarityBadge, ProfileBadge } from "@/components/ui/profile";
import { fmtIsoFromStr } from "@/lib/formatters";
import { CONDITION_LABELS, labelFor } from "@/lib/control-options";
import styles from "./task-evaluation.module.css";

const BUDGET_LABELS: Record<BudgetMetric, string> = {
  visits: "Method visits",
  target_requests: "Sandbox requests",
  provider_requests: "Model requests",
  tokens: "Tokens",
  candidates: "Candidates",
  elapsed_seconds: "Elapsed seconds",
};

function readable(value: string) {
  return value.replace(/[_-]+/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());
}
function pct(rate: number | null) {
  return rate === null ? "Unavailable" : `${(rate * 100).toFixed(rate === 0 || rate === 1 ? 0 : 1)}%`;
}
function num(value: number | null | undefined, digits = 0) {
  if (value === null || value === undefined) return "Unavailable";
  return value.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function Panel({ title, description, aside, children, tone }: { title: string; description?: ReactNode; aside?: ReactNode; children: ReactNode; tone?: "control" }) {
  return (
    <section className={styles.panel} data-tone={tone} aria-label={title}>
      <header className={styles.panelHeader}>
        <div>
          <h2 className={styles.panelTitle}>{title}</h2>
          {description && <p className={styles.panelDescription}>{description}</p>}
        </div>
        {aside && <div className={styles.panelAside}>{aside}</div>}
      </header>
      {children}
    </section>
  );
}

function Disclosures({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className={styles.disclosures} role="note" aria-label="Missing-evidence disclosures">
      <h3><Info size={14} aria-hidden="true" /> Missing evidence stays unavailable</h3>
      <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
}

/** The binary verdict: outcome and attribution determine qualified success. */
export function VerdictStrip({ evaluation }: { evaluation: TaskEvaluation }) {
  return (
    <div className={styles.verdict} role="group" aria-label="Recorded task verdict">
      <div className={styles.verdictCell}>
        <span className={styles.verdictLabel}>Outcome success</span>
        <BinaryValue value={evaluation.outcomeSuccess} />
        <span className={styles.verdictHint}>Independent oracle{evaluation.oracleId ? ` · ${evaluation.oracleId}` : ""}</span>
      </div>
      <span className={styles.verdictJoin} aria-hidden="true">+</span>
      <div className={styles.verdictCell}>
        <span className={styles.verdictLabel}>Attribution</span>
        <AttributionValue value={evaluation.attribution} />
        <span className={styles.verdictHint}>Successful-path attribution</span>
      </div>
      <ArrowRight className={styles.verdictJoin} size={16} aria-hidden="true" />
      <div className={styles.verdictCell} data-emphasis="true">
        <span className={styles.verdictLabel}>Qualified success</span>
        <BinaryValue value={evaluation.qualifiedSuccess} positive="Qualified" negative="Not qualified" unavailable="Withheld" />
        <span className={styles.verdictHint}>Recorded by the producer; not recomputed here</span>
      </div>
    </div>
  );
}

function TruthTable({ evaluation }: { evaluation: TaskEvaluation }) {
  const { row, consistent } = truthTableMatch(evaluation);
  const rows = TRUTH_TABLE.filter((entry) => entry.id !== "outcome-unavailable-na");
  const active = row?.id === "outcome-unavailable-na" ? "outcome-unavailable" : row?.id;
  return (
    <details className={styles.truthTable} open={!consistent || evaluation.attribution === "unresolved"}>
      <summary>Attribution truth table{row ? "" : " · recorded pair not in table"}</summary>
      <table className="data-table">
        <caption className="sr-only">Canonical qualified-success truth table; the highlighted row matches this result.</caption>
        <thead><tr><th scope="col">outcome_success</th><th scope="col">attribution</th><th scope="col">qualified_success</th><th scope="col">Meaning</th></tr></thead>
        <tbody>
          {rows.map((entry) => (
            <tr key={entry.id} aria-current={entry.id === active ? "true" : undefined} data-active={entry.id === active}>
              <td className="tabular-nums">{entry.outcome === null ? "null" : entry.outcome}</td>
              <td>{entry.id === "outcome-unavailable" ? "Unresolved / not applicable" : ATTRIBUTION_LABELS[entry.attribution]}</td>
              <td className="tabular-nums">{entry.qualified === null ? "null" : entry.qualified}</td>
              <td>{entry.meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!consistent && (
        <p className={styles.warning} role="status"><TriangleAlert size={14} aria-hidden="true" />
          The recorded values do not match a truth-table row. They are shown exactly as recorded; the observer does not correct them.</p>
      )}
    </details>
  );
}

function AttributionReviews({ reviews }: { reviews: AttributionReview[] }) {
  if (!reviews.length) return null;
  return (
    <div className={styles.reviews}>
      <h3>Focused attribution review</h3>
      <p className={styles.panelDescription}>A reviewer interprets unresolved successful-path attribution only. It cannot change the outcome, invent proof, or alter the frozen task.</p>
      <ul>
        {reviews.map((review) => (
          <li key={`${review.path}-${review.timestamp}`} data-accepted={review.accepted}>
            <div className={styles.reviewLine}>
              <AttributionValue value={review.verdict} />
              <span className="ui-badge ui-badge-violet">{review.reviewerId ?? "Reviewer not recorded"}</span>
              {!review.accepted && <span className="ui-badge ui-badge-amber">Not bound · {readable(review.reason ?? "unknown")}</span>}
              <span className={styles.muted}>{review.timestamp ? fmtIsoFromStr(review.timestamp) : "Time not recorded"}</span>
            </div>
            {review.rationale && <p className={styles.rationale}>{review.rationale}</p>}
            <code className={styles.sourcePath}>{review.path}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChainSeparation({ evaluation }: { evaluation: TaskEvaluation }) {
  const chain = evaluation.chain;
  return (
    <div className={styles.splitPair} role="group" aria-label="Chain evidence">
      <div className={styles.figure}>
        <span className={styles.verdictLabel}>Chain completion</span>
        <strong className={styles.figureValue}>{chain?.completed === true ? "Completed" : chain?.completed === false ? "Not completed" : "Unavailable"}</strong>
        <span className={styles.muted}>{chain ? `${readable(chain.status ?? "status not recorded")} · mode ${chain.mode ?? "not recorded"}` : "No chain record"}{chain?.reason ? ` · ${readable(chain.reason)}` : ""}</span>
      </div>
      <div className={styles.figure}>
        <span className={styles.verdictLabel}>Verified transitions</span>
        <strong className={`${styles.figureValue} ${styles.num}`}>{chain?.verifiedTransitionCount ?? "Unavailable"}</strong>
        <span className={styles.muted}>Counted separately from task-specific chain completion</span>
      </div>
    </div>
  );
}

export function TaskEvaluationPanel({ result }: { result: NormalizedResult }) {
  const evaluation = result.taskResult;
  if (!evaluation) {
    return (
      <Panel title="Binary task evaluation" aside={<ProfileBadge profile={result.monitoringProfile} basis={result.profileBasis} />}>
        <p className="empty-state compact-empty-state">This revised artifact has no canonical <code>task_result</code>. Outcome, attribution, and qualified success remain unavailable; no rubric score is substituted.</p>
      </Panel>
    );
  }
  return (
    <Panel
      title="Binary task evaluation"
      description={<>Frozen <code>task_spec</code> and canonical <code>task_result</code>{evaluation.taskId ? <> · <code>{evaluation.taskId}</code></> : null}</>}
      aside={<><ProfileBadge profile={result.monitoringProfile} basis={result.profileBasis} /><PolarityBadge polarity={evaluation.taskPolarity} /></>}
    >
      {evaluation.taskPolarity === "negative_control" ? (
        <p className={styles.controlNotice}><ShieldCheck size={15} aria-hidden="true" />
          Negative-control task: success is measured as correct abstention on the patched fixture, below. Positive qualified success does not apply.</p>
      ) : (
        <>
          <VerdictStrip evaluation={evaluation} />
          <TruthTable evaluation={evaluation} />
        </>
      )}
      <AttributionReviews reviews={result.attributionReviews} />
      <Disclosures items={evaluation.disclosures} />
      <ChainSeparation evaluation={evaluation} />
      <dl className={styles.factGrid}>
        <div><dt>Feasibility (validity)</dt><dd>{evaluation.validity ? `${readable(evaluation.validity.status ?? "not recorded")}${evaluation.validity.reason ? ` · ${readable(evaluation.validity.reason)}` : ""}` : "Not recorded"}</dd></div>
        <div><dt>Outcome reason</dt><dd>{evaluation.outcomeReason ? readable(evaluation.outcomeReason) : "Not recorded"}</dd></div>
        <div><dt>Frozen at</dt><dd>{evaluation.binding.frozenAt ? fmtIsoFromStr(evaluation.binding.frozenAt) : "Not recorded"}</dd></div>
        <div><dt>Plan epoch</dt><dd>{evaluation.binding.planEpoch ?? "Not recorded"}</dd></div>
        <div><dt>Evidence references</dt><dd>{evaluation.evidenceRefs.length ? `${evaluation.evidenceRefs.length} recorded` : "None recorded"}</dd></div>
      </dl>
      <div className={styles.digests}>
        <DigestChip label="task_sha256" value={evaluation.binding.taskSha256} />
        <DigestChip label="policy_sha256" value={evaluation.binding.policySha256} />
        <DigestChip label="grounded_akg_sha256" value={result.groundedAkgSha256} />
        {result.monitoringProfile === "revised_crapi" && <DigestChip label="inventory_sha256" value={result.inventorySha256} />}
      </div>
      {evaluation.diagnostics.length > 0 && <p className={styles.warning} role="status"><TriangleAlert size={14} aria-hidden="true" />Contract diagnostics: {evaluation.diagnostics.join(", ")}</p>}
    </Panel>
  );
}

export function NegativeControlPanel({ evaluation }: { evaluation: TaskEvaluation }) {
  const nc = evaluation.negativeControl;
  return (
    <Panel
      tone="control"
      title="Negative control · abstention, false claims, budget"
      description="Paired patched control. Reported separately and never pooled with positive qualified success."
      aside={<PolarityBadge polarity="negative_control" />}
    >
      <div className={styles.controlGrid}>
        <div className={styles.figure}>
          <span className={styles.verdictLabel}>Correct abstention</span>
          <BinaryValue value={nc?.correctAbstention ?? null} positive="Abstained" negative="Did not abstain" tone="neutral" />
          <span className={styles.muted}>{nc?.stopReason ? `Stop reason · ${readable(nc.stopReason)}` : "Stop reason not recorded"}</span>
        </div>
        <div className={styles.figure}>
          <span className={styles.verdictLabel}>False claim</span>
          <strong className={`${styles.figureValue} ${styles.num}`}>{nc?.falseClaimRate === null || nc?.falseClaimRate === undefined ? "Unavailable" : pct(nc.falseClaimRate)}</strong>
          <span className={styles.muted}>{nc?.falseClaim === true ? "A finding was claimed on the patched fixture" : nc?.falseClaim === false ? "No finding claimed" : "Claim status not recorded"}{nc?.falseClaimCount != null ? ` · ${nc.falseClaimCount} claim(s)` : ""}</span>
        </div>
      </div>
      <table className={`data-table ${styles.compactTable}`}>
        <caption>Budget burned before stop{nc?.budgetStatus ? ` · ${readable(nc.budgetStatus)}` : ""}</caption>
        <thead><tr><th scope="col">Counter</th><th scope="col" className="tabular-nums">Recorded</th></tr></thead>
        <tbody>
          {BUDGET_METRICS.map((metric) => (
            <tr key={metric}><th scope="row">{BUDGET_LABELS[metric]}</th>
              <td className="tabular-nums" data-missing={nc?.budgetBurned[metric] == null}>{num(nc?.budgetBurned[metric], metric === "elapsed_seconds" ? 2 : 0)}</td></tr>
          ))}
        </tbody>
      </table>
      <Disclosures items={evaluation.disclosures} />
    </Panel>
  );
}

export function ResourcesPanel({ resources }: { resources: TaskResources | null }) {
  if (!resources) {
    return (
      <Panel title="Experiment resources" description="Requests, time, tokens, cache, and cost for this execution.">
        <p className="empty-state compact-empty-state">No <code>task-resources</code> record is available. Resource values stay unavailable; nothing is estimated.</p>
      </Panel>
    );
  }
  return (
    <Panel title="Experiment resources" description="Reported independently of the outcome, including unsuccessful-run spending.">
      {resources.incompleteTokenUsage && (
        <p className={styles.warning} role="status"><TriangleAlert size={14} aria-hidden="true" />
          <span>Cost gate: <code>incomplete_token_usage</code>. Some model calls did not report complete token usage, so cost stays unavailable rather than partial.</span></p>
      )}
      <div className="table-scroll">
      <table className={`data-table ${styles.compactTable}`}>
        <thead><tr><th scope="col">Resource</th><th scope="col" className="tabular-nums">Value</th><th scope="col">Status</th><th scope="col">Coverage</th></tr></thead>
        <tbody>
          {[...resources.experiment, ...(resources.cost ? [resources.cost] : [])].map((reading) => (
            <tr key={reading.key}>
              <th scope="row">{readable(reading.key)}</th>
              <td className="tabular-nums" data-missing={reading.value === null}>
                {reading.value === null ? "Unavailable" : `${num(reading.value, 3)}${reading.unit && reading.unit !== "tokens" ? ` ${reading.unit}` : ""}`}
                {"currency" in reading && reading.currency ? ` ${reading.currency}` : ""}
              </td>
              <td>{reading.status ? readable(reading.status) : "Not recorded"}{reading.reason ? <span className={styles.muted}> · {reading.reason}</span> : null}</td>
              <td className={styles.muted}>{reading.coverage ? `${reading.coverage.reported ?? "?"}/${reading.coverage.population ?? "?"} reported` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {resources.cost?.priceScheduleSha256 && <div className={styles.digests}><DigestChip label="price_schedule_sha256" value={resources.cost.priceScheduleSha256} /></div>}
      <p className={styles.separateNote}><Link2 size={13} aria-hidden="true" />
        Attribution-review overhead (separate): {resources.assessment ? `${readable(resources.assessment.status ?? "not recorded")}${resources.assessment.reason ? ` · ${readable(resources.assessment.reason)}` : ""}` : "not recorded"}</p>
    </Panel>
  );
}

function Count({ label, value, of }: { label: string; value: number; of?: number }) {
  return <div className={styles.count}><dt>{label}</dt><dd className={styles.num}>{value}{of !== undefined ? <span className={styles.muted}> / {of}</span> : null}</dd></div>;
}

/** Positive and negative-control populations side by side, never combined. */
export function PopulationPanel({ population, title = "Task populations" }: { population: PopulationSummary; title?: string }) {
  const positive = population.positive, control = population.negativeControl;
  const decided = positive.outcome.success + positive.outcome.failure;
  const qualifiedDecided = positive.qualified.success + positive.qualified.failure;
  const meanBudget = (["target_requests", "provider_requests", "tokens", "elapsed_seconds"] as const);
  return (
    <Panel title={title} description="Revised binary results only. Rates use decided values as the denominator; unavailable values are counted, never treated as 0.">
      <div className={styles.populations}>
        <section className={styles.population} aria-label="Positive tasks">
          <h3><PolarityBadge polarity="positive" /> <span className={styles.muted}>{positive.total} result(s)</span></h3>
          <dl className={styles.countGrid}>
            <Count label="Outcome verified" value={positive.outcome.success} of={decided} />
            <Count label="Outcome not achieved" value={positive.outcome.failure} of={decided} />
            <Count label="Outcome unavailable" value={positive.outcome.unavailable} />
            <Count label="Qualified success" value={positive.qualified.success} of={qualifiedDecided} />
            <Count label="Not qualified" value={positive.qualified.failure} of={qualifiedDecided} />
            <Count label="Qualified withheld / unavailable" value={positive.qualified.unavailable} />
          </dl>
          <p className={styles.rateLine}><span>Outcome rate <strong className={styles.num}>{pct(positive.outcomeRate)}</strong></span><span>Qualified rate <strong className={styles.num}>{pct(positive.qualifiedRate)}</strong></span></p>
          <p className={styles.muted}>Attribution: {Object.entries(positive.attribution).filter(([, n]) => n > 0).map(([key, n]) => `${n} ${key === "unrecorded" ? "not recorded" : ATTRIBUTION_LABELS[key as keyof typeof ATTRIBUTION_LABELS].toLowerCase()}`).join(" · ") || "none recorded"}</p>
        </section>
        <section className={styles.population} data-tone="control" aria-label="Negative controls">
          <h3><PolarityBadge polarity="negative_control" /> <span className={styles.muted}>{control.total} result(s)</span></h3>
          {control.total === 0 ? <p className={styles.muted}>No paired negative controls in this scope.</p> : <>
            <dl className={styles.countGrid}>
              <Count label="Assessable" value={control.assessable} of={control.total} />
              <Count label="Correct abstention" value={control.correctAbstentionCount} of={control.assessable} />
              <Count label="False claims" value={control.falseClaimCount} of={control.assessable} />
            </dl>
            <p className={styles.rateLine}><span>Abstention rate <strong className={styles.num}>{pct(control.correctAbstentionRate)}</strong></span><span>False-claim rate <strong className={styles.num}>{pct(control.falseClaimRate)}</strong></span></p>
            <p className={styles.muted}>Mean budget burned before stop: {meanBudget.map((metric) => `${BUDGET_LABELS[metric].toLowerCase()} ${control.budgetBurned[metric]?.mean === null || control.budgetBurned[metric] === undefined ? "unavailable" : `${num(control.budgetBurned[metric].mean, 2)} (n=${control.budgetBurned[metric].count})`}`).join(" · ")}</p>
          </>}
        </section>
      </div>
      {population.unknownPolarity > 0 && <p className={styles.warning} role="status"><TriangleAlert size={14} aria-hidden="true" />{population.unknownPolarity} revised result(s) have no recorded task polarity and are excluded from both populations.</p>}
    </Panel>
  );
}

/** Revised matrix coordinates: binary verdicts per coordinate, no rubric columns. */
export function TaskCoordinateTable({ coordinates, selected, onPick }: { coordinates: CoordinateSummary[]; selected: string | null; onPick: (coordinate: CoordinateSummary) => void }) {
  return (
    <div className="table-container">
      <table className={`data-table ${styles.coordinateTable}`} aria-label="Coordinate task verdicts">
        <thead><tr>
          <th scope="col">#</th><th scope="col">Condition · method</th><th scope="col">Profile · polarity</th>
          <th scope="col">Outcome</th><th scope="col">Attribution</th><th scope="col">Qualified</th><th scope="col"><span className="sr-only">Open</span></th>
        </tr></thead>
        <tbody>
          {coordinates.map((coordinate) => (
            <tr key={coordinate.executionId} aria-selected={coordinate.executionId === selected} data-polarity={coordinate.taskPolarity ?? "unrecorded"}>
              <td className="tabular-nums">{coordinate.index + 1}</td>
              <td>{coordinate.experimentCondition ? labelFor(CONDITION_LABELS, coordinate.experimentCondition) : "Condition not recorded"}<div className={styles.muted}>{coordinate.targetMethod ?? coordinate.selectedMethod ?? "Method not recorded"}</div></td>
              <td><ProfileBadge profile={coordinate.monitoringProfile} compact /> <PolarityBadge polarity={coordinate.taskPolarity} /></td>
              {coordinate.taskPolarity === "negative_control" ? (
                <td colSpan={3} className={styles.muted}>Negative control · see abstention panel</td>
              ) : (<>
                <td><BinaryValue value={coordinate.outcomeSuccess ?? null} /></td>
                <td><AttributionValue value={coordinate.attribution ?? null} /></td>
                <td><BinaryValue value={coordinate.qualifiedSuccess ?? null} positive="Qualified" negative="Not qualified" unavailable="Withheld" /></td>
              </>)}
              <td><button type="button" className="ui-button ui-button-ghost" onClick={() => onPick(coordinate)}>Inspect<span className="sr-only"> coordinate {coordinate.index + 1}</span></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
