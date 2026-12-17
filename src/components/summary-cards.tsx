import { formatPesos } from "@/lib/format";
import type { Results } from "@/shared/results-schema";

export function SummaryCards({ summary }: { summary: Results["summary"] }) {
  const { excludedByReason: excluded } = summary;
  const excludedByDate = excluded.beforeCutoff + excluded.invalidDate;

  const cards = [
    {
      label: "Total registrations",
      value: summary.registrationsExamined,
      note: `${excludedByDate} excluded by date`,
      span: "col-span-2 md:col-span-1",
    },
    { label: "New leads", value: summary.newLeads, note: "Partner referral" },
    {
      label: "Duplicates skipped",
      value: summary.duplicatesSkipped,
      note: `${excluded.existingLead} existing, ${excluded.duplicateRegistration} repeated`,
    },
    {
      label: "Email drafts",
      value: summary.emailDrafts,
      note: `${summary.emailsWithheld} withheld, none sent`,
    },
    {
      label: "Capital issues",
      value: summary.capitalIssues,
      note: summary.capitalIssues > 0 ? "Need checking" : "All consistent",
      needsAttention: summary.capitalIssues > 0,
    },
    {
      label: "Total paid-up capital",
      value: formatPesos(summary.totalPaidUpCapital),
      note: `${summary.unparseablePaidUp} without a usable amount`,
      span: "col-span-2 md:col-span-3 xl:col-span-2",
    },
  ];

  return (
    <section aria-label="Summary">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line md:grid-cols-4 xl:grid-cols-7">
        {cards.map((card) => (
          <div
            key={card.label}
            className={`bg-white px-4 py-4 ${card.span ?? ""}`}
          >
            <dt className="text-sm text-muted">{card.label}</dt>
            <dd className={`mt-1 text-2xl font-semibold ${card.needsAttention ? "text-bad" : ""}`}>{card.value}</dd>
            <dd className="mt-1 text-xs text-muted">{card.note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
