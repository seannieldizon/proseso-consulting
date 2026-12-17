import type { SkippedRegistration } from "@/shared/results-schema";

const REASON_LABELS: Record<SkippedRegistration["reason"], string> = {
  before_cutoff: "Before cutoff",
  invalid_date: "Invalid date",
  existing_lead: "Already a lead",
  duplicate_registration: "Repeat registration",
};

export function SkippedRegistrations({ skipped }: { skipped: SkippedRegistration[] }) {
  if (skipped.length === 0) return null;

  return (
    <section aria-labelledby="skipped-heading">
      <h2 id="skipped-heading" className="mb-3 text-lg font-semibold">
        Registrations left out ({skipped.length})
      </h2>
      <ul className="divide-y divide-line rounded-md border border-line bg-white text-sm">
        {skipped.map((item, index) => (
          <li key={`${item.clientId}-${index}`} className="grid gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-3">
            <span>
              <span className="font-medium">{item.companyName}</span>
              <span className="block text-xs text-muted">
                {item.clientId}, {item.contactName}
              </span>
            </span>
            <span>{REASON_LABELS[item.reason]}</span>
            <span className="text-muted">{item.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
