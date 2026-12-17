import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { afterEach, beforeEach, expect, it } from "vitest";
import { runProcessor } from "../src/processor/files";
import { resultsSchema } from "../src/shared/results-schema";

// Every test works in its own temporary folder, never on the supplied files.
let folder: string;
const CUTOFF = "2026-12-01";
const HEADER =
  "client_id,company_name,company_type,founder_name,founder_email,registered_on,email_opt_out,authorized_capital,subscribed_capital,paid_up_capital";
const ROW_A = `T-1,"Peña, ""Best"" & Co.",Corporation,Ana Test,ana@test.example,2026-12-02,no,"1,000,000","500,000","250,000"`;
const ROW_B = `T-2,Second Inc.,Corporation,Ben Test,ben@test.example,2026-12-03,no,"1,000,000","500,000","250,000"`;

const file = (name: string) => path.join(folder, name);
const read = (name: string) => readFileSync(file(name), "utf8");
const writeRegistrations = (...rows: string[]) => writeFileSync(file("registrations.csv"), [HEADER, ...rows].join("\n"));

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "proseso-"));
  writeRegistrations(ROW_A, ROW_B);
  writeFileSync(file("proseso_leads.csv"), "lead_id,company_name,contact_name,email,source,created_on\n");
  writeFileSync(file("welcome_email.txt"), "Hi {founder_first_name} of {company_name}");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

it("gives the same leads and drafts on a second run, without rewriting the drafts", () => {
  const first = runProcessor(folder, CUTOFF);
  const csv = read("new_leads.csv");
  const files = readdirSync(file("outbox"));
  const modified = files.map((name) => statSync(file(`outbox/${name}`)).mtimeMs);

  const second = runProcessor(folder, CUTOFF);
  expect(read("new_leads.csv")).toBe(csv);
  expect(readdirSync(file("outbox"))).toEqual(files);
  expect(files.map((name) => statSync(file(`outbox/${name}`)).mtimeMs)).toEqual(modified);
  expect(first.drafts).toMatchObject({ created: 2, unchanged: 0 });
  expect(second.drafts).toMatchObject({ created: 0, updated: 0, unchanged: 2, removed: [] });
  expect(second.results.leads).toEqual(first.results.leads);
});

it("updates the same draft file when the source data changes", () => {
  runProcessor(folder, CUTOFF);
  writeRegistrations(ROW_A, ROW_B.replace("Second Inc.", "Renamed Inc."));
  expect(runProcessor(folder, CUTOFF).drafts).toMatchObject({ created: 0, updated: 1, unchanged: 1 });
  expect(read("outbox/welcome-L-T2.txt")).toBe("Hi Ben of Renamed Inc.");
});

it("removes a draft once the founder opts out, and leaves unrelated files alone", () => {
  runProcessor(folder, CUTOFF);
  writeFileSync(file("outbox/notes.txt"), "mine");
  writeFileSync(file("outbox/welcome-notes.txt"), "also mine");
  writeRegistrations(ROW_A, ROW_B.replace(",no,", ",yes,"));
  expect(runProcessor(folder, CUTOFF).drafts.removed).toEqual(["welcome-L-T2.txt"]);
  expect(readdirSync(file("outbox")).sort()).toEqual(["notes.txt", "welcome-L-T1.txt", "welcome-notes.txt"]);
});

it("writes a CSV that survives commas, quotes and accents", () => {
  runProcessor(folder, CUTOFF);
  const rows = parse(read("new_leads.csv"), { columns: true }) as Record<string, string>[];
  expect(Object.keys(rows[0]!)).toEqual([
    "lead_id",
    "company_name",
    "contact_name",
    "email",
    "source",
    "created_on",
    "paid_up_pct",
    "capital_check",
  ]);
  expect(rows[0]).toMatchObject({
    company_name: `Peña, "Best" & Co.`,
    source: "Partner referral",
    paid_up_pct: "50.0",
    capital_check: "ok",
  });
});

it("stops spreadsheet formulas in partner data from running", () => {
  writeRegistrations(ROW_B.replace("Second Inc.", "=1+1"));
  runProcessor(folder, CUTOFF);
  expect(read("new_leads.csv")).toContain("'=1+1");
});

it("writes a results.json that matches the dashboard's schema", () => {
  const { results } = runProcessor(folder, CUTOFF);
  expect(resultsSchema.parse(JSON.parse(read("results.json")))).toEqual(results);
});

it("fails clearly, and writes nothing, when an input is missing or malformed", () => {
  writeFileSync(file("registrations.csv"), "client_id,company_name\nT-1,Test");
  expect(() => runProcessor(folder, CUTOFF)).toThrow("registrations.csv is missing column(s): company_type");
  rmSync(file("registrations.csv"));
  expect(() => runProcessor(folder, CUTOFF)).toThrow("Input file not found");
  expect(readdirSync(folder).sort()).toEqual(["proseso_leads.csv", "welcome_email.txt"]);
});
