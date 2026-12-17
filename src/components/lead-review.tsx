"use client";

import { useRef, useState } from "react";
import type { Lead } from "@/shared/results-schema";
import { EmailPreview } from "./email-preview";
import { LeadsTable } from "./leads-table";

const FILTERS = [
  { id: "all", label: "All leads", matches: () => true },
  { id: "capital", label: "Capital issues", matches: (lead: Lead) => !lead.capital.isValid },
  { id: "notes", label: "Other checks", matches: (lead: Lead) => lead.reviewNotes.length > 0 },
] as const;

/** Holds the state shared by the table and the email preview: the filter and the selected lead. */
export function LeadReview({ leads }: { leads: Lead[] }) {
  const [filterId, setFilterId] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [selectedId, setSelectedId] = useState(leads[0]?.leadId);
  const previewRef = useRef<HTMLElement>(null);

  const activeFilter = FILTERS.find((filter) => filter.id === filterId)!;
  const visibleLeads = leads.filter(activeFilter.matches);

  function openPreview(leadId: string) {
    setSelectedId(leadId);
    previewRef.current?.scrollIntoView();
    previewRef.current?.focus({ preventScroll: true });
  }

  if (leads.length === 0) {
    return (
      <section className="rounded-md border border-line bg-white px-6 py-12 text-center">
        <h2 className="text-lg font-semibold">No new leads in this run</h2>
        <p className="mt-2 text-sm text-muted">
          Every registration was before the cutoff date, already a lead, or could not be used.
        </p>
      </section>
    );
  }

  return (
    <>
      <section aria-labelledby="leads-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="leads-heading" className="text-lg font-semibold">
            New leads
          </h2>
          <div role="group" aria-label="Filter leads" className="flex flex-wrap gap-2">
            {FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                aria-pressed={filter.id === filterId}
                onClick={() => setFilterId(filter.id)}
                className="cursor-pointer rounded border border-line bg-white px-3 py-1.5 text-sm hover:border-brand aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-white"
              >
                {filter.label} ({leads.filter(filter.matches).length})
              </button>
            ))}
          </div>
        </div>
        <LeadsTable leads={visibleLeads} onPreview={openPreview} />
      </section>

      <EmailPreview ref={previewRef} leads={leads} selectedId={selectedId} onSelect={setSelectedId} />
    </>
  );
}
