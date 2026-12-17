import { useEffect, useRef, type Ref } from "react";
import type { Lead } from "@/shared/results-schema";
import { Badge } from "./badge";

type DraftStatus = Lead["emailDraft"]["status"];

const STATUS: Record<DraftStatus, { tone: "ok" | "warn"; label: string }> = {
  drafted: { tone: "ok", label: "Draft ready" },
  needs_address: { tone: "warn", label: "Needs address" },
  withheld: { tone: "warn", label: "Withheld" },
};

export function EmailStatusBadge({ status }: { status: DraftStatus }) {
  return <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>;
}

interface EmailPreviewProps {
  leads: Lead[];
  selectedId: string | undefined;
  onSelect: (leadId: string) => void;
  ref: Ref<HTMLElement>;
}

export function EmailPreview({ leads, selectedId, onSelect, ref }: EmailPreviewProps) {
  // After a refresh the selected lead may be gone, so fall back to the first one.
  const selected = leads.find((lead) => lead.leadId === selectedId) ?? leads[0];
  const listRef = useRef<HTMLUListElement>(null);

  // A lead picked from the table may be far down this list: bring it into view.
  // Only the list moves, so this does not fight with the page's own scrolling.
  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>("[aria-current=true]")?.parentElement;
    if (!list || !item) return;
    const isAbove = item.offsetTop < list.scrollTop;
    const isBelow = item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight;
    if (isAbove || isBelow) list.scrollTop = item.offsetTop;
  }, [selected?.leadId]);

  if (!selected) return null;

  return (
    <section ref={ref} tabIndex={-1} aria-labelledby="emails-heading" className="scroll-mt-6 outline-none">
      <h2 id="emails-heading" className="mb-3 text-lg font-semibold">
        Welcome email drafts
      </h2>
      <div className="grid overflow-hidden rounded-md border border-line bg-white md:grid-cols-[20rem_1fr]">
        <ul
          ref={listRef}
          className="relative max-h-56 divide-y divide-line overflow-y-auto border-b border-line md:max-h-[30rem] md:border-r md:border-b-0"
        >
          {leads.map((lead) => (
            <li key={lead.leadId}>
              <button
                type="button"
                aria-current={lead.leadId === selected.leadId}
                onClick={() => onSelect(lead.leadId)}
                className="w-full cursor-pointer px-4 py-2.5 text-left text-sm -outline-offset-2 hover:bg-canvas aria-[current=true]:bg-brand-soft"
              >
                <span className="block font-medium">{lead.companyName || "No company name"}</span>
                <span className="block text-xs text-muted">
                  {lead.contactName}
                  {lead.emailDraft.status !== "drafted" && (
                    <span className="text-warn"> · {STATUS[lead.emailDraft.status].label}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <DraftPanel lead={selected} />
      </div>
    </section>
  );
}

function DraftPanel({ lead }: { lead: Lead }) {
  const { status, content, file } = lead.emailDraft;

  if (content === null) {
    return (
      <div className="px-6 py-6 text-sm" aria-live="polite">
        <h3 className="font-semibold">No draft for {lead.contactName || lead.companyName}</h3>
        <p className="mt-2 max-w-prose text-muted">
          This founder opted out of email, or gave no clear permission. The lead is kept so that a colleague can decide
          whether to contact them another way.
        </p>
      </div>
    );
  }

  return (
    <div className="px-6 py-6" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4 text-sm">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted">To</dt>
          <dd>
            {lead.email || "No address supplied"}
            {status === "needs_address" && <span className="text-warn"> (find a working address before sending)</span>}
          </dd>
          <dt className="text-muted">File</dt>
          <dd className="break-all">{file}</dd>
        </dl>
        <p className="rounded border border-warn px-2 py-1 text-xs font-semibold text-warn">Draft only — Not sent</p>
      </div>
      <p className="max-w-prose pt-4 text-sm leading-6 whitespace-pre-wrap">{content}</p>
    </div>
  );
}
