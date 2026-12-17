import { formatDate, formatPesos } from "@/lib/format";
import type { Lead } from "@/shared/results-schema";
import { Badge } from "./badge";
import { EmailStatusBadge } from "./email-preview";

interface LeadsTableProps {
  leads: Lead[];
  onPreview: (leadId: string) => void;
}

export function LeadsTable({ leads, onPreview }: LeadsTableProps) {
  if (leads.length === 0) {
    return (
      <p className="rounded-md border border-line bg-white px-6 py-10 text-center text-sm text-muted">
        No leads match this filter.
      </p>
    );
  }

  return (
    // Narrow screens scroll sideways inside this box; the company column stays in view.
    <div
      className="overflow-x-auto rounded-md border border-line bg-white"
      tabIndex={0}
      role="region"
      aria-label="New leads table"
    >
      <table className="w-full min-w-[68rem] border-separate border-spacing-0 text-left text-sm">
        <thead className="text-xs text-muted">
          <tr className="*:px-4 *:py-3 *:font-medium">
            <th scope="col" className="sticky left-0 bg-white">Company</th>
            <th scope="col">Founder</th>
            <th scope="col">Email</th>
            <th scope="col">Registered</th>
            <th scope="col" className="text-right">Paid-up %</th>
            <th scope="col">Capital check</th>
            <th scope="col">Email draft</th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => (
            <tr key={lead.leadId} className="*:border-t *:border-line *:px-4 *:py-3 *:align-top">
              <th scope="row" className="sticky left-0 w-40 bg-white font-medium sm:w-60">
                {lead.companyName || "No company name"}
                <span className="block text-xs font-normal text-muted">{lead.leadId}</span>
                {lead.reviewNotes.map((note) => (
                  <span key={note} className="mt-1 block text-xs font-normal text-warn">
                    {note}
                  </span>
                ))}
              </th>
              <td>{lead.contactName || "—"}</td>
              <td>{lead.email || <span className="text-muted">None supplied</span>}</td>
              <td className="whitespace-nowrap">{formatDate(lead.createdOn)}</td>
              <td className="text-right tabular-nums">{lead.capital.paidUpPct ?? "—"}</td>
              <td>
                <CapitalCheck capital={lead.capital} />
              </td>
              <td>
                <button
                  type="button"
                  onClick={() => onPreview(lead.leadId)}
                  aria-label={`Show email draft for ${lead.companyName}`}
                  className="cursor-pointer whitespace-nowrap rounded text-left hover:opacity-75"
                >
                  <EmailStatusBadge status={lead.emailDraft.status} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CapitalCheck({ capital }: { capital: Lead["capital"] }) {
  if (capital.isValid) return <Badge tone="ok">OK</Badge>;

  const amounts = [
    { label: "Authorized", amount: capital.authorized },
    { label: "Subscribed", amount: capital.subscribed },
    { label: "Paid-up", amount: capital.paidUp },
  ];
  return (
    <div className="space-y-1.5">
      {capital.issues.map((issue) => (
        <div key={issue}>
          <Badge tone="bad">{issue}</Badge>
        </div>
      ))}
      <dl className="grid w-fit grid-cols-[auto_auto] gap-x-3 text-xs text-muted">
        {amounts.map(({ label, amount }) => (
          <div key={label} className="contents">
            <dt>{label}</dt>
            <dd className="text-right tabular-nums">
              {amount.pesos === null ? amount.raw.trim() || "blank" : formatPesos(amount.pesos)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
