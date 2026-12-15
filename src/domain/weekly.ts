import { addDays, parseYmd } from '../lib/io';
import { diffDays } from './dates';
import { parseMarket } from './parse';
import type { Saved } from './types';

// 주간 점검 — 시장조사는 주 1회 본다(요청자 답 2026-12-09). 한 주는 월요일에 시작한다.

/** 그 날이 든 주의 월요일 */
export function weekStart(day: string): string {
  const wd = parseYmd(day).getDay();           // 일 0 … 토 6
  return addDays(day, -((wd + 6) % 7));
}

export type WeekStatus = {
  from: string; to: string;        // 이번 주 월요일 ~ 일요일
  done: boolean;                   // 이번 주에 보관한 시장조사 결과가 있다
  last: Saved | null;              // 가장 최근 시장조사 결과
  daysAgo: number | null;          // 그 결과가 며칠 전인지
  count: number;                   // 보관된 시장조사 결과 수
  weeks: number;                   // 점검한 주의 수(같은 주에 여러 번 해도 한 주)
};

const dayOf = (s: Saved) => s.at.slice(0, 10);

/** 시장조사 결과만, 최근 것부터 */
export const marketRuns = (archive: Saved[]) => archive.filter((s) => s.agent === 'market').sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

export function weekStatus(archive: Saved[], today: string): WeekStatus {
  const runs = marketRuns(archive);
  const from = weekStart(today), to = addDays(from, 6);
  const last = runs[0] ?? null;
  return {
    from, to,
    done: runs.some((s) => dayOf(s) >= from && dayOf(s) <= to),
    last,
    daysAgo: last ? diffDays(dayOf(last), today) : null,
    count: runs.length,
    weeks: new Set(runs.map((s) => weekStart(dayOf(s)))).size,
  };
}

export type DiffKind = '새로 생김' | '사라짐' | '바뀜' | '같음';
export type DiffRow = { name: string; view: string; before: string; after: string; kind: DiffKind };

const n = (s: string) => s.replace(/\s/g, '').toLowerCase();
const NONE = /확인된\s*변화\s*없음|변화\s*없음/;

function byKey(text: string): Map<string, { name: string; view: string; items: string[] }> {
  const m = new Map<string, { name: string; view: string; items: string[] }>();
  for (const r of parseMarket(text)) {
    if (!r.name) continue;
    const k = n(r.name) + '|' + n(r.view);
    const cur = m.get(k) ?? { name: r.name, view: r.view, items: [] };
    if (r.change && !NONE.test(r.change)) cur.items.push(r.change);
    m.set(k, cur);
  }
  return m;
}

/**
 * 두 번의 시장조사 결과를 「경쟁사 × 관점」으로 맞대어 달라진 것을 돌려준다.
 * 「확인된 변화 없음」으로 적힌 줄은 내용이 없는 것으로 본다. 글자 띄어쓰기 차이는 같은 것으로 본다.
 */
export function diffMarket(beforeText: string, afterText: string): DiffRow[] {
  const a = byKey(beforeText), b = byKey(afterText);
  const out: DiffRow[] = [];
  const keys = [...b.keys(), ...[...a.keys()].filter((k) => !b.has(k))];
  for (const k of keys) {
    const x = a.get(k), y = b.get(k);
    const before = (x?.items ?? []).join(' / '), after = (y?.items ?? []).join(' / ');
    if (!before && !after) continue;                       // 두 번 모두 변화 없음
    const kind: DiffKind = !before ? '새로 생김' : !after ? '사라짐' : n(before) === n(after) ? '같음' : '바뀜';
    out.push({ name: (y ?? x)!.name, view: (y ?? x)!.view, before, after, kind });
  }
  return out;
}

export const diffCount = (rows: DiffRow[]) => ({
  added: rows.filter((r) => r.kind === '새로 생김').length,
  gone: rows.filter((r) => r.kind === '사라짐').length,
  changed: rows.filter((r) => r.kind === '바뀜').length,
  same: rows.filter((r) => r.kind === '같음').length,
});
