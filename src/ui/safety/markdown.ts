/**
 * 极简安全 Markdown 词法解析：只产出 React 元素描述，不生成 HTML 字符串，
 * 因此不存在未清洗 HTML 注入面。原始 HTML 标签一律按纯文本转义显示。
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; children: Inline[] }
  | { type: "code"; text: string }
  | { type: "link"; text: string; href: string };

export type Block =
  | { type: "heading"; level: 1 | 2 | 3; id: string; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; head: string[]; rows: string[][] }
  | { type: "quote"; text: string }
  | { type: "code"; text: string }
  | { type: "rule" };

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  nbsp: "\u00a0",
  "#39": "'",
};

const decodeEntities = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, key: string) => ENTITIES[key]);

/** 只放行 http(s) 与页内锚点，其余协议（javascript: / data: 等）一律降级为纯文本。 */
const SAFE_URL = /^(?:https?:\/\/|#)/i;

export function safeUrl(raw: string): string | null {
  const url = raw.trim();
  return SAFE_URL.test(url) ? url : null;
}

const CJK = /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/;

/** 中文段落折行不留空格，西文之间补一个空格。 */
function joinLines(parts: string[]) {
  let out = "";
  for (const part of parts) {
    if (!out) {
      out = part;
      continue;
    }
    const a = out[out.length - 1];
    const needsSpace = !(CJK.test(a) && CJK.test(part[0]));
    out += (needsSpace ? " " : "") + part;
  }
  return out;
}

function slug(text: string, used: Map<string, number>) {
  const base =
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "section";
  const seen = used.get(base) ?? 0;
  used.set(base, seen + 1);
  return seen ? `${base}-${seen}` : base;
}

export function stripInline(text: string) {
  return decodeEntities(
    text
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\[([^\]]*)\]\([^)\s]*\)/g, "$1"),
  );
}

export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let buffer = "";
  let i = 0;
  const flush = () => {
    if (buffer) {
      out.push({ type: "text", text: decodeEntities(buffer) });
      buffer = "";
    }
  };
  while (i < source.length) {
    if (source.startsWith("**", i)) {
      const end = source.indexOf("**", i + 2);
      if (end > i + 1) {
        flush();
        out.push({ type: "strong", children: parseInline(source.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if (source[i] === "`") {
      const end = source.indexOf("`", i + 1);
      if (end > i) {
        flush();
        out.push({ type: "code", text: decodeEntities(source.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (source[i] === "[") {
      const match = /^\[([^\]]*)\]\(\s*([^)\s]+)\s*\)/.exec(source.slice(i));
      if (match) {
        const href = safeUrl(decodeEntities(match[2]));
        flush();
        out.push(
          href
            ? { type: "link", text: decodeEntities(match[1]), href }
            : { type: "text", text: decodeEntities(match[0]) },
        );
        i += match[0].length;
        continue;
      }
    }
    buffer += source[i++];
  }
  flush();
  return out;
}

const isTableSeparator = (line?: string) =>
  !!line && /^\s*\|/.test(line) && /-/.test(line) && /^[\s|:-]+$/.test(line);

const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/;

type Kind = "fence" | "heading" | "rule" | "table" | "list" | "quote";

function kindAt(lines: string[], i: number): Kind | null {
  const line = lines[i];
  if (!line || !line.trim()) return null;
  if (/^```/.test(line)) return "fence";
  if (/^#{1,6}\s+/.test(line)) return "heading";
  if (/^(?:---+|\*\*\*+|___+)\s*$/.test(line)) return "rule";
  if (/^\s*\|/.test(line) && isTableSeparator(lines[i + 1])) return "table";
  if (LIST_ITEM.test(line)) return "list";
  if (/^\s*>/.test(line)) return "quote";
  return null;
}

const splitRow = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  const usedIds = new Map<string, number>();
  let i = 0;
  while (i < lines.length) {
    const kind = kindAt(lines, i);
    if (!kind) {
      if (lines[i].trim()) {
        const buffer: string[] = [];
        while (i < lines.length && lines[i].trim() && !kindAt(lines, i)) {
          buffer.push(lines[i].trim());
          i++;
        }
        blocks.push({ type: "paragraph", text: joinLines(buffer) });
        continue;
      }
      i++;
      continue;
    }
    if (kind === "fence") {
      const buffer: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) {
        buffer.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({ type: "code", text: buffer.join("\n") });
      continue;
    }
    if (kind === "heading") {
      const match = /^(#{1,6})\s+(.*)$/.exec(lines[i])!;
      const level = Math.min(match[1].length, 3) as 1 | 2 | 3;
      const text = match[2].trim();
      blocks.push({ type: "heading", level, id: slug(stripInline(text), usedIds), text });
      i++;
      continue;
    }
    if (kind === "rule") {
      blocks.push({ type: "rule" });
      i++;
      continue;
    }
    if (kind === "table") {
      const head = splitRow(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      blocks.push({ type: "table", head, rows });
      continue;
    }
    if (kind === "list") {
      const ordered = /^\s*\d+[.)]\s+/.test(lines[i]);
      const items: string[] = [];
      while (i < lines.length) {
        const match = LIST_ITEM.exec(lines[i]);
        if (!match) break;
        const parts = [match[1].trim()];
        i++;
        while (
          i < lines.length &&
          /^\s{2,}\S/.test(lines[i]) &&
          !LIST_ITEM.test(lines[i])
        ) {
          parts.push(lines[i].trim());
          i++;
        }
        items.push(joinLines(parts));
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }
    const buffer: string[] = [];
    while (i < lines.length && /^\s*>/.test(lines[i])) {
      buffer.push(lines[i].replace(/^\s*>\s?/, "").trim());
      i++;
    }
    blocks.push({ type: "quote", text: joinLines(buffer) });
  }
  return blocks;
}
