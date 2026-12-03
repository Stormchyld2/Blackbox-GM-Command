/** Minimal Markdown readers for the canonical GM reference documents. */

/** Remove emphasis markers and collapse whitespace, so text compares as words. */
export function plain(text) {
  return text
    .replace(/\*\*/g, "")
    .replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?![\w*])/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

/** The lines under a `## heading` (or `### heading`), up to the next heading of the same or a higher level. */
export function section(markdown, heading) {
  const lines = markdown.split(/\r?\n/);
  const head = (line) => /^(#{1,3})\s+(.*)$/.exec(line);
  const start = lines.findIndex((line) => { const m = head(line); return !!m && plain(m[2]) === heading; });
  if (start < 0) throw new Error(`Heading not found: "${heading}"`);
  const level = head(lines[start])[1].length;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => new RegExp(`^#{1,${level}}\\s`).test(line));
  return end < 0 ? rest : rest.slice(0, end);
}

function cells(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => plain(cell));
}

/** Every pipe table in a block of lines, as { columns, align, rows }. */
export function tables(lines) {
  const found = [];
  let block = [];
  const flush = () => {
    if (block.length >= 2 && /^\|?\s*:?-{3,}/.test(block[1].trim())) {
      const align = cells(block[1]).map((spec) => (spec.endsWith(":") ? "right" : "left"));
      found.push({ columns: cells(block[0]), align, rows: block.slice(2).map(cells) });
    }
    block = [];
  };
  for (const line of lines) {
    if (line.trim().startsWith("|")) block.push(line);
    else flush();
  }
  flush();
  return found;
}

/** Every numbered or bulleted list in a block of lines, as { ordered, items }. */
export function lists(lines) {
  const found = [];
  let current = null;
  for (const line of lines) {
    const m = /^\s*(\d+\.|[-*])\s+(.*)$/.exec(line);
    if (m) {
      const ordered = /\d/.test(m[1]);
      if (!current || current.ordered !== ordered) {
        current = { ordered, items: [] };
        found.push(current);
      }
      current.items.push(plain(m[2]));
    } else if (line.trim() === "" || line.trim().startsWith("|") || /^#/.test(line)) {
      current = null;
    } else if (current) {
      current.items[current.items.length - 1] += " " + plain(line);
    }
  }
  return found;
}

/** Block quotes (consecutive lines starting with ">"), as arrays of plain lines. A bare ">" is a blank line. */
export function quotes(lines) {
  const found = [];
  let current = null;
  for (const line of lines) {
    const m = /^>\s?(.*)$/.exec(line.trim());
    if (m) {
      if (!current) { current = []; found.push(current); }
      current.push(plain(m[1]));
    } else current = null;
  }
  return found;
}

/** Fenced code blocks, as { label, lines }: label is the nearest non-blank line above the fence, as plain text. */
export function fences(lines) {
  const found = [];
  let open = null;
  let label = "";
  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      if (open) { found.push({ label: plain(open.label), lines: open.lines }); open = null; }
      else open = { label, lines: [] };
    } else if (open) open.lines.push(line.replace(/\s+$/, ""));
    else if (line.trim()) label = line;
  }
  return found;
}
