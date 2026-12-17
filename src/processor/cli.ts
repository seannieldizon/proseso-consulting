import { parseArgs } from "node:util";
import { formatPesos } from "./capital";
import { parseIsoDate } from "./dates";
import { runProcessor } from "./files";

const DEFAULT_CUTOFF = "2026-12-01";

function readCutoff(): string {
  const { values } = parseArgs({ options: { cutoff: { type: "string", default: DEFAULT_CUTOFF } } });
  const cutoff = parseIsoDate(values.cutoff);
  if (!cutoff) throw new Error(`Invalid --cutoff "${values.cutoff}". Use a real date such as ${DEFAULT_CUTOFF}.`);
  return cutoff;
}

function main(): void {
  const { results, drafts } = runProcessor(process.cwd(), readCutoff());
  const { summary, leads } = results;
  const { excludedByReason: excluded } = summary;

  console.log(`Partner referral run, cutoff ${results.cutoffDate}

Registrations examined   ${summary.registrationsExamined}
  Before cutoff          ${excluded.beforeCutoff}
  Invalid date           ${excluded.invalidDate}
  Already a lead         ${excluded.existingLead}
  Repeat registration    ${excluded.duplicateRegistration}
New leads                ${summary.newLeads}
Email drafts             ${summary.emailDrafts} (${drafts.created} created, ${drafts.updated} updated, ${drafts.unchanged} unchanged)
Emails withheld          ${summary.emailsWithheld}
Stale drafts removed     ${drafts.removed.length}
Capital issues           ${summary.capitalIssues}`);

  const needsReview = leads.filter((lead) => !lead.capital.isValid || lead.reviewNotes.length > 0);
  if (needsReview.length > 0) {
    console.log("\nNeeds review:");
    for (const lead of needsReview) {
      console.log(`  ${lead.leadId}  ${lead.companyName}: ${[...lead.capital.issues, ...lead.reviewNotes].join("; ")}`);
    }
  }

  console.log(`\nTotal paid-up capital of new leads: ${formatPesos(summary.totalPaidUpCapital)}`);
  console.log(`Leads left out of that total because paid-up was missing or unreadable: ${summary.unparseablePaidUp}`);
  console.log("\nWrote new_leads.csv, results.json and outbox/. No emails were sent.");
}

try {
  main();
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  const isLocked = code === "EBUSY" || code === "EPERM";
  console.error(`Processing failed: ${message}${isLocked ? "\nIs the file open in Excel? Close it and try again." : ""}`);
  process.exitCode = 1;
}
