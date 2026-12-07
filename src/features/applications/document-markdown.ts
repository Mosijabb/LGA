// ---------------------------------------------------------------------------
// Document markdown model (pure)
// ---------------------------------------------------------------------------
// Generated CVs and cover letters are stored as a small Markdown subset:
// `#`/`##`/`###` headings, `- ` bullets, plain lines and `**bold**` spans.
// This module parses that subset once so the PDF renderer and the document
// validator see exactly the same text: the validator checks what the reader of
// the exported PDF will read, not the raw Markdown.
//
// Single line breaks are kept (the app's preview shows them, and letters rely
// on them for signature blocks); a blank line starts a new paragraph.

export interface InlineRun {
  text: string;
  bold: boolean;
}

export type DocBlock =
  | { type: "heading"; level: 1 | 2 | 3; runs: InlineRun[] }
  | { type: "line"; runs: InlineRun[]; gapBefore: boolean }
  | { type: "bullet"; runs: InlineRun[]; gapBefore: boolean };

const HEADING = /^(#{1,3})\s+(.*)$/;
const BULLET = /^\s*(?:[-*•])\s+(.*)$/;

/** Split `**bold**` spans into runs. An unmatched `**` stays literal text. */
export function parseInline(text: string): InlineRun[] {
  const runs: InlineRun[] = [];
  const pattern = /\*\*(.+?)\*\*/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) runs.push({ text: text.slice(last, index), bold: false });
    runs.push({ text: match[1] ?? "", bold: true });
    last = index + match[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), bold: false });
  return runs.filter((run) => run.text.length > 0);
}

/** Parse the stored Markdown subset into renderable blocks. */
export function parseDocumentMarkdown(markdown: string): DocBlock[] {
  const blocks: DocBlock[] = [];
  let pendingGap = false;
  for (const rawLine of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      // Headings carry their own spacing, so a blank line after one adds none.
      const previous = blocks[blocks.length - 1];
      pendingGap = previous !== undefined && previous.type !== "heading";
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      const level = Math.min(3, heading[1]!.length) as 1 | 2 | 3;
      blocks.push({ type: "heading", level, runs: parseInline(heading[2]!.trim()) });
      pendingGap = false;
      continue;
    }
    const bullet = BULLET.exec(line);
    if (bullet) {
      blocks.push({ type: "bullet", runs: parseInline(bullet[1]!.trim()), gapBefore: pendingGap });
    } else {
      blocks.push({ type: "line", runs: parseInline(line.trim()), gapBefore: pendingGap });
    }
    pendingGap = false;
  }
  return blocks;
}

export function runsText(runs: InlineRun[]): string {
  return runs.map((run) => run.text).join("");
}

/** The plain text a reader of the rendered document sees (headings, bullets, lines). */
export function documentPlainText(markdown: string): string {
  const out: string[] = [];
  for (const block of parseDocumentMarkdown(markdown)) {
    if (block.type === "heading") {
      if (out.length > 0) out.push("");
      out.push(runsText(block.runs));
      continue;
    }
    if (block.gapBefore) out.push("");
    out.push(block.type === "bullet" ? `• ${runsText(block.runs)}` : runsText(block.runs));
  }
  return out.join("\n");
}
