/**
 * Report exports that keep their formatting: Excel (.xlsx, bold headers, money columns, a totals row) and PDF
 * (the browser's print dialog, where "Save as PDF" writes the file).
 */
export type ExportCell = string | number;

/** The company every report is branded with (as on QuickBooks reports). */
export const REPORT_COMPANY = 'Filtergo, LLC';

export type ExportTable = {
  /** Report name, under the company. */
  title: string;
  /** Company, franchise and period, under the title. */
  subtitle: string;
  headers: string[];
  /** Which columns hold money (formatted $#,##0.00 and right-aligned). */
  money: boolean[];
  rows: ExportCell[][];
  /** Totals row; empty cells left blank. */
  totals?: (ExportCell | null)[];
};

const MONEY_FMT = '"$"#,##0.00;[Red]-"$"#,##0.00';

export async function exportXlsx(filename: string, t: ExportTable) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(t.title.slice(0, 31));
  // Branded like a QuickBooks report: company, report name and period centred over the table, then a blank row.
  const width = Math.max(1, t.headers.length);
  const brand = (text: string, size: number, row: number) => {
    ws.mergeCells(row, 1, row, width);
    const c = ws.getCell(row, 1);
    c.value = text;
    c.font = { name: 'Arial', size, bold: true };
    c.alignment = { horizontal: 'center' };
  };
  brand(REPORT_COMPANY, 14, 1);
  brand(t.title, 11, 2);
  brand(t.subtitle, 9, 3);
  ws.addRow([]);
  const head = ws.addRow(t.headers);
  head.font = { name: 'Arial', size: 9, bold: true };
  head.eachCell((c) => {
    c.alignment = { horizontal: 'center', wrapText: true };
    c.border = { bottom: { style: 'thin', color: { argb: 'FF000000' } } };
  });
  for (const r of t.rows) ws.addRow(r).font = { name: 'Arial', size: 9 };
  if (t.totals) {
    const total = ws.addRow(t.totals.map((v) => v ?? ''));
    total.font = { name: 'Arial', size: 9, bold: true };
    total.eachCell((c, col) => {
      if (t.money[col - 1]) c.border = { top: { style: 'thin', color: { argb: 'FF000000' } } };
    });
  }
  t.headers.forEach((h, i) => {
    const col = ws.getColumn(i + 1);
    if (t.money[i]) {
      col.numFmt = MONEY_FMT;
      col.alignment = { horizontal: 'right' };
    }
    const longest = Math.max(h.length, ...t.rows.map((r) => String(r[i] ?? '').length));
    col.width = Math.min(48, Math.max(10, longest + 3));
  });
  // The header row stays in view while scrolling.
  ws.views = [{ state: 'frozen', ySplit: 5 }];
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const money = (n: ExportCell) => (typeof n === 'number' ? n.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) : n);

/** Prints the report from a hidden frame; the print dialog's "Save as PDF" makes the file. */
export function exportPdf(t: ExportTable) {
  const cell = (v: ExportCell | null, i: number, tag: 'td' | 'th') =>
    `<${tag} class="${t.money[i] ? 'num' : ''}">${esc(v === null ? '' : t.money[i] ? money(v) : v)}</${tag}>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t.title)}</title><style>
    @page { size: landscape; margin: 12mm; }
    body { font: 10px/1.4 Inter, -apple-system, sans-serif; color: #262527; }
    .brand { text-align: center; margin-bottom: 14px; } .brand h1 { font-size: 16px; margin: 0; } .brand h2 { font-size: 12px; margin: 2px 0 0; } .brand p { margin: 2px 0 0; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: center; font-weight: 700; border-bottom: 1px solid #000 !important; }
    th, td { padding: 5px 6px; border-bottom: 1px solid #e6e6e7; white-space: nowrap; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    tfoot td { font-weight: 700; border-top: 1px solid #262527; border-bottom: none; }
    thead { display: table-header-group; } tr { break-inside: avoid; }
  </style></head><body>
    <div class="brand"><h1>${esc(REPORT_COMPANY)}</h1><h2>${esc(t.title)}</h2><p>${esc(t.subtitle)}</p></div>
    <table><thead><tr>${t.headers.map((h, i) => cell(h, i, 'th')).join('')}</tr></thead>
    <tbody>${t.rows.map((r) => `<tr>${r.map((v, i) => cell(v, i, 'td')).join('')}</tr>`).join('')}</tbody>
    ${t.totals ? `<tfoot><tr>${t.totals.map((v, i) => cell(v, i, 'td')).join('')}</tr></tfoot>` : ''}
    </table></body></html>`;
  printHtml(html);
}

/** Writes a page into a hidden frame and opens the print dialog on it ("Save as PDF" makes the file). */
function printHtml(html: string, delay = 50) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(html);
  doc.close();
  const w = frame.contentWindow!;
  w.onafterprint = () => frame.remove();
  setTimeout(() => {
    w.focus();
    w.print();
    // Some browsers don't fire afterprint; clear the frame anyway.
    setTimeout(() => frame.isConnected && frame.remove(), 60_000);
  }, delay);
}

/** The app's own styles as text (emotion writes production rules straight into the stylesheet, not the tag). */
function pageStyles(): string {
  return Array.from(document.styleSheets)
    .map((sheet) => {
      try {
        return `<style>${Array.from(sheet.cssRules, (r) => r.cssText).join('\n')}</style>`;
      } catch {
        // A cross-origin sheet (web fonts) can't be read; link it instead.
        return sheet.href ? `<link rel="stylesheet" href="${esc(sheet.href)}">` : '';
      }
    })
    .join('');
}

/** Prints an element as it looks on screen, on its own page; the print dialog's "Save as PDF" makes the file. */
export function exportElementPdf(el: HTMLElement, title: string) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${pageStyles()}<style>
    @page { size: letter; margin: 0; }
    html, body { margin: 0; background: #fff; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  </style></head><body>${el.outerHTML}</body></html>`;
  // A moment longer so the fonts and logo load before the dialog opens.
  printHtml(html, 400);
}

/* ---------- QuickBooks Transaction Report (franchise owner portal) ---------- */

/** One line of the report: an invoice line (A/R paid) or a bill line (a negative payment or fee). */
export type TransactionRow = {
  num: string;
  /** YYYY-MM-DD. */
  date: string;
  type: 'Invoice' | 'Bill';
  name: string;
  description: string;
  amount: number;
  /** Invoices: "Paid" / "Unpaid"; bills leave it blank. */
  arPaid?: string;
};

export type TransactionReport = {
  company: string;
  /** "January-December, 2026". */
  period: string;
  /** One group per franchise vendor (FG-00001), its rows in date order. */
  groups: { code: string; rows: TransactionRow[] }[];
};

const QBO_DATE = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
};

/**
 * The QuickBooks Transaction Report, cell for cell: company, report name and period centred on top; a blank row; the
 * bold headers (Num … A/R paid) over column B on, underlined; each vendor code on its own row in column A, then its
 * lines with a running balance; "Total for FG-00001" with the amount total; and "TOTAL" at the end.
 */
export async function exportTransactionReport(filename: string, r: TransactionReport) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Transaction Report');
  const font = { name: 'Arial', size: 9 };
  ws.columns = [{ width: 24 }, { width: 18 }, { width: 14 }, { width: 14 }, { width: 38 }, { width: 58 }, { width: 16 }, { width: 16 }, { width: 9 }];
  const header = (text: string, size: number, row: number) => {
    ws.mergeCells(row, 1, row, 9);
    const c = ws.getCell(row, 1);
    c.value = text;
    c.font = { name: 'Arial', size, bold: true };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  };
  header(r.company, 14, 1);
  header('Transaction Report', 11, 2);
  header(r.period, 9, 3);
  ws.addRow([]);
  const heads = ws.addRow(['', 'Num', 'Transaction date', 'Transaction type', 'Name', 'Description', 'Amount', 'Balance', 'A/R paid']);
  heads.eachCell((c, col) => {
    c.font = { ...font, bold: true };
    c.alignment = { horizontal: 'center', vertical: 'bottom', wrapText: true };
    if (col > 1) c.border = { bottom: { style: 'thin', color: { argb: 'FF000000' } } };
  });
  const money = '#,##0.00;-#,##0.00';
  let grand = 0;
  for (const g of r.groups) {
    ws.addRow([g.code]).getCell(1).font = font;
    let balance = 0;
    for (const t of g.rows) {
      balance = Math.round((balance + t.amount) * 100) / 100;
      const row = ws.addRow(['', t.num, QBO_DATE(t.date), t.type, t.name, t.description, t.amount, balance, t.arPaid ?? '']);
      row.eachCell({ includeEmpty: true }, (c) => (c.font = font));
      row.getCell(7).numFmt = money;
      row.getCell(8).numFmt = money;
    }
    const total = ws.addRow([`Total for ${g.code}`, '', '', '', '', '', balance]);
    total.getCell(1).font = { ...font, bold: true };
    total.getCell(7).font = { ...font, bold: true };
    total.getCell(7).numFmt = '"$"#,##0.00;-"$"#,##0.00';
    total.getCell(7).border = { top: { style: 'thin', color: { argb: 'FF000000' } } };
    grand += balance;
  }
  const end = ws.addRow(['TOTAL', '', '', '', '', '', Math.round(grand * 100) / 100]);
  end.getCell(1).font = { ...font, bold: true };
  end.getCell(7).font = { ...font, bold: true };
  end.getCell(7).numFmt = '"$"#,##0.00;-"$"#,##0.00';
  end.getCell(7).border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'double', color: { argb: 'FF000000' } } };
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
