import { upgradeArchive, upgradeCompany, upgradeFeatureIn, upgradeGrantIn, upgradeHarness, upgradeMarketIn, upgradeStore, type Defaults } from './upgrade';
import { LAB_LABEL, SCHEMA, type Company, type FeatureInput, type GrantInput, type Harness, type Lab, type MarketInput, type Saved } from './types';

// 팀 공유 파일 — 회사 조건 · 설정 · 조사 조건 · 보관함을 한 파일로 주고받는다.
// 가져올 때는 덮어쓰지 않고 합친다: 같은 항목은 더 나중에 고친 쪽, 보관함은 겹치지 않게 더한다.
// (여럿이 동시에 고치는 공유 저장이 아니다 — 그것은 로그인과 공용 DB 가 있어야 한다.)

export const APP_ID = 'ah-project04';

/** 누가 언제 고쳤는지. at 은 ISO 시각. */
export type Stamp = { at: string; by: string };
export type Stamps = Record<string, Stamp>;

export type State = {
  company: Company; harness: Harness;
  market: MarketInput; grant: GrantInput; feature: FeatureInput;
  archive: Saved[]; stamps: Stamps;
};

export type Bundle = {
  app: typeof APP_ID; version: number; exportedAt: string; by: string;
  company: Company; harness: Harness;
  inputs: { market: MarketInput; grant: GrantInput; feature: FeatureInput };
  stamps: Stamps; archive: Saved[];
};

type Item = { key: string; label: string; get: (s: State) => unknown; set: (s: State, v: unknown) => State };
const co = <K extends keyof Company>(k: K, label: string): Item => ({ key: 'company.' + k, label: '회사 조건 · ' + label, get: (s) => s.company[k], set: (s, v) => ({ ...s, company: { ...s.company, [k]: v as Company[K] } }) });
const ha = <K extends keyof Harness>(k: K, label: string): Item => ({ key: 'harness.' + k, label: 'Harness 설정 · ' + label, get: (s) => s.harness[k], set: (s, v) => ({ ...s, harness: { ...s.harness, [k]: v as Harness[K] } }) });

/** 합칠 때 따로 보는 항목 — 이 단위로 「더 나중에 고친 쪽」을 고른다. */
export const ITEMS: Item[] = [
  co('intro', '회사 한 줄 소개'), co('industries', '주요 고객 산업군'), co('features', '지금 제품의 기능'),
  co('headcount', '직원 수'), co('years', '업력'), co('region', '소재지'), co('revenue', '매출 구간'), co('lab', '기업부설연구소'), co('inno', '이노비즈 인증'), co('main', '메인비즈 인증'), co('venture', '벤처기업 확인서'),
  co('competitors', '경쟁사 목록'), co('stages', '영업 단계'),
  ha('ban', '금지 규칙'), ha('mark', '추정 표시 규칙'), ha('source', '출처 규칙'), ha('permissions', '권한 표'), ha('maxRetry', '다시 쓰기 횟수'), ha('off', '꺼 둔 검증 기준'), ha('web', 'AI 가 웹을 직접 열어 봅니다'), ha('openDays', '「열어 본 날」 · 「확인일」을 받는 범위'),
  { key: 'in.market', label: '시장조사 조건', get: (s) => s.market, set: (s, v) => ({ ...s, market: v as MarketInput }) },
  { key: 'in.grant', label: '정부지원사업 조사 조건', get: (s) => s.grant, set: (s, v) => ({ ...s, grant: v as GrantInput }) },
  { key: 'in.feature', label: 'AI 기능 기획 조건', get: (s) => s.feature, set: (s, v) => ({ ...s, feature: v as FeatureInput }) },
];
export const ITEM_KEYS = ITEMS.map((i) => i.key);

/** 화면에서 고친 묶음(company · harness)의 어느 항목이 달라졌는지 — 고친 기록을 남길 때 쓴다. */
export function changedKeys(before: State, after: State): string[] {
  return ITEMS.filter((i) => JSON.stringify(i.get(before)) !== JSON.stringify(i.get(after))).map((i) => i.key);
}

export const stampAll = (stamps: Stamps, keys: string[], at: string, by: string): Stamps =>
  keys.reduce<Stamps>((m, k) => ({ ...m, [k]: { at, by } }), { ...stamps });

export const toBundle = (s: State, by: string, at = new Date().toISOString()): Bundle => ({
  app: APP_ID, version: SCHEMA, exportedAt: at, by,
  company: s.company, harness: s.harness,
  inputs: { market: s.market, grant: s.grant, feature: s.feature },
  stamps: s.stamps, archive: s.archive,
});

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function upgradeStamps(raw: unknown): Stamps {
  if (!isObj(raw)) return {};
  const out: Stamps = {};
  for (const k of ITEM_KEYS) {
    const v = raw[k];
    if (isObj(v) && typeof v.at === 'string' && v.at && !Number.isNaN(Date.parse(v.at))) out[k] = { at: v.at, by: typeof v.by === 'string' ? v.by : '' };
  }
  return out;
}

/** 파일 글을 읽어 팀 공유 파일인지 확인한다. 다른 앱의 파일 · 더 새 판의 파일 · 깨진 글은 받지 않는다. */
export function parseBundle(text: string, d: Defaults): { ok: true; bundle: Bundle } | { ok: false; why: string } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, why: '파일을 읽지 못했습니다. 「팀 공유 파일 받기」로 받은 파일인지 확인해 주세요.' }; }
  if (!isObj(raw) || raw.app !== APP_ID) return { ok: false, why: '이 앱의 팀 공유 파일이 아닙니다.' };
  if (typeof raw.version !== 'number' || raw.version < 2) return { ok: false, why: '판 번호를 읽지 못했습니다.' };
  if (raw.version > SCHEMA) return { ok: false, why: `이 화면보다 새 판(${raw.version})에서 만든 파일입니다. 화면을 새로 고친 뒤 다시 가져와 주세요.` };
  if (!isObj(raw.company) || !isObj(raw.harness)) return { ok: false, why: '파일에 회사 조건 · 설정이 들어 있지 않습니다.' };
  const company = upgradeCompany(raw.company);
  const inputs = isObj(raw.inputs) ? raw.inputs : {};
  return {
    ok: true,
    bundle: {
      app: APP_ID, version: raw.version,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
      by: typeof raw.by === 'string' ? raw.by : '',
      company, harness: upgradeHarness(raw.harness, d.harness),
      inputs: { market: upgradeMarketIn(inputs.market, d.market), grant: upgradeGrantIn(inputs.grant, d.grant), feature: upgradeFeatureIn(inputs.feature, d.feature, company.stages) },
      stamps: upgradeStamps(raw.stamps),
      archive: upgradeArchive(raw.archive),
    },
  };
}

export type Change = {
  key: string; label: string;
  mine: string; theirs: string;          // 값을 짧게 적은 글
  take: boolean;                         // true = 가져온 쪽으로 바꾼다
  why: string;                           // 그렇게 정한 까닭
  stamp: Stamp | null;                   // 가져온 쪽의 고친 기록
  myStamp: Stamp | null;
};

export type Merge = { next: State; changes: Change[]; added: Saved[]; dup: number };

const one = (v: unknown): string => {
  if (isObj(v) && typeof v.name === 'string') return v.name || '(이름 없음)';
  if (isObj(v) && typeof v.action === 'string') return `${v.action || '(빈 행동)'}(${String(v.level)})`;
  return typeof v === 'string' ? v : JSON.stringify(v);
};
/** 값을 한 줄로 줄여 적는다(미리 보기용). */
export function brief(key: string, v: unknown): string {
  if (key === 'company.lab' || key === 'company.inno' || key === 'company.main' || key === 'company.venture') return LAB_LABEL[(v as Lab) ?? ''] ?? '';
  if (key === 'harness.openDays') return `최근 ${String(v)}일`;
  if (key === 'harness.web') return v === false ? '끔' : '켬';
  if (key === 'company.stages' && Array.isArray(v)) {
    const live = v.filter((x) => isObj(x) && x.gone !== true), gone = v.length - live.length;
    return `${live.length}단계 — ${live.map(one).join(' → ')}${gone ? ` (뺀 단계 ${gone}개)` : ''}`;
  }
  if (key === 'in.market' && isObj(v)) return `경쟁사 ${(v.picked as string[]).length}곳 · ${String(v.period)} · 관점 ${(v.views as string[]).length}가지`;
  if (key === 'in.grant' && isObj(v)) return `${(v.keywords as string[]).join(', ')} · ${String(v.region) || '전국'} · 마감까지 ${String(v.minDays)}일 이상`;
  if (key === 'in.feature' && isObj(v)) return `${String(v.industry)} · 단계 ${(v.stages as string[]).length}개 · ${String(v.count)}개`;
  if (key === 'harness.off' && isObj(v)) return `${Object.values(v).flat().length}개`;
  if (Array.isArray(v)) return v.length ? `${v.length}개 — ${v.map(one).join(' / ')}` : '(없음)';
  if (typeof v === 'string') return v.trim() ? v : '(비어 있음)';
  return String(v);
}

const sameEntry = (a: Saved, b: Saved) => a.id === b.id || (a.agent === b.agent && a.at === b.at && a.text === b.text);

/**
 * 가져온 파일을 내 자료와 합친다(아직 저장하지 않는다 — 화면이 미리 보여 준 뒤 사람이 누른다).
 * - 값이 같은 항목은 건드리지 않는다.
 * - 값이 다르면: 가져온 쪽에 고친 기록이 있고 내 쪽보다 나중(또는 내 쪽에 기록이 없음)일 때만 바꾼다.
 * - 보관함은 내 것을 모두 두고, 가져온 것 가운데 없는 것만 더한다. 지우지 않는다.
 */
export function mergeBundle(local: State, inc: Bundle): Merge {
  const theirs: State = { company: inc.company, harness: inc.harness, market: inc.inputs.market, grant: inc.inputs.grant, feature: inc.inputs.feature, archive: inc.archive, stamps: inc.stamps };
  let next: State = { ...local, stamps: { ...local.stamps } };
  const changes: Change[] = [];
  for (const it of ITEMS) {
    const a = it.get(local), b = it.get(theirs);
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    const sa = local.stamps[it.key] ?? null, sb = inc.stamps[it.key] ?? null;
    let take = false, why = '';
    if (!sb) why = '가져온 쪽에 고친 기록이 없어 내 값을 둡니다';
    else if (!sa) { take = true; why = '내 쪽에 고친 기록이 없고 가져온 쪽에 있습니다'; }
    else if (Date.parse(sb.at) > Date.parse(sa.at)) { take = true; why = '가져온 쪽이 더 나중에 고쳤습니다'; }
    else why = '내 쪽이 더 나중에(또는 같은 때) 고쳤습니다';
    if (take) { next = it.set(next, b); next.stamps[it.key] = sb!; }
    changes.push({ key: it.key, label: it.label, mine: brief(it.key, a), theirs: brief(it.key, b), take, why, stamp: sb, myStamp: sa });
  }
  const added: Saved[] = [];
  let dup = 0;
  for (const s of inc.archive) {
    if (local.archive.some((x) => sameEntry(x, s)) || added.some((x) => sameEntry(x, s))) dup++;
    else added.push(s);
  }
  // 최근 것부터. 때가 같으면 내 것이 앞.
  const archive = [...local.archive, ...added].map((s, i) => ({ s, i })).sort((x, y) => (x.s.at < y.s.at ? 1 : x.s.at > y.s.at ? -1 : x.i - y.i)).map((x) => x.s);
  return { next: { ...next, archive }, changes, added, dup };
}

/** 3차에 새로 생긴 항목 — 판을 올릴 때 「고친 기록」을 붙이지 않는다(처음 값이 팀원이 먼저 고른 값을 밀어내지 않게). */
export const NEW_IN_3 = ['company.inno', 'harness.web'];
/** 4차에 새로 생긴 항목 — 같은 까닭으로 「고친 기록」을 붙이지 않는다. */
export const NEW_IN_4 = ['company.main', 'company.venture', 'harness.openDays'];

/**
 * 판 올리기와 함께, 1차에서 저장해 둔 묶음에 「고친 기록」을 붙인다(때 = 판을 올린 때, 이름 없음).
 * 기록이 없으면 팀 파일 · 팀 저장과 합칠 때 가져온 쪽에 밀리므로, 1차에서 손본 값이 조용히 바뀌지 않게 한다.
 * 2차 자료에는 고친 기록이 이미 있으므로 손대지 않는다(누가 언제 고쳤는지가 그대로 남는다).
 */
export function bootUpgrade(data: Record<string, unknown>, d: Defaults, now: string): Record<string, unknown> {
  const out = upgradeStore(data, d);
  if (!Object.keys(out).length) return out;
  if (typeof data.ver === 'number' && data.ver >= 2) return out;
  const had = (k: string) => k in data;
  const keys = ITEM_KEYS.filter((k) => !NEW_IN_3.includes(k) && !NEW_IN_4.includes(k)).filter((k) => (k.startsWith('company.') && had('company')) || (k.startsWith('harness.') && had('harness'))
    || (k === 'in.market' && had('market_in')) || (k === 'in.grant' && had('grant_in')) || (k === 'in.feature' && had('feature_in')));
  if (keys.length) out.stamps = stampAll(upgradeStamps(data.stamps), keys, now, '');
  return out;
}
