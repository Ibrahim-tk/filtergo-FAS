# FAS Copy Guide

This guide sets the words the FAS UI uses. It follows the language of payout and marketplace platforms (Stripe, Shopify, Uber, DoorDash, Etsy), and QuickBooks for accounting records. People already know these words from apps they use every day, so the UI should read the same way.

---

## 1. Principles

1. **Name the amount, not the person.** Write "Payout", not "Franchisee share" or "Franchise".
2. **Use the industry word over a descriptive phrase.** Write "Payout", not "Payment to franchise", and "Fees", not "Royalty & territory collected".
3. **Use one word per concept, everywhere.** The same amount never gets two names across tables, panels, stats and exports.
4. **Write statuses as states, not instructions.** Use "Pending", "Paid" and "Failed", not "Needs syncing" or "Waiting to be paid".
5. **Start actions with a short verb.** "Create bill", "Approve", "Sync now", "Export".
6. **Keep QuickBooks words for QuickBooks records.** Bill, Vendor, Terms, Memo, Due date and Account stay as QuickBooks names them, because accountants cross-check against it.
7. **Leave out helper text.** Use no descriptions, subtitles or status sentences unless a screen cannot be understood without them.

---

## 2. The money words

These come from how Stripe and Shopify describe a payout: gross, then fees, then net, then payout.

| Concept | Use | Don't use |
|---|---|---|
| What the customer was charged (invoice total incl. tax) | **Gross** (in a breakdown) / **Amount** (in a table column) | Invoice total, Total charged |
| Royalty kept by Home Office | **Royalty** | Royalty fee, Royalty income (outside account lines) |
| Territory fee kept by Home Office | **Territory fee** | Territory, Territory note (outside account lines) |
| Royalty + territory + service together | **Fees** | Royalty & fees, Royalty & territory collected |
| What the franchisee receives | **Payout** | Franchise, Franchisee share, Payable, Net payable, Payable to franchise, Payment to franchise |
| Gross minus fees, in a breakdown | **Net** | Net payable |
| Still owed by the customer | **Balance** / **Open balance** | Open receivables, Balance due |
| Bill check: invoice total minus clearing lines | **Ending balance** (QuickBooks term, keep it) | — |

**Breakdown order (panels, exports):**

```
Gross        $1,000.00
Royalty       −$250.00
Territory fee  −$50.00
─────────────────────
Payout         $700.00
```

---

## 3. Records

| Record | Use | Notes |
|---|---|---|
| Customer invoice | **Invoice** | |
| QuickBooks vendor bill paying a franchisee | **Bill** | Use "Payout" for the money and "Bill" for the QuickBooks record. |
| The franchise business (FG0001) | **Franchise** | For the picker, Settings → Franchises and the report title. |
| The owner of a franchise | **Franchisee** or **Owner** | Only in people contexts, such as roles, "Approved by" and the portal. Never as a column of amounts. |
| The end customer (company) | **Customer** | |
| The QuickBooks payee | **Vendor** | |

---

## 4. Column headers

Use the short form. Use the `#` suffix for every ID column.

| Column | Use | Replace |
|---|---|---|
| Invoice number | **Invoice #** | Invoice |
| Bill number | **Bill #** | Bill no., Reference no. |
| Invoice date | **Date** (when the table is invoices only) / **Invoice date** (when mixed) | |
| Customer | **Customer** | |
| Gross amount | **Amount** | |
| Royalty | **Royalty** | |
| Franchisee's money | **Payout** | Franchise, Payable, Net payable |
| Payment from customer | **Payment** (Paid / Unpaid) | Invoice status, Payment status |
| Bill created? | **Billing** (Billed / Unbilled) | Billing status, Bill status |
| Bill paid out? | **Payout status** | Payment status (on bills) |
| Owner confirmed the work | **Approval** | Validation |
| Payout date | **Paid on** | Pay date (when it means the same) |

---

## 5. Statuses

Stripe and Shopify each use a small, fixed set of payout statuses. FAS follows the same pattern, with one set per record.

**Invoice: payment**
| Use | Meaning |
|---|---|
| **Paid** | Customer paid. |
| **Unpaid** | Customer hasn't paid. |
| **Overdue** | Unpaid and past its due date. |

**Invoice: billing**
| Use | Meaning |
|---|---|
| **Unbilled** | No bill yet. Can be billed once paid. |
| **Billed** | It is on a bill. |
| **Partly billed** | It is on an installment plan and not every part has been billed. |

**Invoice: approval (portal)**
| Use | Replace |
|---|---|
| **Approved** | — |
| **Needs approval** | Needs review |

**Bill: QuickBooks sync**
| Use | Replace |
|---|---|
| **Pending** | Awaiting sync |
| **Synced** | — |
| **Failed** | — |

**Bill: payout** (mirrors Stripe and Shopify payout states)
| Use | Replace | Meaning |
|---|---|---|
| **Pending** | Awaiting approval, Pending approval | Not approved for payout yet. |
| **Scheduled** | Ready to pay, Approved (as a payout state) | Approved, waiting for its pay date. |
| **Paid** | Paid out | The franchisee has received the money. |
| **Overdue** | — | Past due and not paid. |

---

## 6. Actions

| Use | Replace |
|---|---|
| **Create bill** | Process bill, Process into bill |
| **Mark as paid** | — |
| **Approve** | — |
| **View bill** | Open bill |
| **Sync now** | — |
| **Retry** | Resync |
| **Run now** | — |
| **Export** → Excel / PDF / CSV | — |
| **Customize** | — |
| **Clear filters** | — |
| **Delete bill** | — |

Confirmations name the action and the count, for example: "Create 3 bills?" with the buttons "Create bills" and "Cancel".

Toasts state what happened in the past tense: "3 bills created", "Invoice approved", "12 bills synced".

---

## 7. Stats and page headings

**Home Office (FAS):** Gross · Fees · Payouts · Unbilled

**Franchisee portal:**
| Use | Replace |
|---|---|
| **Paid invoices** | — |
| **Unpaid invoices** | — |
| **Upcoming payout** (paid, not yet received) or **Payouts** (for a period) | Net receivables |

**Headings:**
| Use | Replace |
|---|---|
| **Transactions** | FAS Transaction report |
| **Bills** | — |
| **Payouts** | — |
| **Settings** | — |

Do not put the product name inside a page title.

---

## 8. Formats

| Item | Format |
|---|---|
| Money | `$1,234.56`. Deductions in a breakdown get a minus sign: `−$250.00`. |
| Dates in tables | `12/07/26` |
| Dates in text and group rows | `Dec 7, 2026`. Within the last week: `Sunday, Dec 6, 2026`. Plus `Today` and `Yesterday`. |
| Rates | `25%`. A flat amount: `$25 per invoice`. |
| IDs | As QuickBooks shows them: `US_740043`, `FG-00012-008`, `FG0001`. |
| Capitalization | Sentence case everywhere ("Create bill", not "Create Bill"). |
| Counts | "1 bill" / "3 bills"; "No bills yet" for an empty list. |

---

## 9. Where FAS uses several names today

These are the places where one amount or state has more than one label. Use this list as the checklist when the copy is updated.

| Concept | Labels in the app today | Becomes |
|---|---|---|
| Franchisee's money | Franchise, Payable, Net payable, Payable to franchise, Payment to franchise, Bill amount | **Payout** |
| Fees kept | Royalty & fees, Royalty & territory collected, Fees | **Fees** |
| Customer still owes | Open receivables, Open balance, Balance due, Balance | **Balance** |
| Bill ID | Bill #, Bill no., Reference no. | **Bill #** |
| Invoice ID | Invoice #, Invoice | **Invoice #** |
| Bill created | Billing status, Bill status | **Billing** |
| Bill waiting for payout | Pending, Pending approval, Awaiting approval, Ready to pay | **Pending** / **Scheduled** |
| Owner check | Validation, Needs review | **Approval**, **Needs approval** |
| Making a bill | Process bill, Process into bill, Create bill | **Create bill** |
| Portal stat | Net receivables | **Upcoming payout** |

**Keep as-is (QuickBooks terms):** Vendor, Terms, Memo, Due date, Account, Category, Ending balance, and the account-line descriptions in the bill import file.
