import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import type { Results } from "../shared/results-schema";
import { assertTemplateIsSupported, isGeneratedDraftFilename } from "./email";
import {
  LEAD_COLUMNS,
  REGISTRATION_COLUMNS,
  processRegistrations,
  type ExistingLeadRow,
  type RegistrationRow,
} from "./process-registrations";

interface DraftChanges {
  created: number;
  updated: number;
  unchanged: number;
  removed: string[];
}

/** Reads the inputs in `folder`, processes them, and writes the outputs back to it. */
export function runProcessor(folder: string, cutoffDate: string, processedAt = new Date().toISOString()) {
  const registrations = readCsv<RegistrationRow>(folder, "registrations.csv", REGISTRATION_COLUMNS);
  const existingLeads = readCsv<ExistingLeadRow>(folder, "proseso_leads.csv", LEAD_COLUMNS);
  const emailTemplate = readInput(folder, "welcome_email.txt");
  assertTemplateIsSupported(emailTemplate);

  // Everything is computed before the first write, so bad input changes nothing.
  const results = processRegistrations({ registrations, existingLeads, emailTemplate, cutoffDate, processedAt });
  const drafts = writeResults(folder, results);
  return { results, drafts };
}

function readInput(folder: string, filename: string): string {
  const filePath = path.join(folder, filename);
  if (!existsSync(filePath)) throw new Error(`Input file not found: ${filePath}`);
  return readFileSync(filePath, "utf8");
}

function readCsv<Row extends Record<string, string>>(
  folder: string,
  filename: string,
  requiredColumns: readonly string[],
): Row[] {
  const text = readInput(folder, filename);
  let headers: string[] = [];
  let rows: Row[];
  try {
    rows = parse(text, {
      bom: true,
      skip_empty_lines: true,
      columns: (names: string[]) => (headers = names.map((name) => name.trim())),
    }) as unknown as Row[];
  } catch (error) {
    throw new Error(`${filename} is not a valid CSV file: ${(error as Error).message}`);
  }
  const missing = requiredColumns.filter((column) => !headers.includes(column));
  if (missing.length > 0) throw new Error(`${filename} is missing column(s): ${missing.join(", ")}`);
  return rows;
}

function toLeadsCsv(results: Results): string {
  const rows = results.leads.map((lead) => ({
    lead_id: lead.leadId,
    company_name: lead.companyName,
    contact_name: lead.contactName,
    email: lead.email,
    source: lead.source,
    created_on: lead.createdOn,
    paid_up_pct: lead.capital.paidUpPct ?? "",
    capital_check: lead.capital.isValid ? "ok" : lead.capital.issues.join("; "),
  }));
  return stringify(rows, {
    header: true,
    columns: [...LEAD_COLUMNS, "paid_up_pct", "capital_check"],
    // Partner data will be opened in Excel: stop "=..." from running as a formula.
    escape_formulas: true,
  });
}

/** results.json goes last, so the dashboard only ever describes a run that finished. */
function writeResults(folder: string, results: Results): DraftChanges {
  const drafts = syncDrafts(path.join(folder, "outbox"), results);
  writeIfChanged(path.join(folder, "new_leads.csv"), toLeadsCsv(results));
  writeFileSync(path.join(folder, "results.json"), `${JSON.stringify(results, null, 2)}\n`);
  return drafts;
}

/**
 * Makes outbox/ hold exactly one draft per emailable lead. Drafts left over from
 * an earlier run are removed: if a founder has since opted out, their old email
 * must not sit there waiting to be sent. Other files are never touched.
 */
function syncDrafts(outbox: string, results: Results): DraftChanges {
  mkdirSync(outbox, { recursive: true });
  const changes: DraftChanges = { created: 0, updated: 0, unchanged: 0, removed: [] };
  const expected = new Set<string>();

  for (const { emailDraft } of results.leads) {
    if (emailDraft.file === null || emailDraft.content === null) continue;
    const filename = path.basename(emailDraft.file);
    expected.add(filename);
    changes[writeIfChanged(path.join(outbox, filename), emailDraft.content)] += 1;
  }

  for (const filename of readdirSync(outbox)) {
    if (isGeneratedDraftFilename(filename) && !expected.has(filename)) {
      rmSync(path.join(outbox, filename));
      changes.removed.push(filename);
    }
  }
  return changes;
}

function writeIfChanged(filePath: string, content: string): "created" | "updated" | "unchanged" {
  const exists = existsSync(filePath);
  if (exists && readFileSync(filePath, "utf8") === content) return "unchanged";
  writeFileSync(filePath, content);
  return exists ? "updated" : "created";
}
