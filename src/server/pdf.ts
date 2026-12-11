import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";

// A small writer for the PDF documents the application produces (quotes,
// invoices, statements, the annual report). It lays out text top to bottom on
// A4 pages, wraps lines, breaks pages, and draws tables and bar charts. The
// standard Helvetica fonts cover French and English; characters they cannot
// draw are replaced (see `safe`).

export const A4 = { width: 595.28, height: 841.89 };

const hex = (value: string): RGB => {
  const n = Number.parseInt(value.replace("#", ""), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

// The palette of the printed documents: the brand navy and blue, inks and
// rules, and the categorical colours of the charts (validated for colour
// vision deficiencies in the dashboard work: blue, teal, orange).
export const INK = {
  navy: hex("#0B2545"),
  blue: hex("#1E5FD9"),
  text: hex("#1B2430"),
  muted: hex("#5B6675"),
  rule: hex("#D9DEE5"),
  zebra: hex("#F4F6F9"),
  band: hex("#EAF1FC"),
  white: rgb(1, 1, 1),
  good: hex("#1F7A4D"),
  bad: hex("#B42318"),
  series: [hex("#0171E3"), hex("#08A3A3"), hex("#EB6E00")],
};

// WinAnsi (the standard fonts' encoding) has no narrow no-break space, arrows
// or most symbols; numbers formatted by Intl use them.
const REPLACE: Record<string, string> = { " ": " ", " ": " ", " ": " ", "→": "->", "←": "<-", "≤": "<=", "≥": ">=", "−": "-" };
export const safe = (value: string) =>
  value.replace(/[   →←≤≥−]/g, (c) => REPLACE[c]).replace(/[^\x20-\x7e -ÿ–—‘’“”•…€Œœ\n]/g, "?");

export type Align = "left" | "right" | "center";
export type Column = { label: string; width: number; align?: Align };
type TextOptions = { size?: number; bold?: boolean; color?: RGB; x?: number; width?: number; align?: Align; gap?: number };

export class PdfWriter {
  readonly margin = 44;
  page!: PDFPage;
  y = 0;
  private constructor(
    readonly doc: PDFDocument,
    readonly font: PDFFont,
    readonly bold: PDFFont,
    private readonly onPage: (pdf: PdfWriter, first: boolean) => void,
  ) {}

  static async create(meta: { title: string; author: string; onPage?: (pdf: PdfWriter, first: boolean) => void }) {
    const doc = await PDFDocument.create();
    doc.setTitle(safe(meta.title));
    doc.setAuthor(safe(meta.author));
    doc.setCreator("Sky Tech Lifts");
    const writer = new PdfWriter(doc, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold), meta.onPage ?? (() => {}));
    writer.addPage();
    return writer;
  }

  get left() {
    return this.margin;
  }
  get right() {
    return A4.width - this.margin;
  }
  get contentWidth() {
    return A4.width - 2 * this.margin;
  }
  get bottom() {
    return this.margin + 28;
  }

  addPage() {
    const first = this.doc.getPageCount() === 0;
    this.page = this.doc.addPage([A4.width, A4.height]);
    this.y = A4.height - this.margin;
    this.onPage(this, first);
  }

  // Starts a new page when less than `height` is left.
  ensure(height: number) {
    if (this.y - height < this.bottom) this.addPage();
  }

  space(height: number) {
    this.y -= height;
  }

  width(value: string, size: number, bold = false) {
    return (bold ? this.bold : this.font).widthOfTextAtSize(safe(value), size);
  }

  // Splits text into lines that fit `width`, keeping the author's line breaks.
  wrap(value: string, size: number, width: number, bold = false): string[] {
    const font = bold ? this.bold : this.font;
    const lines: string[] = [];
    for (const paragraph of safe(value).split("\n")) {
      let line = "";
      for (const word of paragraph.split(/ +/)) {
        const tryLine = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(tryLine, size) <= width) {
          line = tryLine;
          continue;
        }
        if (line) lines.push(line);
        // A word longer than the line is cut.
        let rest = word;
        while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
          let cut = rest.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > width) cut -= 1;
          lines.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
        line = rest;
      }
      lines.push(line);
    }
    return lines;
  }

  // Draws one line at a fixed place, without moving the cursor.
  at(value: string, x: number, y: number, options: TextOptions = {}) {
    const size = options.size ?? 9.5;
    const font = options.bold ? this.bold : this.font;
    const text = safe(value);
    const w = font.widthOfTextAtSize(text, size);
    const box = options.width ?? 0;
    const left = options.align === "right" ? x + box - w : options.align === "center" ? x + (box - w) / 2 : x;
    this.page.drawText(text, { x: left, y, size, font, color: options.color ?? INK.text });
  }

  // Writes wrapped text at the cursor and moves it down.
  text(value: string, options: TextOptions = {}) {
    const size = options.size ?? 9.5;
    const leading = size * 1.35 + (options.gap ?? 0);
    const x = options.x ?? this.left;
    const width = options.width ?? this.right - x;
    for (const line of this.wrap(value, size, width, options.bold)) {
      this.ensure(leading);
      this.y -= leading;
      this.at(line, x, this.y + size * 0.3, { ...options, x, width });
    }
  }

  rule(color = INK.rule, thickness = 0.75) {
    this.page.drawLine({ start: { x: this.left, y: this.y }, end: { x: this.right, y: this.y }, thickness, color });
  }

  rect(x: number, y: number, width: number, height: number, color: RGB) {
    this.page.drawRectangle({ x, y, width, height, color });
  }

  // A section title with a short accent bar.
  heading(value: string, size = 13) {
    this.ensure(size * 3 + 40);
    this.space(size * 1.2);
    this.rect(this.left, this.y - size * 1.15, 3, size * 0.9, INK.blue);
    this.text(value, { size, bold: true, color: INK.navy, x: this.left + 10 });
    this.space(6);
  }

  // A table: a header band, rows with alternate shading, wrapped cells, and
  // the header repeated on each new page. Widths are fractions of the line.
  table(columns: Column[], rows: string[][], options: { size?: number; total?: string[] } = {}) {
    const size = options.size ?? 8.8;
    const pad = 5;
    const widths = columns.map((column) => column.width * this.contentWidth);
    const xs = widths.map((_, i) => this.left + widths.slice(0, i).reduce((a, b) => a + b, 0));
    const leading = size * 1.3;
    const header = () => {
      const height = leading + pad * 2;
      this.ensure(height + leading * 2);
      this.rect(this.left, this.y - height, this.contentWidth, height, INK.navy);
      columns.forEach((column, i) =>
        this.at(column.label, xs[i] + pad, this.y - pad - size, { size: size - 0.3, bold: true, color: INK.white, width: widths[i] - pad * 2, align: column.align }),
      );
      this.y -= height;
    };
    header();
    const draw = (row: string[], index: number, bold = false) => {
      const cells = row.map((cell, i) => this.wrap(cell ?? "", size, widths[i] - pad * 2, bold));
      const height = Math.max(...cells.map((lines) => lines.length)) * leading + pad * 2;
      if (this.y - height < this.bottom) {
        this.addPage();
        header();
      }
      if (bold) this.rect(this.left, this.y - height, this.contentWidth, height, INK.band);
      else if (index % 2 === 1) this.rect(this.left, this.y - height, this.contentWidth, height, INK.zebra);
      cells.forEach((lines, i) =>
        lines.forEach((line, n) =>
          this.at(line, xs[i] + pad, this.y - pad - size - n * leading, { size, bold, width: widths[i] - pad * 2, align: columns[i].align }),
        ),
      );
      this.y -= height;
    };
    rows.forEach((row, index) => draw(row, index));
    if (options.total) draw(options.total, 0, true);
    this.page.drawLine({ start: { x: this.left, y: this.y }, end: { x: this.right, y: this.y }, thickness: 0.75, color: INK.rule });
  }

  // Figures side by side, each in a tinted box: a label and a large value.
  tiles(items: { label: string; value: string; note?: string }[]) {
    const gap = 8;
    const height = 58;
    this.ensure(height + 10);
    const width = (this.contentWidth - gap * (items.length - 1)) / items.length;
    items.forEach((item, i) => {
      const x = this.left + i * (width + gap);
      this.rect(x, this.y - height, width, height, INK.band);
      this.rect(x, this.y - height, 3, height, INK.blue);
      this.at(item.label, x + 11, this.y - 17, { size: 8, color: INK.muted, bold: true });
      // The figure is as large as fits its box.
      let size = 14;
      while (size > 8 && this.width(item.value, size, true) > width - 20) size -= 0.5;
      this.at(item.value, x + 11, this.y - 36, { size, bold: true, color: INK.navy });
      if (item.note) this.at(item.note, x + 11, this.y - 50, { size: 7.5, color: INK.muted });
    });
    this.y -= height + 10;
  }

  // Grouped vertical bars on one scale, with a legend, light gridlines and
  // the month (or other) labels underneath.
  barChart(input: { labels: string[]; series: { name: string; values: number[] }[]; height?: number; format: (value: number) => string; integer?: boolean }) {
    const height = input.height ?? 170;
    this.ensure(height + 50);
    // Legend.
    let lx = this.left;
    input.series.forEach((series, i) => {
      this.rect(lx, this.y - 9, 9, 9, INK.series[i % INK.series.length]);
      this.at(series.name, lx + 13, this.y - 8.5, { size: 8.5, color: INK.text });
      lx += 13 + this.width(series.name, 8.5) + 16;
    });
    this.y -= 22;
    const max = Math.max(1, ...input.series.flatMap((series) => series.values));
    // Counts are whole: the scale never shows 0.5.
    const step = input.integer ? Math.max(1, Math.ceil(niceStep(max / 4))) : niceStep(max / 4);
    const top = Math.ceil(max / step) * step;
    const axisWidth = 58;
    const plotX = this.left + axisWidth;
    const plotWidth = this.contentWidth - axisWidth;
    const base = this.y - height;
    for (let v = 0; v <= top + 1e-9; v += step) {
      const y = base + (v / top) * height;
      this.page.drawLine({ start: { x: plotX, y }, end: { x: this.right, y }, thickness: v === 0 ? 0.9 : 0.4, color: v === 0 ? INK.muted : INK.rule });
      this.at(input.format(v), this.left, y - 3, { size: 7.5, color: INK.muted, width: axisWidth - 6, align: "right" });
    }
    const slot = plotWidth / input.labels.length;
    const groupWidth = slot * 0.72;
    const barWidth = groupWidth / input.series.length;
    input.labels.forEach((label, i) => {
      const gx = plotX + i * slot + (slot - groupWidth) / 2;
      input.series.forEach((series, s) => {
        const value = series.values[i] ?? 0;
        const h = (value / top) * height;
        if (h > 0) this.rect(gx + s * barWidth + 0.6, base, barWidth - 1.2, h, INK.series[s % INK.series.length]);
      });
      this.at(label, plotX + i * slot, base - 12, { size: 7.5, color: INK.muted, width: slot, align: "center" });
    });
    this.y = base - 22;
  }

  // Horizontal bars, one per row, for rankings (types sold, faults).
  rankBars(rows: { label: string; value: number; display: string }[], color = INK.series[0]) {
    const max = Math.max(1, ...rows.map((row) => row.value));
    const labelWidth = this.contentWidth * 0.38;
    const valueWidth = 60;
    const barSpace = this.contentWidth - labelWidth - valueWidth - 12;
    for (const row of rows) {
      this.ensure(20);
      const y = this.y - 14;
      const label = this.wrap(row.label, 8.8, labelWidth - 6)[0];
      this.at(label, this.left, y + 2, { size: 8.8 });
      this.rect(this.left + labelWidth, y, this.contentWidth - labelWidth - valueWidth - 12, 10, INK.zebra);
      this.rect(this.left + labelWidth, y, Math.max(2, (row.value / max) * barSpace), 10, color);
      this.at(row.display, this.right - valueWidth, y + 2, { size: 8.8, bold: true, width: valueWidth, align: "right" });
      this.y -= 19;
    }
  }

  // Writes the page numbers and returns the file.
  async finish(footer: (page: number, pages: number) => string) {
    const pages = this.doc.getPages();
    pages.forEach((page, i) => {
      page.drawLine({ start: { x: this.left, y: this.margin + 12 }, end: { x: this.right, y: this.margin + 12 }, thickness: 0.5, color: INK.rule });
      const text = safe(footer(i + 1, pages.length));
      const size = 7.5;
      page.drawText(text, { x: this.left, y: this.margin, size, font: this.font, color: INK.muted });
      const number = `${i + 1} / ${pages.length}`;
      page.drawText(number, { x: this.right - this.font.widthOfTextAtSize(number, size), y: this.margin, size, font: this.font, color: INK.muted });
    });
    return this.doc.save();
  }
}

function niceStep(raw: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9)));
  const n = raw / power;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * power;
}

// A PDF as an HTTP answer: shown in the browser, or downloaded with `download`.
export function pdfResponse(bytes: Uint8Array, filename: string, download = false) {
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
