# FAS full audit: UX, copy, consistency and tone of voice

**Date:** Dec 9, 2026

**Scope:** every screen that is live today. That means layout E only; the A–D code is dead and wasn't reviewed. It covers the three roles: Home Office (HO), Accountant and Franchise owner. The pages are Login, FAS (Invoices and Bills tabs, the side panels, the edit panel and the dialogs), Reports and Settings, plus the franchise portal.

**Standards used:**
- Tone of voice: `COPY_GUIDE.md`.
- Visual details: `design-audit/SOURCE_OF_TRUTH.md` (SoT).

**Method:** a code review of every live component, plus a walk through the app in the browser as each role.

**Severity:**
- **High** misleads the user, shows the wrong number, or breaks a flow.
- **Med** is a visible inconsistency.
- **Low** is polish.

---

## 0. Fix first (top 15)

| # | Where | Problem | Fix |
|---|---|---|---|
| 1 | Reports, franchise role | A franchise owner can open `/reports` by typing the URL. The page lists **every franchise's money**, because `franchise-owner` has `reports: view` and ReportsPage isn't scoped (`RolePermissions.tsx:108`, `ReportsPage.tsx:54`). | Block `/reports` for the franchise role, or scope it to the franchises they own. |
| 2 | Reports stats | "Bills paid" and "Outstanding" are calculated from the **QuickBooks sync** state, not from payment (`ReportsPage.tsx:85-86`). The same words give different numbers on FAS. | Calculate them from `paidOn`, or rename them to Synced / Not synced. |
| 3 | Bill status across views | One bill shows different statuses depending on where you look. The Accountant table says Unpaid + Pending/Approved. The HO table says Pending/Due/Overdue. The side panel says Pending/Approved. The HO panel never shows Overdue (`BillReviewDrawer.tsx:428`). | Work out one payout status (Pending · Scheduled · Paid · Overdue) and use it in every table, panel and export. |
| 4 | Edit rules | The table's ✎ shows on approved and paid bills, but the panel's "Edit bill" shows only on pending ones (`BillSheetTable.tsx:452`, `PaymentsTable.tsx:236`, `BillReviewDrawer.tsx:1608`). | One rule. Pending only is the likely choice. |
| 5 | Delete bill | You can delete approved and paid bills (`BillReviewDrawer.tsx:1641`). Payment happens in QuickBooks, so FAS and QuickBooks drift apart. | Block delete for approved and paid bills, or warn first. |
| 6 | Unsaved edits | The bill edit panel, the franchise settings modal and the Settings sections all throw away changes on backdrop click, Esc, Cancel or switching section, without asking. | Ask "Discard changes?" when there are unsaved changes. |
| 7 | Invoices default filter | The Invoices table opens filtered to "Paid invoices", so unpaid rows are hidden while the "Unpaid invoices 31" stat counts them (`InvoiceSheetTable.tsx:134`). | Open on All invoices. |
| 8 | Export | The header Export ignores the table's filters, search and columns. It only respects the dates (`InvoicesPage.tsx:602-629`). It gives no success toast, and the file name has no period. | Export what's on screen, add an "N invoices exported" toast, and put the period in the file name. |
| 9 | "Approve" on invoices | The ✓ on an invoice row means **Create bill** ("Approve US_x and create its bill"). On the Bills tab, ✓ means approve the bill. Same icon and word, two different actions. | Label it "Create bill" with its own icon. |
| 10 | Three ways to create a bill | A row ✓ creates the bill instantly with no confirm. Bulk opens a dialog and then jumps to Bills. The invoice panel creates it instantly. | One flow, the same confirmation everywhere. |
| 11 | Rate editor | The "%" rate editor shows for both roles with no permission check. "Apply" changes payout rates at once, with no Cancel or confirm (`FranchiseDetailHeader.tsx:470`). | Gate it by permission, and confirm with "Update rates?". |
| 12 | Settings "Run now" in the franchise modal | It creates real bills before you press Save, gives no toast, and skips the create-bill permission check (`FranchiseConfigDrawer.tsx:255`). | Remove it from the modal, or gate it and add a toast. |
| 13 | Dead controls | None of these do anything: Login "Forgot password?", "Continue with SSO", Help, Privacy and Terms. The bell always shows a red dot and does nothing. The franchise top nav (FilterGo Hub, Lots, SET, Edge, Ticketing System) doesn't work. Profile opens a blank Settings page for franchise users. | Remove them or wire them up. |
| 14 | Prototype switches visible | The **Web / Mob** toggle on the sidebar and the **A / B** layout toggle in the franchise portal are visible to real users. | Hide both. |
| 15 | Stat sets | HO sees six **bill** stats on the Invoices tab too, so no invoice stat sits above the invoice table. The Accountant sees invoice amounts on the Bills tab. "Ending balance" means two different things for the two roles. | One stat set per tab, shared by both roles; HO adds its extra stats on top. |

---

## 1. Tone of voice: where the app differs from the copy guide

### 1.1 One concept, many names (guide principle 3)

| Concept | What the app says today (where) | Guide word |
|---|---|---|
| Gross | "Invoice total" (bill panel strip, edit panel, Approve dialog, Create bill dialog), "Total billed" (Reports), "Billed (gross)" (franchise info) | **Gross** |
| Fees | "Royalty & fees" (bill panel strip), "Royalty collected", "Royalty booked" (Reports), "Fee" / "Edit fees" / "Service charges" (rate editor) | **Fees** |
| Payout | "Bill total" (Approve dialog), "Payable" (invoice panel, delete dialog), "Synced payable" / "Unsynced payable" (Reports), "Franchise (%)" (Settings) | **Payout** |
| Balance | "Open balance" used for an unpaid payout (HO bills), "Outstanding" (Reports) | **Balance**, only for money a customer owes |
| Ending balance | Accountant: paid invoices without a bill. HO: total owed to the franchisee. | Keep it for the bill check only; use **Unbilled** and **Upcoming payout** |
| Territory fee | "Territory" (rate tag, Settings column), "Territory (%)" (forms) | **Territory fee** |
| Vendor | "Payee" (HO table), "Vendor (Franchise)" (side panel, Settings), "Name" (portal panel) | **Vendor** |
| Terms | "Payout terms" (Settings, HO column, portal) | **Terms** |
| Invoice # | "Invoices" (Excel), "Num" (portal, Reports drawer) | **Invoice #** |
| Customer | "Company name", "Companies" (Reports) | **Customer** |
| Create a bill | "Approve … and create its bill", "Processed", "Ready to process", "Nothing processed" | **Create bill**, Billed, Unbilled |
| Rates editor | "Fees", "Fee", "Edit fees", "Service charges updated" | One name, e.g. **Rates** |
| Audit section | Tab "Audit log", section "Activity" | Pick one |
| Sign-in | "Log in" (login subtitle), "Log out" (menu), "Sign in" (button), "Signed in as" | **Sign in / Sign out** |

### 1.2 Column headers (guide §4)

| Today | Should be | Where |
|---|---|---|
| Invoice status | **Payment** | Invoices table, Excel |
| Billing status | **Billing** | Invoices table, Excel |
| Bill status (values Paid/Unpaid) | **Payout status** | Accountant bills table, Excel |
| Billing (meaning "has HO paid you") | **Payout status** | Franchise portal |
| Invoice date (invoices-only table) | **Date** | Invoices table |
| Transaction date / Transaction type / A/R paid / Num | Date / Type / Payment / Invoice # | Franchise portal |
| Config (values Overridden/Global) | e.g. **Rates** (Custom/Global) | Settings → Franchises |
| Health (At risk / In progress / No activity) | Sync states Pending / Synced / Failed | Reports |

### 1.3 Statuses (guide §5)

- **"Due"** in the HO table should be **Scheduled**. Payout states are Pending, Scheduled, Paid and Overdue only.
- **"Approved"** as a payout chip should be **Scheduled** (side panel header).
- The "Needs approval" line under Pending and the "Pending approval" filter option are invoice-approval words. Use just **Pending**.
- **"Unpaid"** on a bill is an invoice word; bills use payout states.
- Overdue invoices show "Unpaid" and keep the lateness in a tooltip. They should show an **Overdue** chip.
- Partly billed invoices show "Billed". They should show **Partly billed**.

### 1.4 Helper text (guide principle 7: "Leave out helper text")

Helper text is everywhere. Remove it:
- **Login:** "Log in to FAS to reconcile franchise royalties and manage bills."
- **Settings:**
  - Every section has a subtitle, e.g. "Configure the default billing terms…" and "Applied to all new bills for franchises that have not been overridden."
  - Every Bill schedule row has a description, e.g. "How often bills are created."
  - The franchise modal says "Overrides the global billing terms…" and "Choose Custom to override…".
  - "Contact an administrator to request edit access."
- **Reports:** the subtitle "Royalty, paid and outstanding amounts by franchise."; the captions "royalty", "pending or failed" and "payable synced"; the filter tooltips.
- **Dialogs:**
  - "Review the bill summary before you approve it."
  - "Check the amounts below before approving."
  - The Create bill dialog subtitle.
- **Invoice panel:** "Can be billed once the customer has paid." Move it to a tooltip on the disabled button.
- **Info icons:**
  - HO column headers ("Paid, due, overdue, or pending approval", "Amount still to pay on this bill. $0 once it's paid.").
  - Every franchise-portal column header.
  - The portal's long stat sentences ("Your customers have paid 3 of 5 invoices (60%)…").
- **Empty states:**
  - "Bills you create for this franchise show here."
  - "Try a different filter, or clear them…"
  - "Check the bill number…" (and the same pattern in the portal).
  - Keep only the title and the action.

### 1.5 Sentence case (guide §8)

Title case appears in:
- "Create Bill" (dialog title).
- "Column Customization", "Show/Hide Columns", "Rearrange Columns" and "Apply to Columns".
- "Home Officer", "Franchise Owner" and "Franchise Manager" (role names; users.ts and RolePermissions disagree).
- "Transaction Report" (portal PDF title and file name).

### 1.6 Toasts and confirmations (guide §6)

Toasts should be in the past tense, starting with the count:

| Today | Should be |
|---|---|
| "Created 1 bill" | "1 bill created" |
| "Created 3 bills from 5 remaining invoices" | "3 bills created" |
| "Exported N bills for QuickBooks" | "N bills exported" |
| "Nothing processed · 2 skipped (already processed or unpaid)" | "No bills created · 2 skipped" |
| "Service charges updated for FG0001" | "Rates updated" |

Other issues:
- "No remaining invoices to bill" shows as an **error** toast, but nothing failed.
- **Confirmations:**
  - "Delete this bill?" doesn't name the bill. Its body uses the banned "payable" and "unprocessed".
  - "Approve bill?" (single) and "Approve 1 bill?" (bulk) should match.
  - ConfirmDialog falls back to a generic "Confirm" button label.
- **Same action, different labels:**
  - "Approve bill" (panel) vs "Approve" (dialogs and bulk bar).
  - "Save changes" vs "Save".
  - "Show all" vs "Clear filters".

### 1.7 Small wording

- Two wordings of the same unpaid-customer reason: "Unpaid by the customer" (row action) and "Customer hasn't paid" (checkbox).
- "Select franchise" vs "Select a franchise".
- Settings "Custom" means two different things in the same card (Global/Custom source, and Occurrence → Custom).
- Tooltips "Columns" and "Export CSV" rename the "Customize" and "Export" buttons.
- Money format: "− $250.00" has a space; the guide format is "−$250.00". The separator is "•" in one dialog and "·" everywhere else.
- Demo picker "HO" is jargon next to "Accountant" and "Franchise".

---

## 2. Consistency gaps between roles and screens

### 2.1 Accountant vs HO Bills tables

| | Accountant (BillSheetTable) | HO (PaymentsTable) |
|---|---|---|
| Default columns | Invoices, Customer, Amount, Royalty, Territory, Payout, Bill status, Approval | Payee, Due date, Payout status, Open balance, Payout |
| Payout filter | All bills / Paid bills / Unpaid bills (no Overdue) | All bills / Paid / Unpaid / Overdue |
| Approval filter | Approved bills / Pending bills | Approved / Pending approval |
| Search | "Search bill, invoice or customer" | "Search bill or payee" (can't find invoice numbers) |
| Empty-state action | Clear filters | Show all |
| Status chips | Two chips (Unpaid + Pending/Approved) | One chip (Pending/Due/Overdue/Paid) |

Since HO is meant to be "Accountant plus more", the HO table should be the Accountant table **plus** its extra columns and filters, with the same labels.

### 2.2 Three different table styles

- **FAS:** SheetTable (white header, 24px cells).
- **Reports:** DataTable (grey header, 12px cells, its own pager and sort).
- **Franchise portal:** SignalTable (grey 31px header, 8px cells, 33px rows, vertical rules).

Each also has its own pager. Standardise on SheetTable.

### 2.3 Dates, money and period controls

- The portal shows `06/23/2026` and money without "$". FAS shows `06/23/26` with "$".
- The portal's total row mixes both formats.
- Reports uses a "Last 30 days" menu and CSV-only Export. FAS uses "All dates / All / Today / This month" and Excel export.
- The portal lists oldest first; FAS lists newest first.

### 2.4 Chip tones

Amber means "Pending" in one table and "Due" in another. Unpaid is `warning` in the Reports drawer and `yellow` in FAS. Fix the tones once per state.

### 2.5 Controls styled one by one

- **Buttons:**
  - Cancel and Save in the franchise modal and edit panel are 38px.
  - "Add item" and the popover buttons are 34px.
  - Prev and Next are 34px icon buttons.
  - The spec is 36px for buttons and 32px for icon buttons.
- **Segmented controls** come in three sizes: login (30px items), modal Global/Custom (26px), period (30px). The spec is 28px.
- **Toolbar controls:** the audit log search and PlainFilter are 40px; the spec is 36px.
- **Header controls:** franchise menu, Export, "%" and the date field each have their own hover and weight.
- **Form labels:** login uses 13px ink700; Settings uses 14/500 ink600. Login fields are 46px; the spec is 44px.

---

## 3. UX gaps

### Flows and feedback
- **Approve can't be undone,** and the confirmation never says what approving does (the bill becomes Scheduled for payment in QuickBooks). Add one short line, or Undo on the toast.
- **Bulk select:**
  - "Select all unpaid" also selects approved bills.
  - The only bulk action is Approve.
  - Approve is then disabled with no reason.
  - Fix: select pending bills only, or show "N already approved".
- **The Approve action changes from row to row:** pending rows show ✓, approved rows show 👁 in the same slot. A text "Approve" button exists (`RowTextAction`) but isn't used.
- **Hidden controls:** Prev and Next in the bill panel only appear on header hover, so people may not find them.
- **Repeated figure:** the bill panel shows the Payout figure twice (header and summary strip).
- **No failure paths:** approve, save, delete and export always "succeed".
- **Stat periods:** stat counts follow the selected dates, but Balance, Ending balance, Overdue and Pending are all-time, and nothing says so.
- **Changing period** silently clears the current selection.
- **Reports:**
  - The period isn't written to the URL, and the filters reset on reload.
  - The empty state has no "Clear filters".
  - Drawer rows can't be opened.
  - There's no loading state.
- **Franchise portal:**
  - Excel always exports layout B; PDF exports whichever layout is showing.
  - Filters aren't kept between visits.
  - "Clear filters" always shows, and it doesn't reset dates.
  - There's no Approval column, so owners must open every invoice to find ones needing approval.
- **Franchise menu:** search matches legal name and territory, but the list shows only "FG0001", so the results look random.
- **Settings Roles & permissions** still lists Dashboard, Bills and Payments, which no one can open now.
- **Login:** an empty submit says "The email or password is incorrect." It should say the fields are empty, and mark the email field too.

### Accessibility
- **Not keyboard reachable:**
  - Franchise-portal rows open only on mouse click, with no focus or keyboard.
  - Reports rows and sort headers work the same way.
  - The "+N invoices" pills.
  - The overdue tooltip span.
  - The "Franchise rates" tooltip box.
- **Radio groups** have no arrow-key support: the login picker, Global/Custom and the period segment.
- **Missing labels:** the user-menu trigger has no aria-label or aria-haspopup. Permission matrix dash cells put a label on a plain span, so screen readers skip it. Date group rows are `aria-hidden`, so date grouping is invisible to screen readers.
- **Small target:** the franchise info button is 20×20px, under the 24px minimum.

---

## 4. Visual deviations from the source of truth

| Item | Today | SoT |
|---|---|---|
| Inset panels (Settings forms, Approve dialogs) | radius 12, green fill on the dialogs | radius 8, #F5F5F6 |
| Popovers (date picker, edit popover, franchise info) | radius 12, custom shadows | radius 8, menu shadow |
| Permission matrix header | solid green, 14/600 white, radius 0 | white, 12/500 #5B5B5F, radius 8 |
| Audit log and bill line-item headers | 13/500 ink or 13/400 | 12/500 #5B5B5F |
| `surfaceAlt` #F6F6F8, `sg.tile` #F6F6F6, `sg.line` #E7E7E7 | off-palette | #F5F5F6 / #E6E6E7 |
| Dialog action gap | 4px | 12px |
| Toolbar icon–label gap | 6px | 8px |
| Count chip in filters, "+N" pill | 24px, radius 999 | 22px, radius 16 |
| Input hover border | #D0CFD2 | #AEAEB2 |
| Focus ring (date field) | 3px greenSoft | 4px brand@10% |
| Tab indicator | 2.5px | 2px |
| Bulk action bar radius | 10px | 8px |
| Off-scale spacing | 13px, 22px, 10px gaps (portal) | 2·4·6·8·12·16·20·24·32 |
| Hard-coded colours | Toast, formField, TopBar, BulkActionBar shadows | move to `tokens.ts` |

---

## 5. Suggested order of work

1. **Correctness and safety:** Reports scoping (#1), the Reports numbers (#2), the delete rule (#5), the edit rule (#4), unsaved-changes guards (#6), and gating the rate editor and Run now (#11, #12).
2. **One status model:** a single payout status function and fixed chip tones, used by both tables, the panel, the portal and the exports (#3, §1.3, §2.4).
3. **One vocabulary pass:** apply §1.1 and §1.2 across the app and exports in one go.
4. **Align the HO and Accountant Bills tables** (§2.1), and rework the stats per tab (#15).
5. **Strip helper text** (§1.4) and remove dead or prototype controls (#13, #14).
6. **Visual tokens pass** (§4): shared Button, SegmentedControl, Pager and Table.
