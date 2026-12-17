# Proseso Lead Review

This project turns a partner's list of newly registered businesses into sales
leads and welcome email drafts for Proseso Consulting. A dashboard shows the
results so a colleague can check them. No email is ever sent.

![Review dashboard](screenshots/review-dashboard.png)

## The problem

A partner sends Proseso a CSV of newly registered companies. Before following
up, someone has to remove old registrations and known founders, check the
capital amounts, and write a welcome email for each new lead.

Doing this by hand is slow, and doing it twice risks contacting the same founder
twice. This project does it in one command that is safe to repeat.

## How to run it

You need Node.js 20.9 or later.

```
npm install
npm run process
npm run dev
```

Then open http://localhost:3000. Refresh the page after each processing run.

On Windows, you can double-click run.bat to do all of this in one step.

To use a different cutoff date (the default is 2026-12-01):

```
npm run process -- --cutoff 2026-12-05
```

Other commands:

| Command           | What it does                  |
| ----------------- | ----------------------------- |
| npm test          | Runs the automated tests      |
| npm run typecheck | Checks the TypeScript types   |
| npm run build     | Builds the dashboard          |
| npm start         | Runs the built dashboard      |

## Results for the supplied data

| Item                             | Result           |
| -------------------------------- | ---------------- |
| Registrations examined           | 18               |
| Excluded, before the cutoff      | 1                |
| Excluded, already a Proseso lead | 1                |
| Excluded, repeat registration    | 1                |
| New leads                        | 15               |
| Email drafts                     | 14               |
| Emails withheld                  | 1                |
| Capital issues                   | 3                |
| Total paid-up capital            | PHP 3,102,083.33 |

One lead has a blank paid-up amount, so it is not in the total.

## Decisions about messy or duplicate data

| Record | Problem                           | Decision                         |
| ------ | --------------------------------- | -------------------------------- |
| K-1008 | Same email as existing lead L-201 | Excluded                         |
| K-1010 | Repeat of K-1009                  | Excluded, kept the earlier one   |
| K-1011 | Founder opted out of email        | Kept as a lead, no email drafted |
| K-1013 | Date is 03/12/2026                | Read as 3 December and flagged   |
| K-1007 | No email address                  | Kept, marked "Needs address"     |
| K-1014 | Incomplete email, juan@gmail      | Kept, marked "Needs address"     |
| K-1015 | Paid-up exceeds subscribed        | Kept and flagged                 |
| K-1016 | Subscribed exceeds authorized     | Kept and flagged                 |
| K-1017 | Paid-up amount is blank           | Kept and flagged                 |

The date 03/12/2026 could mean 3 December or 12 March. I read it as 3 December
because the client IDs around it were registered in December. If it means 12
March, this lead would be excluded and the total would be PHP 62,500.00 lower.
The format should be confirmed with the partner.

An email is drafted only when the opt-out column clearly says "no". A blank or
unclear value is treated as opted out.

## How it works

### Finding duplicates

1. If both records have a valid email, they match when the emails match.
   Capital letters and surrounding spaces are ignored.
2. If either email is missing or malformed, they match only when both the
   company name and the founder name match.

A matching founder name alone is not enough, because two people can share a
name. When a founder registers twice, the earliest registration is kept.

### Running it more than once

- Output files are rebuilt each time, so leads are never added twice.
- Lead IDs come from the partner's client ID, so K-1001 is always L-K1001.
  Continuing the L-201 sequence would change IDs when rows are added.
- Each draft is named after its lead ID, so a founder never gets two files.
- Unchanged drafts are left alone, and changed drafts are updated in place.
- Drafts that no longer apply are removed. Other files are not touched.

### Checking capital

The parser accepts amounts such as ₱1,000,000, PHP 500,000.00, 250000, 1.5M and
500K. Unclear text is marked invalid, and a blank is marked missing. Neither is
ever treated as zero.

The rule is: paid-up must not exceed subscribed, and subscribed must not exceed
authorized. Possible results, in the order they are reported:

1. missing capital amount
2. invalid capital amount
3. negative capital amount
4. subscribed capital is zero
5. paid-up exceeds subscribed
6. subscribed exceeds authorized

A lead with none of these is marked "ok".

The paid-up percentage is paid-up divided by subscribed, times 100, to one
decimal place. It is left blank when it cannot be calculated.

The total adds every readable paid-up amount among the new leads, including
leads with a capital issue. Amounts are added in centavos to avoid rounding
errors.

## Output files

| File          | Contents                                              |
| ------------- | ----------------------------------------------------- |
| new_leads.csv | New leads, with paid_up_pct and capital_check columns |
| results.json  | Summary, leads and excluded records for the dashboard |
| outbox/       | One text file for each welcome email draft            |

In new_leads.csv, created_on is the registration date rather than the day the
script ran, so running it again gives the same file.

## Project structure

```
src/processor/     Reads the CSV files and writes the results
src/shared/        Defines the format of results.json
src/app/           Dashboard page
src/components/    Dashboard sections
src/lib/           Loads results.json and formats values
tests/             Automated tests
```

The processor makes all the decisions. The dashboard only displays them.

## Technology

- Script: Node.js, TypeScript, csv-parse, csv-stringify
- Dashboard: Next.js, React, Tailwind CSS, Lucide icons
- Data format checks: Zod
- Tests: Vitest

## Known limitations

- The first name is the first word, so "Maria Clara Santos" becomes "Maria".
- Emails are checked for format only, not whether the mailbox exists.
- One person using two email addresses becomes two leads.
- A second company registered with the same email is treated as a duplicate.
- Manual edits to a draft are overwritten on the next run.
- Excel may show ₱ or ñ incorrectly if a CSV is opened by double-clicking. Use
  Data > From Text/CSV instead.
- CSV values starting with =, +, - or @ get a leading apostrophe, so Excel does
  not run them as formulas.
- The dashboard has no login, so run it only on a trusted computer.

## With more time

- Let reviewers approve or correct leads, and save those decisions.
- Flag possible duplicates that do not match exactly.
- Agree on one date format with the partner.
- Add automated tests for the dashboard.
