import { Info } from "lucide-react";
import { LeadReview } from "@/components/lead-review";
import { LoadProblem } from "@/components/load-problem";
import { SkippedRegistrations } from "@/components/skipped-registrations";
import { SummaryCards } from "@/components/summary-cards";
import { formatDate, formatTimestamp } from "@/lib/format";
import { loadResults } from "@/lib/load-results";

// Read results.json on every request, so a refresh always shows the latest run.
export const dynamic = "force-dynamic";

export default async function LeadReviewPage() {
  const loaded = await loadResults();
  const results = loaded.ok ? loaded.results : null;

  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-x-8 gap-y-4 px-4 py-6 sm:px-6">
          <div>
            <p className="text-sm font-semibold text-brand">Proseso Consulting</p>
            <h1 className="mt-1 text-2xl font-semibold">Lead Review</h1>
            <p className="mt-1 text-sm text-muted">Partner referral processing</p>
          </div>
          {results && (
            <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div>
                <dt className="text-muted">Registered on or after</dt>
                <dd className="font-medium">{formatDate(results.cutoffDate)}</dd>
              </div>
              <div>
                <dt className="text-muted">Last processed</dt>
                <dd className="font-medium">{formatTimestamp(results.processedAt)}</dd>
              </div>
            </dl>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        {loaded.ok ? (
          <>
            <p className="flex gap-2 rounded-md bg-brand-soft px-4 py-3 text-sm">
              <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
              <span>
                <strong className="font-semibold">For review only. No email has been sent.</strong> These records and
                drafts were generated for a colleague to check before anyone acts on them.
              </span>
            </p>
            <SummaryCards summary={loaded.results.summary} />
            <LeadReview leads={loaded.results.leads} />
            <SkippedRegistrations skipped={loaded.results.skipped} />
          </>
        ) : (
          <LoadProblem problem={loaded.problem} />
        )}
      </main>
    </>
  );
}
