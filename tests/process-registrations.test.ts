import { describe, expect, it } from "vitest";
import { parseIsoDate, parseRegistrationDate } from "../src/processor/dates";
import { assertTemplateIsSupported, generateWelcomeEmail, isGeneratedDraftFilename } from "../src/processor/email";
import {
  processRegistrations,
  type ExistingLeadRow,
  type RegistrationRow,
} from "../src/processor/process-registrations";

// All names here are invented for the tests; none come from the supplied files.
function registration(overrides: Partial<RegistrationRow> = {}): RegistrationRow {
  return {
    client_id: "T-1",
    company_name: "Test Company Inc.",
    company_type: "Corporation",
    founder_name: "Ana Test",
    founder_email: "ana@test.example",
    registered_on: "2026-12-05",
    email_opt_out: "no",
    authorized_capital: "1,000,000",
    subscribed_capital: "500,000",
    paid_up_capital: "250,000",
    ...overrides,
  };
}

function existingLead(overrides: Partial<ExistingLeadRow> = {}): ExistingLeadRow {
  return {
    lead_id: "L-1",
    company_name: "Known Company Inc.",
    contact_name: "Known Person",
    email: "known@test.example",
    source: "Website",
    created_on: "2026-01-01",
    ...overrides,
  };
}

function run(registrations: RegistrationRow[], existingLeads: ExistingLeadRow[] = []) {
  return processRegistrations({
    registrations,
    existingLeads,
    emailTemplate: "Hi {founder_first_name}, welcome {company_name}",
    cutoffDate: "2026-12-01",
    processedAt: "2026-12-31T00:00:00.000Z",
  });
}

describe("date filtering", () => {
  it("excludes the day before the cutoff and includes the cutoff day onward", () => {
    const { leads, skipped } = run([
      registration({ client_id: "BEFORE", founder_email: "a@test.example", registered_on: "2026-11-30" }),
      registration({ client_id: "ON", founder_email: "b@test.example", registered_on: "2026-12-01" }),
      registration({ client_id: "AFTER", founder_email: "c@test.example", registered_on: "2026-12-02" }),
    ]);
    expect(leads.map((lead) => lead.clientId)).toEqual(["ON", "AFTER"]);
    expect(skipped).toMatchObject([{ clientId: "BEFORE", reason: "before_cutoff" }]);
  });

  it("excludes and reports missing or impossible dates", () => {
    const { leads, summary } = run([
      registration({ registered_on: "" }),
      registration({ registered_on: "2026-02-30" }),
      registration({ registered_on: "soon" }),
    ]);
    expect(leads).toEqual([]);
    expect(summary.excludedByReason.invalidDate).toBe(3);
  });

  it("reads an ambiguous slash date day-first and flags it", () => {
    expect(parseRegistrationDate("03/12/2026")).toEqual({ ok: true, date: "2026-12-03", alternative: "2026-03-12" });
    const { leads } = run([registration({ registered_on: "03/12/2026" })]);
    expect(leads[0]!.createdOn).toBe("2026-12-03");
    expect(leads[0]!.reviewNotes.join()).toContain("could also mean 2026-03-12");
  });

  it("does not flag a slash date with only one possible reading", () => {
    expect(parseRegistrationDate("25/12/2026")).toEqual({ ok: true, date: "2026-12-25" });
    expect(parseRegistrationDate("12/25/2026")).toEqual({ ok: true, date: "2026-12-25" });
    expect(parseRegistrationDate("12/12/2026")).toEqual({ ok: true, date: "2026-12-12" });
  });

  it("only accepts real ISO dates for the cutoff", () => {
    expect(parseIsoDate("2026-12-01")).toBe("2026-12-01");
    expect(parseIsoDate("2026-13-01")).toBeNull();
    expect(parseIsoDate("12/01/2026")).toBeNull();
  });
});

describe("duplicate detection", () => {
  it("finds an existing lead despite different capitals and spaces in the email", () => {
    const { leads, skipped } = run(
      [registration({ founder_email: "  Known@Test.Example " })],
      [existingLead({ email: "known@test.example" })],
    );
    expect(leads).toEqual([]);
    expect(skipped).toMatchObject([{ reason: "existing_lead", detail: expect.stringContaining("L-1") }]);
  });

  it("keeps the earliest of two registrations, whatever their order in the file", () => {
    const early = registration({ client_id: "EARLY", registered_on: "2026-12-04" });
    const late = registration({ client_id: "LATE", registered_on: "2026-12-05", founder_email: "ANA@test.example" });
    for (const rows of [[early, late], [late, early]]) {
      const { leads, summary } = run(rows);
      expect(leads.map((lead) => lead.clientId)).toEqual(["EARLY"]);
      expect(summary.duplicatesSkipped).toBe(1);
    }
  });

  it("falls back to company and name when an email is missing", () => {
    const { leads } = run(
      [registration({ founder_email: "", company_name: "PEÑA  Trading, Inc", founder_name: "ana test" })],
      [existingLead({ company_name: "Pena Trading Inc.", contact_name: "Ana Test" })],
    );
    expect(leads).toEqual([]);
  });

  it("does not merge different founders who share a name or a placeholder email", () => {
    const { leads } = run([
      registration({ client_id: "A", company_name: "First Inc.", founder_email: "n/a" }),
      registration({ client_id: "B", company_name: "Second Inc.", founder_email: "n/a" }),
      registration({ client_id: "C", company_name: "Third Inc.", founder_email: "" }),
      registration({ client_id: "D", company_name: "Fourth Inc.", founder_email: "other@test.example" }),
    ]);
    expect(leads).toHaveLength(4);
  });
});

describe("lead IDs", () => {
  it("do not change when other rows are added or the order changes", () => {
    const mine = registration({ client_id: "T-9", registered_on: "2026-12-09" });
    const other = registration({ client_id: "T-2", founder_email: "other@test.example" });
    const idOf = (rows: RegistrationRow[]) => run(rows).leads.find((lead) => lead.clientId === "T-9")!.leadId;
    expect(idOf([mine])).toBe("L-T9");
    expect(idOf([other, mine])).toBe("L-T9");
    expect(idOf([mine, other])).toBe("L-T9");
  });

  it("stay unique when client IDs are missing, repeated or already taken", () => {
    const { leads } = run(
      [
        registration({ client_id: "", founder_email: "a@test.example" }),
        registration({ client_id: "", founder_email: "b@test.example" }),
        registration({ client_id: "SAME", founder_email: "c@test.example" }),
        registration({ client_id: "SAME", founder_email: "d@test.example" }),
        registration({ client_id: "201", founder_email: "e@test.example" }),
      ],
      [existingLead({ lead_id: "L-201" })],
    );
    const ids = leads.map((lead) => lead.leadId);
    expect(new Set([...ids, "L-201"]).size).toBe(6);
    expect(ids.every((id) => isGeneratedDraftFilename(`welcome-${id}.txt`))).toBe(true);
  });
});

describe("welcome emails", () => {
  it("replaces every placeholder using the first name only", () => {
    const template = "Subject: {company_name}\r\n\r\nHi {founder_first_name}, {company_name}!";
    expect(generateWelcomeEmail(template, "  Ana Maria Test ", "D'Peña & Co.")).toBe(
      "Subject: D'Peña & Co.\r\n\r\nHi Ana, D'Peña & Co.!",
    );
  });

  it("treats names as plain text", () => {
    expect(generateWelcomeEmail("{company_name}", "Ana", "$& {founder_first_name}")).toBe("$& {founder_first_name}");
  });

  it("rejects a template with a placeholder it cannot fill", () => {
    expect(() => assertTemplateIsSupported("Hi {founder_first_name} {plan}")).toThrow("plan");
  });

  it.each(["yes", "YES", "", "maybe"])("writes no draft when opt-out is %j, but keeps the lead", (optOut) => {
    const { leads, summary } = run([registration({ email_opt_out: optOut })]);
    expect(leads[0]!.emailDraft).toEqual({ status: "withheld", file: null, content: null });
    expect(summary).toMatchObject({ newLeads: 1, emailDrafts: 0, emailsWithheld: 1 });
  });

  it("respects an opt-out given on a repeat registration", () => {
    const { leads } = run([
      registration({ client_id: "A", registered_on: "2026-12-04" }),
      registration({ client_id: "B", registered_on: "2026-12-05", email_opt_out: "yes" }),
    ]);
    expect(leads[0]!.emailDraft.status).toBe("withheld");
  });

  it.each(["", "ana@test"])("drafts but flags an unusable address %j", (email) => {
    const { leads } = run([registration({ founder_email: email })]);
    expect(leads[0]!.emailDraft.status).toBe("needs_address");
    expect(leads[0]!.reviewNotes).toHaveLength(1);
  });
});

describe("totals", () => {
  it("adds every readable paid-up amount, even on leads with other capital issues", () => {
    const { summary } = run([
      registration({ client_id: "A", founder_email: "a@test.example", paid_up_capital: "PHP 83,333.33" }),
      registration({ client_id: "B", founder_email: "b@test.example", paid_up_capital: "600,000" }),
      registration({ client_id: "C", founder_email: "c@test.example", paid_up_capital: "" }),
      registration({ client_id: "D", founder_email: "d@test.example", paid_up_capital: "unknown" }),
    ]);
    expect(summary).toMatchObject({ totalPaidUpCapital: 683_333.33, unparseablePaidUp: 2, capitalIssues: 3 });
  });
});
