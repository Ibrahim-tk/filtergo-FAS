# FilterGo FAS: Platform Overview

FAS stands for Franchise Accounting System. It is the Home Office platform that turns franchise customer invoices into franchise payouts. It works out royalty and territory fees, creates the vendor bills, and keeps every invoice, bill and account line in step with QuickBooks Online.

This document covers:

1. The problem that led to the platform
2. What has been built so far
3. How it was built
4. How the system works, end to end
5. The QuickBooks integration
6. Roles and what each one sees
7. Current build status and next steps

---

## 1. The problem

The Home Office collects customer payments for every franchise. Each payment has to be split three ways: the franchise's share, the royalty, and the territory fee. The franchise then has to be paid its share. Before FAS, this was done by hand in QuickBooks and spreadsheets. That caused a set of recurring problems:

| Problem | What it caused |
|---|---|
| **Manual payout math.** Royalty and territory were worked out per invoice in spreadsheets, and rates differ by franchise. | Calculation errors, rates applied inconsistently, and time lost on every billing cycle. |
| **Bills keyed in by hand.** Each franchise payout had to be entered into QuickBooks as a vendor bill, line by line, against the right accounts. | Wrong accounts, missing lines, and bills that didn't balance against the invoice. |
| **Not tied to the chart of accounts.** QuickBooks needs each franchise posted to its own sub-account under the parent accounts (Sales clearing, Royalties, Territory note, Territory receivable). | Postings had to be fixed afterwards, and per-franchise balances were hard to read. |
| **Paid and unpaid invoices were hard to tell apart.** A franchise should only be paid once the customer has paid. | There was a risk of paying a franchise for money not yet collected, or of missing invoices that were ready. |
| **Franchise owners couldn't see anything.** Owners had no view of their invoices, fees or payouts. | Constant "what was I paid for?" questions, and no way for owners to confirm that work was done. |
| **No audit trail.** Rate changes, approvals and syncs were not recorded in one place. | Nobody could say who changed a rate or approved a payout, or when. |
| **No schedule.** Billing ran whenever someone remembered to do it. | Payout timing was irregular across franchises. |

FAS replaces that manual cycle with one workspace. Invoices come in from QuickBooks, fees are calculated from each franchise's settings, balanced bills are created on a schedule or on demand, and everything goes back to QuickBooks with a full audit trail. Franchise owners get a portal where they review and approve their own transactions.

---

## 2. What has been built so far

### Home Office workspace (FAS page, layout E "Home Office")
- **Top bar with a franchise picker.** Switch between franchises, plus an "Other" bucket for invoices that belong to no franchise.
- **Franchise header.** Shows the franchise name, royalty and territory rate tags, the legal (vendor) name, an info button with the franchise's details, and an inline fee editor (%).
- **Full-width stats** for the selected period: invoices, paid and unpaid, billed and unbilled, royalty, and payable.
- **Invoices table.** A QuickBooks-style sheet grouped by date, with search, filters and a date range. It shows paid/unpaid and billed/unbilled status.
- **Invoice panel.** Shows the invoice document exactly as the customer received it, including taxes. From here you can mark an invoice paid, process it into a bill, or open the bill it is already on.
- **Bills table.** Lists every bill with its QuickBooks number (for example `FG-00012-008`), status, approval and paid-out dates.
- **Bill panel.** Shows the bill's account lines grouped by invoice, plus a summary strip: invoice total, royalty and fees, **ending balance (must be $0.00)**, and bill total.
- **Create and edit bill.** QuickBooks bill fields: vendor, terms, due date, memo, location, and category lines with account, description, amount and customer.
- **Bulk actions.** Process, approve, mark paid and sync many items at once.

### Accountant (payments) view
- Bills and payments for each franchise and consolidated across franchises. The accountant approves bills for payout and marks them paid.

### Franchise owner portal
- **FAS Transaction Report** for the owner's own franchise only. It has:
  - A heading and a date filter (All / Today / This month, or a custom range).
  - Three stats: **Paid invoices**, **Unpaid invoices** and **Net receivables**.
  - The transaction table.
- **Validation:** the owner opens an invoice and clicks **Approve** to confirm the service was done. A Validation column shows Approved or Needs review.
- **Customize columns:** show or hide report columns.
- **Export:** Excel (.xlsx, formatted, with a totals row), PDF (through the print dialog) and CSV (QuickBooks Transaction Report format).

### Settings
- **Configuration → Global.** Default royalty, territory and service rates; the line items preset (which account each part of an invoice posts to); bill due days; and the **bill schedule** (daily, weekly, every two weeks, monthly or custom weekdays; a time; a **time zone** of Pacific, Mountain, Central or Eastern; and **Run now**).
- **Configuration → Franchises.** Per-franchise overrides: rates (as a percent or a flat amount), vendor, location, bill due date, the franchise's own line items preset, and its own bill schedule.
- **QuickBooks → Connection.** Connected company, connect or disconnect, last sync time, the number of bills waiting, and **Sync now**.
- **QuickBooks → Chart of accounts.** Every franchise's sub-accounts under their parent accounts. It can be exported to CSV.
- **Roles & permissions.** What each role can view, create, update and delete in each module.
- **Account → Access.** Profile and administrator access.
- **Audit log → Activity.** Every rate change (before and after), invoice approval, QuickBooks connection change and sync, with who did it and when.

### Other pages
- **Dashboard.** KPIs for paid, unpaid and processed invoices, the ready-to-bill queue, royalty, and failed syncs.
- **Bills.** The payables table with source-invoice trace, plus sync, resync and delete with confirmation.
- **Reports.** Franchise rollups, QuickBooks-style tables and CSV export.
- **Login.** Quick-pick demo accounts for each role (Home Office, Accountant, Franchise).

---

## 3. How it was built

| Area | Choice |
|---|---|
| Front end | React 19 + TypeScript, built with Vite |
| UI | MUI v6 components, themed to the FilterGo design tokens (`src/theme/tokens.ts`). Layout is Carbon-inspired: full-bleed columns and border-divided panels. |
| Routing | react-router 7. Each route is gated by role permissions (`src/state/permissions.ts`). |
| State | One shared store, `FasProvider` / `useFas()` in `src/state/fasStore.tsx`. It holds franchises, companies, invoices, bills, rates, schedules, the QuickBooks connection and the audit log, and every action lives there. |
| Money math | `src/utils/payable.ts` (gross, royalty, fees, service, payable; rounded to cents) |
| QuickBooks shapes | `src/utils/qboBill.ts` (vendors, bill numbers, terms, account lines, chart of accounts, import file) and `src/utils/qboFields.ts` (invoice transaction fields) |
| Schedule | `src/utils/billSchedule.ts` (next run, whether a run is due, and time-zone wall-clock math) |
| Exports | `src/utils/reportExport.ts` (Excel through `exceljs`, PDF through print) and `src/utils/transactionReportCsv.ts` (QuickBooks Transaction Report CSV) |
| Data | Seeded from an **anonymized QuickBooks Transaction Report export** (`src/data/transactionSeed.ts`). Dates are shifted so the latest invoice is today, so the demo always looks current. |
| Hosting | Vercel (`vercel.json`) |

**Process.** Development started on 20 Nov 2026 and moved fast, screen by screen. Several layout variants (A–E) were built side by side and compared, and layout E, "Home Office", became the main design. Requirements from the review meetings were turned into checklists and approved before work started. Each change was type-checked and verified in the browser under each role.

**Seed rules.** Demo data follows real accounting logic: one bill per invoice unless invoices are deliberately combined, invoices are paid before they are billed, and bills are approved before they are paid out.

---

## 4. How the system works

### 4.1 The core flow

```mermaid
flowchart LR
  A[Customer invoice<br/>in QuickBooks] -->|sync in| B[FAS: Invoice<br/>Unpaid / Unbilled]
  B -->|customer pays| C[Paid / Unbilled]
  C -->|owner approves<br/>in portal| C
  C -->|Process bill, Create bill,<br/>or scheduled run| D[Bill created<br/>status: Pending]
  D -->|sync out| E{QuickBooks}
  E -->|ok| F[Bill: Synced]
  E -->|error| G[Bill: Failed] -->|Resync| E
  F -->|accountant approves| H[Approved for payout]
  H -->|mark paid| I[Franchise paid]
```

1. **Invoice comes in.** Customer invoices are created in QuickBooks and appear in FAS under their franchise and customer (company). A new invoice is **Unpaid** and **Unbilled**.
2. **Customer pays.** The invoice becomes **Paid**. Only paid invoices can be billed, so a franchise is never paid for money that hasn't been collected.
3. **Owner validates (portal).** The franchise owner reviews the invoice and clicks **Approve**, which records that the service was done. This is written to the audit log.
4. **Bill is created.** The franchise's payout bill is created in one of three ways:
   - **Process bill** on one or more invoices.
   - **Create bill**, filling in the QuickBooks bill fields by hand.
   - **The bill schedule.** On each run, every franchise gets one bill covering all of its remaining paid, unbilled invoices. Franchises with their own schedule run on it; the rest follow the global schedule. **Run now** triggers a run immediately.

   Once billed, an invoice is marked **Billed**.
5. **Bill goes to QuickBooks.** The bill is created as **Pending** and is sent to QuickBooks with **Sync now**. It becomes **Synced**, or **Failed** with the QuickBooks error shown, and a failed bill can be resynced.
6. **Approve and pay.** The accountant approves the bill for payout, then marks it **paid** once the franchise has received the money.
7. **Everything is logged.** Rate changes, approvals, connection changes and syncs all go to the audit log.

If a bill is deleted or edited so that an invoice is removed from it, that invoice goes back to **Unbilled**, unless another bill still covers it.

### 4.2 The payout math

For each invoice:

```
gross    = sum of line items (quantity × unit price + tax)
royalty  = gross × royalty %
fees     = gross × territory %
service  = gross × service fee %
payable  = gross − royalty − fees − service
```

Where the rates come from, in order of precedence:

1. The franchise override (Settings → Franchises). A rate can be a percent or a flat amount.
2. Otherwise, the global defaults (Settings → Global).
3. Invoices in "Other" (no franchise) carry their own rates, which can be edited until the invoice is billed.

A rate change flows down to every **unbilled** invoice. Bills that already exist are never touched.

### 4.3 The bill's account lines (balanced to zero)

Each invoice on a bill produces these QuickBooks category lines, each posted to the franchise's own sub-account:

| Account | Line | Amount |
|---|---|---|
| 28000 Franchisees Sales Clearing : Sales Clearing – #### | Payment to franchise | + payable |
| 28000 Franchisees Sales Clearing : Sales Clearing – #### | Royalty & fees collected | + royalty + fees + service |
| 450200 Franchise Revenue : Royalties & Fees : Royalty Fee – #### | Royalty income | − (royalty + service) |
| 170012 Territory Note Receivable – LT : Note – #### | Territory note | − territory fee (only when there is one) |

**Example.** A $1,000 invoice at 25% royalty and 5% territory:

| Line | Amount |
|---|---|
| Payment to franchise | +700 |
| Royalty & fees collected | +300 |
| Royalty income | −250 |
| Territory note | −50 |
| **Bill total** | **$700** (what the franchise is paid) |

**Ending balance** = invoice total − Sales clearing lines = 1,000 − (700 + 300) = **$0.00**. The bill panel shows this check on every bill.

A combined bill (several invoices) shares its amounts out by each invoice's gross, and any rounding difference lands on the last invoice. Each franchise's line items preset decides which account each part posts to.

### 4.4 QuickBooks bill fields

| Field | Value |
|---|---|
| **Vendor** | `FG-00012 Unless He Builds LLC`: the franchise's vendor code and legal name. One owner holding several franchises can have every bill made out to a single vendor. |
| **Bill no.** | The vendor code plus that vendor's running count: `FG-00012-008`. "Other" bills are numbered `OTHER-001`. |
| **Terms / due date** | Net N, where the due date is the bill date + the franchise's bill due days (default Net 10). |
| **Memo** | The invoice numbers, for example `Invoices 229895, 229864`. |
| **Lines** | The account lines above, with each invoice's customer as Customer/Project. |

### 4.5 Bill schedule

- Occurrence: daily, weekly, every two weeks, monthly (a day of the month, or the last day), or custom weekdays.
- A start date and a time of day, in the schedule's **time zone** (Pacific, Mountain, Central or Eastern; Pacific by default). Next run, last run and the run time all follow that zone.
- The app checks every minute whether a run is due. Each run creates **one bill per franchise** covering all of its paid, unbilled invoices, and records what it created.
- A franchise can have its own schedule. Otherwise it follows the global one.

---

## 5. QuickBooks integration

QuickBooks Online is the system of record. FAS reads from it and writes back to it, so the accounting stays in QuickBooks and FAS does the work in between.

### Coming in from QuickBooks
| Data | Use in FAS |
|---|---|
| **Invoices** (number, dates, customer, line items, tax, paid status, source) | The invoices table, the invoice document, and the payout math |
| **Payments** (invoice paid / open balance) | Paid / Unpaid status, which decides when an invoice can be billed |
| **Customers** (companies) | The customer on each invoice, and Customer/Project on bill lines |
| **Vendors** (`FG-#####` + legal name) | Who each franchise's bills are made out to |
| **Chart of accounts** (parent accounts and per-franchise sub-accounts) | The accounts each bill line posts to; listed in Settings → Chart of accounts |
| **Transaction fields** (transaction type, posting, open balance, addresses, terms) | The invoice detail fields and the QuickBooks-style report columns |

### Going out to QuickBooks
| Data | How |
|---|---|
| **Bills** (vendor, bill no., terms, due date, memo, category lines by sub-account, customer per line) | Created as **Pending**, then sent with **Sync now** (Settings → QuickBooks, or the bulk Sync action). The result is **Synced**, or **Failed** with the QuickBooks error, and failed bills can be resynced. |
| **Bill changes and deletions** | Editing or deleting a bill puts its invoices back to Unbilled. |
| **Payout status** (approved, paid) | Recorded on each bill. |
| **Bill import file** | QuickBooks' own bill import template, column for column, as a fallback for bulk loading. |

### Connection and sync
- **Settings → QuickBooks → Connection** shows the connected company (Pure Air Franchise LLC), status, last sync time and the number of bills waiting, with **Connect / Disconnect** and **Sync now**.
- Every connection change and sync is written to the audit log.
- Reports export in QuickBooks' own formats: the Transaction Report CSV layout, the bill import template, and QuickBooks date and amount formats.

---

## 6. Roles

| Role | Demo account | Sees and does |
|---|---|---|
| **Administrator** | Tayyab (with Administrator access on) | Everything, including all settings, roles and permissions, and the QuickBooks connection |
| **Home Officer** | Tayyab | The FAS workspace (invoices and bills), creating and processing bills, and franchise configuration |
| **Accountant** | Scott | Bills and payments for each franchise and consolidated; approves bills for payout and marks them paid. No invoice editing. |
| **Franchise owner** | Marcus (FG0001) | Only their own franchise's Transaction Report: stats, invoice approval (validation), custom columns and exports. No bills, settings or other franchises. |

Permissions can be changed per role and module in Settings → Roles & permissions.

---

## 7. Current build status and next steps

**Status.** The full platform flow, every screen and every role are built and working. The current build runs on the store in `fasStore.tsx`, seeded from the anonymized QuickBooks Transaction Report. The QuickBooks connection, sync and sync results are **simulated** in this build: the data and record shapes match QuickBooks Online exactly, but no live API calls are made yet. Changes made in the app (approvals, bills, rate edits) live in memory and reset when the page reloads.

**To go live with QuickBooks:**
1. Add a back end that holds the QuickBooks Online OAuth connection. Tokens must never be stored in the browser.
2. Replace the store's seed data with QuickBooks API reads: Invoice, Payment, Customer, Vendor and Account, kept current through QuickBooks webhooks or Change Data Capture.
3. Replace `syncBills` / `syncQbo` with real Bill create, update and delete calls, and store the QuickBooks IDs and sync tokens.
4. Persist FAS-only data (rates, presets, schedules, approvals, the audit log) in a database.
5. Run the bill schedule on the server instead of in the browser.

**Open items from the review meeting:**
- The full parent/sub chart-of-accounts list for each franchise. Placeholder sub-account names are in `COA_PARENTS` in `src/utils/qboBill.ts`, and they need to be replaced with the real list.
- Final confirmation of the export formats. Excel, PDF and CSV are all available now.
