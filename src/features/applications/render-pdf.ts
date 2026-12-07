// ---------------------------------------------------------------------------
// PDF export for generated documents
// ---------------------------------------------------------------------------
// Renders a stored CV or cover letter (the Markdown subset parsed by
// document-markdown.ts) to an A4 PDF with a selectable text layer, using
// pdf-lib: pure JavaScript, no native dependencies, no LibreOffice, so it runs
// in a Vercel function.
//
// Layout: 19 mm margins, 10.5 pt Helvetica body, bold headings in one restrained
// accent colour, word wrap, hanging-indent bullets, pagination (a heading is
// never left alone at the bottom of a page) and page numbers on multi-page
// documents. A cover letter of normal length (<= 400 words) fits on one page.
//
// Fonts: the PDF standard fonts only encode WinAnsi (Latin-1 plus typographic
// quotes, dashes, bullet, euro). Swedish å ä ö and most Western European
// letters are kept as is; anything else is transliterated (Ł -> L, ź -> z,
// → -> ->) or dropped (emoji), never thrown on.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

import { parseDocumentMarkdown, type DocBlock, type InlineRun } from "./document-markdown";

const PT_PER_MM = 72 / 25.4;
const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 19 * PT_PER_MM;
const CONTENT_WIDTH = PAGE_WIDTH - 2 * MARGIN;
const FOOTER_SIZE = 8;

const BODY_SIZE = 10.5;
const LINE_HEIGHT = 1.38;
const PARAGRAPH_GAP = BODY_SIZE * 0.75;
const BULLET_INDENT = 12;

const HEADING_STYLE: Record<1 | 2 | 3, { size: number; before: number; after: number }> = {
  1: { size: 18, before: 0, after: 6 },
  2: { size: 12, before: 12, after: 5 },
  3: { size: 10.5, before: 8, after: 2 },
};

const TEXT_COLOR = rgb(0.1, 0.1, 0.1);
const ACCENT_COLOR = rgb(0.12, 0.2, 0.36); // muted navy
const RULE_COLOR = rgb(0.8, 0.83, 0.87);
const MUTED_COLOR = rgb(0.42, 0.45, 0.5);

/** Characters WinAnsi lacks, with a readable stand-in. */
const TRANSLITERATIONS: Record<string, string> = {
  "Ł": "L",
  "ł": "l",
  "Đ": "D",
  "đ": "d",
  "Ħ": "H",
  "ħ": "h",
  "ı": "i",
  "→": "->",
  "←": "<-",
  "⇒": "=>",
  "≤": "<=",
  "≥": ">=",
  "≠": "!=",
  "−": "-",
  "‐": "-",
  "‑": "-",
  "‒": "-",
  "√": "v",
  "✓": "v",
  "✔": "v",
  "★": "*",
  " ": " ",
  " ": " ",
  " ": " ",
  " ": " ",
  " ": " ",
  "\t": " ",
};

/** Make text encodable by a standard font, keeping every character it can. */
export function sanitizeForFont(text: string, supported: ReadonlySet<number>): string {
  let out = "";
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (supported.has(code)) {
      out += char;
      continue;
    }
    const mapped = TRANSLITERATIONS[char];
    if (mapped !== undefined) {
      out += [...mapped].filter((c) => supported.has(c.codePointAt(0)!)).join("");
      continue;
    }
    // Strip diacritics the font cannot draw (ź -> z, ő -> o); drop the rest.
    out += [...char.normalize("NFKD")]
      .filter((c) => !/\p{M}/u.test(c) && supported.has(c.codePointAt(0)!))
      .join("");
  }
  return out;
}

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  supported: ReadonlySet<number>;
}

interface Token {
  text: string;
  bold: boolean;
  space: boolean;
}

interface LaidLine {
  tokens: Token[];
}

function fontFor(fonts: Fonts, bold: boolean): PDFFont {
  return bold ? fonts.bold : fonts.regular;
}

function tokenize(runs: InlineRun[], fonts: Fonts): Token[] {
  const tokens: Token[] = [];
  for (const run of runs) {
    const text = sanitizeForFont(run.text, fonts.supported);
    for (const part of text.split(/(\s+)/)) {
      if (!part) continue;
      tokens.push({ text: /^\s+$/.test(part) ? " " : part, bold: run.bold, space: /^\s+$/.test(part) });
    }
  }
  return tokens;
}

function widthOf(token: Token, fonts: Fonts, size: number): number {
  return fontFor(fonts, token.bold).widthOfTextAtSize(token.text, size);
}

/** Split a word wider than the line into pieces that fit. */
function breakLongWord(token: Token, fonts: Fonts, size: number, maxWidth: number): Token[] {
  const pieces: Token[] = [];
  let current = "";
  for (const char of token.text) {
    const candidate = current + char;
    if (current && fontFor(fonts, token.bold).widthOfTextAtSize(candidate, size) > maxWidth) {
      pieces.push({ ...token, text: current });
      current = char;
    } else {
      current = candidate;
    }
  }
  if (current) pieces.push({ ...token, text: current });
  return pieces;
}

/** Greedy word wrap of inline runs into lines no wider than `maxWidth`. */
export function wrapRuns(runs: InlineRun[], fonts: Fonts, size: number, maxWidth: number): LaidLine[] {
  const lines: LaidLine[] = [];
  let current: Token[] = [];
  let width = 0;
  const flush = () => {
    while (current.length && current[current.length - 1]!.space) current.pop();
    if (current.length) lines.push({ tokens: current });
    current = [];
    width = 0;
  };
  for (const token of tokenize(runs, fonts)) {
    if (token.space) {
      if (current.length) {
        current.push(token);
        width += widthOf(token, fonts, size);
      }
      continue;
    }
    const tokenWidth = widthOf(token, fonts, size);
    if (width + tokenWidth <= maxWidth) {
      current.push(token);
      width += tokenWidth;
      continue;
    }
    flush();
    for (const piece of tokenWidth > maxWidth ? breakLongWord(token, fonts, size, maxWidth) : [token]) {
      const pieceWidth = widthOf(piece, fonts, size);
      if (current.length && width + pieceWidth > maxWidth) flush();
      current.push(piece);
      width += pieceWidth;
    }
  }
  flush();
  return lines;
}

class Cursor {
  page: PDFPage;
  y: number;
  readonly pages: PDFPage[] = [];

  constructor(private readonly doc: PDFDocument) {
    this.page = this.addPage();
    this.y = PAGE_HEIGHT - MARGIN;
  }

  private addPage(): PDFPage {
    const page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.pages.push(page);
    return page;
  }

  /** Start a new page when fewer than `needed` points remain. */
  ensure(needed: number): void {
    if (this.y - needed < MARGIN) {
      this.page = this.addPage();
      this.y = PAGE_HEIGHT - MARGIN;
    }
  }

  atTop(): boolean {
    return this.y >= PAGE_HEIGHT - MARGIN - 0.01;
  }
}

/** Draw one wrapped line, merging adjacent tokens of the same weight. */
function drawLine(cursor: Cursor, line: LaidLine, x: number, size: number, fonts: Fonts, color = TEXT_COLOR): void {
  const baseline = cursor.y - size;
  let offset = x;
  let segment = "";
  let segmentBold = line.tokens[0]?.bold ?? false;
  const emit = () => {
    if (!segment) return;
    const font = fontFor(fonts, segmentBold);
    cursor.page.drawText(segment, { x: offset, y: baseline, size, font, color });
    offset += font.widthOfTextAtSize(segment, size);
    segment = "";
  };
  for (const token of line.tokens) {
    if (token.bold !== segmentBold) {
      emit();
      segmentBold = token.bold;
    }
    segment += token.text;
  }
  emit();
  cursor.y -= size * LINE_HEIGHT;
}

function drawHeading(cursor: Cursor, block: Extract<DocBlock, { type: "heading" }>, fonts: Fonts): void {
  const style = HEADING_STYLE[block.level];
  const runs = block.runs.map((run) => ({ ...run, bold: true }));
  const lines = wrapRuns(runs, fonts, style.size, CONTENT_WIDTH);
  const lineAdvance = style.size * LINE_HEIGHT;
  // Keep the heading with at least two lines of what follows it.
  const before = cursor.atTop() ? 0 : style.before;
  cursor.ensure(before + lines.length * lineAdvance + style.after + 2 * BODY_SIZE * LINE_HEIGHT);
  if (!cursor.atTop()) cursor.y -= before;
  for (const line of lines) drawLine(cursor, line, MARGIN, style.size, fonts, ACCENT_COLOR);
  if (block.level === 2) {
    const ruleY = cursor.y + style.size * (LINE_HEIGHT - 1) - 1.5;
    cursor.page.drawLine({
      start: { x: MARGIN, y: ruleY },
      end: { x: PAGE_WIDTH - MARGIN, y: ruleY },
      thickness: 0.6,
      color: RULE_COLOR,
    });
  }
  cursor.y -= style.after;
}

function drawBody(cursor: Cursor, block: Extract<DocBlock, { type: "line" | "bullet" }>, fonts: Fonts): void {
  const indent = block.type === "bullet" ? BULLET_INDENT : 0;
  const lines = wrapRuns(block.runs, fonts, BODY_SIZE, CONTENT_WIDTH - indent);
  const lineAdvance = BODY_SIZE * LINE_HEIGHT;
  if (block.gapBefore && !cursor.atTop()) {
    cursor.y -= PARAGRAPH_GAP;
  }
  lines.forEach((line, index) => {
    cursor.ensure(lineAdvance);
    if (index === 0 && block.type === "bullet") {
      cursor.page.drawText("•", { x: MARGIN + 2, y: cursor.y - BODY_SIZE, size: BODY_SIZE, font: fonts.regular, color: TEXT_COLOR });
    }
    drawLine(cursor, line, MARGIN + indent, BODY_SIZE, fonts);
  });
}

export interface RenderPdfOptions {
  /** PDF document title (metadata). */
  title: string;
  /** PDF author (metadata), e.g. the signed-in user's name. */
  author?: string | null;
  /** Creation date (metadata); defaults to now. */
  now?: Date;
}

export interface RenderedPdf {
  bytes: Uint8Array;
  pageCount: number;
}

/** Render a stored Markdown document to PDF bytes. */
export async function renderDocumentPdf(markdown: string, options: RenderPdfOptions): Promise<RenderedPdf> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const boldCharacters = new Set(bold.getCharacterSet());
  const supported = new Set(regular.getCharacterSet().filter((code) => boldCharacters.has(code)));
  const fonts: Fonts = { regular, bold, supported };

  const now = options.now ?? new Date();
  doc.setTitle(sanitizeForFont(options.title, supported) || "Document");
  if (options.author?.trim()) doc.setAuthor(options.author.trim());
  doc.setCreator("Lagomium Job Agent");
  doc.setProducer("Lagomium Job Agent (pdf-lib)");
  doc.setCreationDate(now);
  doc.setModificationDate(now);

  const cursor = new Cursor(doc);
  for (const block of parseDocumentMarkdown(markdown)) {
    if (block.type === "heading") drawHeading(cursor, block, fonts);
    else drawBody(cursor, block, fonts);
  }

  const total = cursor.pages.length;
  if (total > 1) {
    cursor.pages.forEach((page, index) => {
      const label = `Page ${index + 1} of ${total}`;
      const width = regular.widthOfTextAtSize(label, FOOTER_SIZE);
      page.drawText(label, {
        x: PAGE_WIDTH - MARGIN - width,
        y: MARGIN / 2,
        size: FOOTER_SIZE,
        font: regular,
        color: MUTED_COLOR,
      });
    });
  }

  return { bytes: await doc.save(), pageCount: total };
}
