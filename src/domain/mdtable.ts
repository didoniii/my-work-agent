// AI 가 돌려준 글에서 마크다운 표를 읽는다. 표가 아니면 빈 목록 — 화면은 그때 원문을 그대로 보여 준다.
export type MdTable = { headers: string[]; rows: string[][] };

const splitRow = (line: string): string[] => {
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '\\' && line[i + 1] === '|') { cur += '|'; i++; }
    else if (c === '|') { cells.push(cur); cur = ''; }
    else cur += c;
  }
  cells.push(cur);
  if (cells.length && cells[0].trim() === '') cells.shift();
  if (cells.length && cells[cells.length - 1].trim() === '') cells.pop();
  return cells.map((x) => x.trim());
};

const isSep = (cells: string[]) => cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s/g, '')));

export function parseTables(text: string): MdTable[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: MdTable[] = [];
  let i = 0;
  while (i < lines.length) {
    const head = lines[i];
    const next = lines[i + 1];
    if (head.includes('|') && next !== undefined && next.includes('|') && isSep(splitRow(next))) {
      const headers = splitRow(head).map(clean);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        const r = splitRow(lines[i]);
        if (!isSep(r)) rows.push(r);
        i++;
      }
      out.push({ headers, rows });
    } else i++;
  }
  return out;
}

/** 굵게 · 코드 표시를 걷어 낸 칸 글 */
export function clean(cell: string): string {
  return cell.replace(/\*\*|__|`/g, '').replace(/<br\s*\/?>/gi, ' ').trim();
}

/** 머리글에 낱말 중 하나가 들어 있는 첫 열. 없으면 -1. */
export function col(headers: string[], ...keys: string[]): number {
  return headers.findIndex((h) => keys.some((k) => h.replace(/\s/g, '').includes(k)));
}

/** 머리글 낱말로 표를 고른다(모든 묶음에서 하나씩 맞아야 한다). */
export function findTable(text: string, ...need: string[][]): MdTable | null {
  return parseTables(text).find((t) => need.every((keys) => col(t.headers, ...keys) >= 0)) ?? null;
}

export const urlIn = (s: string): string | null => (s.match(/https?:\/\/[^\s)\]>|]+/) ?? [null])[0];
export const urlsIn = (s: string): string[] => [...new Set(s.match(/https?:\/\/[^\s)\]>|]+/g) ?? [])];
