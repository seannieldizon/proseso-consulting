import type { Lead, Results, SkippedRegistration } from "../shared/results-schema";
import { calculatePaidUpPercentage, parseCapitalAmount, toPesos, validateCapital } from "./capital";
import { parseRegistrationDate } from "./dates";
import { generateWelcomeEmail, getDraftFilename, mayEmail } from "./email";
import { buildIdentity, generateLeadId, isSameFounder, normalizeEmail, type FounderIdentity } from "./matching";

export const REGISTRATION_COLUMNS = [
  "client_id",
  "company_name",
  "company_type",
  "founder_name",
  "founder_email",
  "registered_on",
  "email_opt_out",
  "authorized_capital",
  "subscribed_capital",
  "paid_up_capital",
] as const;
export const LEAD_COLUMNS = ["lead_id", "company_name", "contact_name", "email", "source", "created_on"] as const;

export type RegistrationRow = Record<(typeof REGISTRATION_COLUMNS)[number], string>;
export type ExistingLeadRow = Record<(typeof LEAD_COLUMNS)[number], string>;

const LEAD_SOURCE = "Partner referral";

interface ProcessInput {
  registrations: RegistrationRow[];
  existingLeads: ExistingLeadRow[];
  emailTemplate: string;
  cutoffDate: string;
  processedAt: string;
}

/** A registration that passed the date filter, with its cleaned-up values. */
interface Candidate {
  row: RegistrationRow;
  registeredOn: string;
  alternativeDate?: string;
  identity: FounderIdentity;
  mayEmail: boolean;
}

/**
 * The whole business process as a pure function: rows in, results out. It does
 * not touch the disk or the clock, which is what makes it easy to test and what
 * guarantees that the same input always gives the same output.
 */
export function processRegistrations(input: ProcessInput): Results {
  const { candidates, skipped: skippedByDate } = filterByDate(input.registrations, input.cutoffDate);
  const { accepted, skipped: skippedAsDuplicate } = removeDuplicates(candidates, input.existingLeads);

  const usedIds = new Set(input.existingLeads.map((lead) => lead.lead_id.trim()));
  const leads = accepted.map((candidate) => {
    const lead = buildLead(candidate, input.emailTemplate, usedIds);
    usedIds.add(lead.leadId);
    return lead;
  });

  const skipped = [...skippedByDate, ...skippedAsDuplicate];
  return {
    processedAt: input.processedAt,
    cutoffDate: input.cutoffDate,
    summary: summarize(input.registrations.length, candidates.length, leads, skipped),
    leads,
    skipped,
  };
}

function filterByDate(rows: RegistrationRow[], cutoffDate: string) {
  const candidates: Candidate[] = [];
  const skipped: SkippedRegistration[] = [];

  for (const row of rows) {
    const parsed = parseRegistrationDate(row.registered_on);
    if (!parsed.ok) {
      skipped.push(toSkipped(row, "invalid_date", parsed.reason));
    } else if (parsed.date < cutoffDate) {
      skipped.push(toSkipped(row, "before_cutoff", `registered ${parsed.date}, before the ${cutoffDate} cutoff`));
    } else {
      candidates.push({
        row,
        registeredOn: parsed.date,
        alternativeDate: parsed.alternative,
        identity: buildIdentity(row.company_name, row.founder_name, row.founder_email),
        mayEmail: mayEmail(row.email_opt_out),
      });
    }
  }

  // Sorting makes "keep the earliest registration" true regardless of row order.
  candidates.sort(
    (a, b) => compareText(a.registeredOn, b.registeredOn) || compareText(a.row.client_id, b.row.client_id),
  );
  return { candidates, skipped };
}

function removeDuplicates(candidates: Candidate[], existingLeads: ExistingLeadRow[]) {
  const existing = existingLeads.map((lead) => ({
    leadId: lead.lead_id.trim(),
    identity: buildIdentity(lead.company_name, lead.contact_name, lead.email),
  }));
  const accepted: Candidate[] = [];
  const skipped: SkippedRegistration[] = [];

  for (const candidate of candidates) {
    const knownLead = existing.find((lead) => isSameFounder(lead.identity, candidate.identity));
    if (knownLead) {
      skipped.push(toSkipped(candidate.row, "existing_lead", `already in Proseso's leads as ${knownLead.leadId}`));
      continue;
    }

    const earlier = accepted.find((other) => isSameFounder(other.identity, candidate.identity));
    if (earlier) {
      skipped.push(
        toSkipped(candidate.row, "duplicate_registration", `same founder as ${earlier.row.client_id.trim()}`),
      );
      // Opting out on any registration counts, even on the one we drop.
      earlier.mayEmail = earlier.mayEmail && candidate.mayEmail;
      continue;
    }
    accepted.push(candidate);
  }
  return { accepted, skipped };
}

function buildLead(candidate: Candidate, emailTemplate: string, usedIds: ReadonlySet<string>): Lead {
  const { row, identity } = candidate;
  const companyName = row.company_name.trim();
  const contactName = row.founder_name.trim();
  const fallbackKey = [row.client_id, identity.email, identity.companyAndName, candidate.registeredOn].join("|");
  const leadId = generateLeadId(row.client_id, fallbackKey, usedIds);

  const authorized = parseCapitalAmount(row.authorized_capital);
  const subscribed = parseCapitalAmount(row.subscribed_capital);
  const paidUp = parseCapitalAmount(row.paid_up_capital);
  const issues = validateCapital(authorized, subscribed, paidUp);

  return {
    leadId,
    clientId: row.client_id.trim(),
    companyName,
    contactName,
    email: normalizeEmail(row.founder_email),
    source: LEAD_SOURCE,
    createdOn: candidate.registeredOn,
    capital: {
      authorized: { raw: row.authorized_capital, pesos: toPesos(authorized) },
      subscribed: { raw: row.subscribed_capital, pesos: toPesos(subscribed) },
      paidUp: { raw: row.paid_up_capital, pesos: toPesos(paidUp) },
      paidUpPct: calculatePaidUpPercentage(paidUp, subscribed),
      isValid: issues.length === 0,
      issues,
    },
    emailDraft: candidate.mayEmail
      ? {
          status: identity.email ? "drafted" : "needs_address",
          file: `outbox/${getDraftFilename(leadId)}`,
          content: generateWelcomeEmail(emailTemplate, contactName, companyName),
        }
      : { status: "withheld", file: null, content: null },
    reviewNotes: buildReviewNotes(candidate),
  };
}

function buildReviewNotes({ row, identity, registeredOn, alternativeDate, mayEmail }: Candidate): string[] {
  const notes: string[] = [];
  if (alternativeDate) {
    notes.push(`Date "${row.registered_on.trim()}" read as ${registeredOn}; it could also mean ${alternativeDate}`);
  }
  if (row.founder_email.trim() === "") notes.push("No email address supplied");
  else if (!identity.email) notes.push("Email address looks incomplete");
  if (!mayEmail) notes.push("Founder opted out of email, or gave no clear permission");
  if (!row.founder_name.trim()) notes.push("No founder name supplied");
  if (!row.company_name.trim()) notes.push("No company name supplied");
  return notes;
}

function summarize(
  registrationsExamined: number,
  passedDateFilter: number,
  leads: Lead[],
  skipped: SkippedRegistration[],
): Results["summary"] {
  const countSkipped = (reason: SkippedRegistration["reason"]) =>
    skipped.filter((item) => item.reason === reason).length;
  const existingLead = countSkipped("existing_lead");
  const duplicateRegistration = countSkipped("duplicate_registration");

  const paidUpAmounts = leads.map((lead) => lead.capital.paidUp.pesos);
  // Sum in centavos (see capital.ts) and convert back once at the end.
  const totalCentavos = paidUpAmounts.reduce<number>((sum, pesos) => sum + Math.round((pesos ?? 0) * 100), 0);

  return {
    registrationsExamined,
    passedDateFilter,
    newLeads: leads.length,
    duplicatesSkipped: existingLead + duplicateRegistration,
    excludedRegistrations: skipped.length,
    excludedByReason: {
      beforeCutoff: countSkipped("before_cutoff"),
      invalidDate: countSkipped("invalid_date"),
      existingLead,
      duplicateRegistration,
    },
    emailDrafts: leads.filter((lead) => lead.emailDraft.content !== null).length,
    emailsWithheld: leads.filter((lead) => lead.emailDraft.status === "withheld").length,
    capitalIssues: leads.filter((lead) => !lead.capital.isValid).length,
    totalPaidUpCapital: totalCentavos / 100,
    unparseablePaidUp: paidUpAmounts.filter((pesos) => pesos === null).length,
  };
}

function toSkipped(row: RegistrationRow, reason: SkippedRegistration["reason"], detail: string): SkippedRegistration {
  return {
    clientId: row.client_id.trim(),
    companyName: row.company_name.trim(),
    contactName: row.founder_name.trim(),
    registeredOn: row.registered_on.trim(),
    reason,
    detail,
  };
}

/** Plain code-unit comparison: localeCompare can order differently between machines. */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
