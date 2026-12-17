import { z } from "zod";

/**
 * The contract between the processor (which writes results.json) and the
 * dashboard (which reads it). Both sides import this file, so a change to the
 * shape is either a type error or a clear load error, never a silent blank.
 */

const amountSchema = z.object({
  /** The text exactly as it appeared in registrations.csv. */
  raw: z.string(),
  /** Parsed value in pesos, or null when it could not be used. */
  pesos: z.number().nullable(),
});

const leadSchema = z.object({
  leadId: z.string(),
  clientId: z.string(),
  companyName: z.string(),
  contactName: z.string(),
  email: z.string(),
  source: z.string(),
  createdOn: z.string(),
  capital: z.object({
    authorized: amountSchema,
    subscribed: amountSchema,
    paidUp: amountSchema,
    /** One decimal place, e.g. "25.0", or null when it cannot be calculated. */
    paidUpPct: z.string().nullable(),
    isValid: z.boolean(),
    /** Empty when isValid is true. */
    issues: z.array(z.string()),
  }),
  emailDraft: z.object({
    /**
     * drafted       - ready for a colleague to review
     * needs_address - draft written, but there is no usable address to send it to
     * withheld      - no draft written, because the founder has not agreed to email
     */
    status: z.enum(["drafted", "needs_address", "withheld"]),
    /** Path relative to the project folder, or null when withheld. */
    file: z.string().nullable(),
    content: z.string().nullable(),
  }),
  /** Non-capital points a person should check, e.g. an ambiguous date. */
  reviewNotes: z.array(z.string()),
});

const skippedSchema = z.object({
  clientId: z.string(),
  companyName: z.string(),
  contactName: z.string(),
  registeredOn: z.string(),
  reason: z.enum(["before_cutoff", "invalid_date", "existing_lead", "duplicate_registration"]),
  detail: z.string(),
});

export const resultsSchema = z.object({
  processedAt: z.string(),
  cutoffDate: z.string(),
  summary: z.object({
    registrationsExamined: z.number(),
    passedDateFilter: z.number(),
    newLeads: z.number(),
    duplicatesSkipped: z.number(),
    excludedRegistrations: z.number(),
    excludedByReason: z.object({
      beforeCutoff: z.number(),
      invalidDate: z.number(),
      existingLead: z.number(),
      duplicateRegistration: z.number(),
    }),
    emailDrafts: z.number(),
    emailsWithheld: z.number(),
    capitalIssues: z.number(),
    totalPaidUpCapital: z.number(),
    unparseablePaidUp: z.number(),
  }),
  leads: z.array(leadSchema),
  skipped: z.array(skippedSchema),
});

export type Results = z.infer<typeof resultsSchema>;
export type Lead = z.infer<typeof leadSchema>;
export type SkippedRegistration = z.infer<typeof skippedSchema>;
