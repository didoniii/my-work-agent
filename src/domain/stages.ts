import { STEPS_TITLE } from './parse';
import { STAGE_MAX, STAGE_MIN, type Stage } from './types';

const n = (s: string) => s.replace(/\s/g, '');

/** 지금 쓰는 단계(순서는 배열 순서) */
export const liveStages = (stages: Stage[]): Stage[] => stages.filter((s) => !s.gone);
/** 뺀 단계 — 목록에는 남아 있어, 그 이름으로 적힌 지난 결과를 「지금은 없는 단계」로 읽는다. */
export const goneStages = (stages: Stage[]): Stage[] => stages.filter((s) => s.gone);

/** 고른 단계(id 또는 이름 — 1차 자료에는 이름이 들어 있다)를 지금 단계 목록의 순서로 돌려준다. 뺀 단계는 고른 것에서 빠진다. */
export function pickStages(picked: string[], stages: Stage[]): Stage[] {
  const set = new Set(picked.map(n));
  return liveStages(stages).filter((s) => set.has(s.id) || set.has(n(s.name)) || s.was.some((w) => set.has(n(w))));
}

type Result = { ok: true; stages: Stage[] } | { ok: false; why: string };

const uses = (s: Stage, name: string) => n(s.name) === n(name) || s.was.some((w) => n(w) === n(name));
/** 이 이름을 다른 단계가 쓰고 있거나 쓰던 적이 있으면 까닭을 돌려준다(없으면 ''). */
function taken(stages: Stage[], name: string, except = ''): string {
  const hit = stages.find((s) => s.id !== except && uses(s, name));
  if (!hit) return '';
  return hit.gone
    ? `「${name}」은 뺀 단계가 쓰던 이름입니다. 아래 「뺀 단계」에서 「되살리기」를 눌러 주세요.`
    : `「${name}」은 다른 단계가 쓰고 있거나 쓰던 이름입니다.`;
}

/** 이름 바꾸기. 빈 이름과, 다른 단계가 쓰고 있거나 쓰던 이름은 받지 않는다. 바꾸기 전 이름은 was 에 남는다. */
export function renameStage(stages: Stage[], id: string, next: string): Result {
  const name = next.trim();
  const cur = stages.find((s) => s.id === id && !s.gone);
  if (!cur) return { ok: false, why: '없는 단계입니다.' };
  if (!name) return { ok: false, why: '단계 이름은 비워 둘 수 없습니다.' };
  if (n(name) === n(cur.name)) return { ok: true, stages: stages.map((s) => (s.id === id ? { ...s, name } : s)) };
  const why = taken(stages, name, id);
  if (why) return { ok: false, why };
  // 옛 이름으로 되돌리면 그 이름은 was 에서 빠지고, 방금까지 쓰던 이름이 was 에 들어간다.
  const was = [...cur.was.filter((w) => n(w) !== n(name)), cur.name];
  return { ok: true, stages: stages.map((s) => (s.id === id ? { ...s, name, was } : s)) };
}

/** 새 단계의 id — 지금까지 쓴 번호(뺀 단계 포함) 다음 번호. 뺀 단계의 id 를 다시 쓰지 않는다. */
function nextId(stages: Stage[]): string {
  const max = stages.reduce((m, s) => { const k = /^s(\d+)$/.exec(s.id); return k ? Math.max(m, Number(k[1])) : m; }, 0);
  let i = max + 1;
  while (stages.some((s) => s.id === 's' + i)) i++;
  return 's' + i;
}

/** 단계 더하기 — 맨 뒤에 붙는다. 쓰는 단계는 STAGE_MAX 개까지. */
export function addStage(stages: Stage[], next: string): Result & { id?: string } {
  const name = next.trim();
  if (!name) return { ok: false, why: '단계 이름은 비워 둘 수 없습니다.' };
  if (liveStages(stages).length >= STAGE_MAX) return { ok: false, why: `영업 단계는 ${STAGE_MAX}개까지 둘 수 있습니다. 먼저 쓰지 않는 단계를 빼 주세요.` };
  const why = taken(stages, name);
  if (why) return { ok: false, why };
  const id = nextId(stages);
  return { ok: true, id, stages: [...stages, { id, name, was: [] }] };
}

/** 단계 빼기 — 목록에서 지우지 않고 gone 표시만 한다(그 단계로 적힌 보관 결과가 이름을 잃지 않게). 쓰는 단계는 STAGE_MIN 개 아래로 줄일 수 없다. */
export function removeStage(stages: Stage[], id: string): Result {
  const cur = stages.find((s) => s.id === id && !s.gone);
  if (!cur) return { ok: false, why: '없는 단계입니다.' };
  if (liveStages(stages).length <= STAGE_MIN) return { ok: false, why: `영업 단계는 ${STAGE_MIN}개 이상 있어야 합니다.` };
  return { ok: true, stages: stages.map((s) => (s.id === id ? { ...s, gone: true as const } : s)) };
}

/** 뺀 단계 되살리기 — 맨 뒤로 들어온다(이름 · 옛 이름 · id 는 그대로). */
export function restoreStage(stages: Stage[], id: string): Result {
  const cur = stages.find((s) => s.id === id && s.gone);
  if (!cur) return { ok: false, why: '뺀 단계가 아닙니다.' };
  if (liveStages(stages).length >= STAGE_MAX) return { ok: false, why: `영업 단계는 ${STAGE_MAX}개까지 둘 수 있습니다. 먼저 쓰지 않는 단계를 빼 주세요.` };
  const back: Stage = { id: cur.id, name: cur.name, was: cur.was };
  return { ok: true, stages: [...stages.filter((s) => s.id !== id), back] };
}

/** 순서 바꾸기 — 쓰는 단계끼리 한 칸 앞(-1) 또는 뒤(+1)로. 뺀 단계의 자리는 건드리지 않는다. */
export function moveStage(stages: Stage[], id: string, dir: -1 | 1): Result {
  const live = liveStages(stages);
  const i = live.findIndex((s) => s.id === id);
  if (i < 0) return { ok: false, why: '없는 단계입니다.' };
  const j = i + dir;
  if (j < 0 || j >= live.length) return { ok: false, why: dir < 0 ? '이미 맨 앞 단계입니다.' : '이미 맨 뒤 단계입니다.' };
  const a = stages.indexOf(live[i]), b = stages.indexOf(live[j]);
  const out = [...stages];
  [out[a], out[b]] = [out[b], out[a]];
  return { ok: true, stages: out };
}

/**
 * 칸에 적힌 글이 어느 단계인지.
 * old = 옛 이름으로 적혀 있었다 · gone = 지금은 없는(뺀) 단계다. 쓰는 단계를 먼저 찾는다.
 */
export function stageOf(cell: string, stages: Stage[]): { stage: Stage; old: boolean; gone: boolean } | null {
  const c = n(cell);
  if (!c) return null;
  const live = liveStages(stages), gone = goneStages(stages);
  const now = live.find((s) => n(s.name) === c);
  if (now) return { stage: now, old: false, gone: false };
  const old = live.find((s) => s.was.some((w) => n(w) === c));
  if (old) return { stage: old, old: true, gone: false };
  const g = gone.find((s) => n(s.name) === c);
  if (g) return { stage: g, old: false, gone: true };
  const go = gone.find((s) => s.was.some((w) => n(w) === c));
  return go ? { stage: go, old: true, gone: true } : null;
}

/** 옛 이름 → 지금 이름 대응표(쓰는 단계만) */
export function stageAliases(stages: Stage[]): { from: string; to: string }[] {
  return liveStages(stages).flatMap((s) => s.was.map((w) => ({ from: w, to: s.name })));
}

/** 표의 단계 칸들 가운데 옛 이름으로 적힌 것만 골라 대응을 돌려준다(겹치는 것은 하나로). 뺀 단계는 대응할 지금 이름이 없으므로 넣지 않는다. */
export function aliasesUsed(cells: string[], stages: Stage[]): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (const c of cells) {
    const hit = stageOf(c, stages);
    if (hit?.old && !hit.gone && !out.some((o) => n(o.from) === n(c))) out.push({ from: c.trim(), to: hit.stage.name });
  }
  return out;
}

/**
 * 보관한 기능 기획 결과의 표에서, 영업 단계 칸에 적힌 옛 이름을 지금 이름으로 바꾼 글을 돌려준다.
 * 저장된 원문은 건드리지 않는다 — 보여 줄 때와 「지난 결과」로 넣을 때만 쓴다.
 * 지금은 없는(뺀) 단계로 적힌 칸은 바꾸지 않고, 그 이름만 gone 에 모아 돌려준다.
 */
export function withCurrentStages(text: string, stages: Stage[]): { text: string; changed: { from: string; to: string }[]; gone: string[] } {
  const lines = text.split('\n');
  const changed: { from: string; to: string }[] = [];
  const gone: string[] = [];
  let iStage = -1;
  let inSteps = false;      // 「단계별 어려움」 목록 안 — 줄 머리의 단계 이름도 같은 규칙으로 읽는다
  const cells = (l: string) => l.split('|');
  const note = (from: string, to: string) => { if (!changed.some((c) => n(c.from) === n(from))) changed.push({ from, to }); };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.includes('|')) {
      iStage = -1;
      if (n(l).includes(n(STEPS_TITLE))) { inSteps = true; continue; }
      if (!inSteps || !l.trim()) continue;
      const m = l.match(/^(\s*(?:[-*•·]|\d+[.)])\s*(?:\*\*|__|`)?)([^:：—–*_`]+?)((?:\*\*|__|`)?\s*(?::|：|—|–|\s-\s).*)$/);
      if (!m) { inSteps = false; continue; }      // 목록이 끝났다(다음 제목 · 문단)
      const hit = stageOf(m[2], stages);
      if (hit?.gone) { if (!gone.some((g) => n(g) === n(m[2]))) gone.push(m[2].trim()); continue; }
      if (hit?.old) { lines[i] = m[1] + hit.stage.name + m[3]; note(m[2].trim(), hit.stage.name); }
      continue;
    }
    inSteps = false;
    const cs = cells(l);
    if (iStage < 0) {
      const idx = cs.findIndex((c) => c.replace(/\s/g, '').includes('단계'));
      if (idx >= 0 && /\|\s*:?-{2,}/.test(lines[i + 1] ?? '')) iStage = idx;
      continue;
    }
    if (cs.every((c) => /^\s*:?-*:?\s*$/.test(c))) continue;      // 구분 줄
    const from = (cs[iStage] ?? '').replace(/\*\*|__|`/g, '').trim();
    const hit = stageOf(from, stages);
    if (hit?.gone) { if (!gone.some((g) => n(g) === n(from))) gone.push(from); continue; }
    if (hit?.old) {
      cs[iStage] = ` ${hit.stage.name} `;
      lines[i] = cs.join('|');
      note(from, hit.stage.name);
    }
  }
  return { text: lines.join('\n'), changed, gone };
}
