import { pickStages } from './stages';
import { DEFAULT_STAGES, MARKET_PERIODS, MARKET_VIEWS, OPEN_DAYS_MAX, OPEN_DAYS_MIN, SCHEMA, type AgentId, type Company, type FeatureInput, type GrantInput, type Harness, type Lab, type MarketInput, type Saved, type Stage } from './types';

// 판 번호 옮기기 — 1차(판 번호 없음) · 2차(2) · 3차(3) 자료를 지금(4차) 모양으로. **있는 값은 하나도 바꾸지 않고 없는 칸만 채운다.**
// 4차에 새로 생긴 칸: 회사 조건의 메인비즈 인증 · 벤처기업 확인서(처음 값 「알려 주지 않음」), Harness 설정의 「열어 본 날」 범위(처음 값 7일). 3차의 이노비즈 값은 그대로 둔다.
// 3차에 새로 생긴 칸: 회사 조건의 이노비즈 인증(처음 값 「알려 주지 않음」), Harness 설정의 「AI 가 웹을 직접 열어 봅니다」(처음 값 켬).
// 영업 단계는 2차 모양 그대로 읽는다(다섯 단계 이름 · 옛 이름 · id 가 그대로 남는다).

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function stagesOf(v: unknown): Stage[] {
  if (!Array.isArray(v) || !v.length) return DEFAULT_STAGES.map((s) => ({ ...s, was: [] }));
  const list = v.filter(isObj).filter((s) => typeof s.id === 'string' && typeof s.name === 'string' && (s.name as string).trim())
    .map((s): Stage => ({ id: s.id as string, name: (s.name as string).trim(), was: strs(s.was), ...(s.gone === true ? { gone: true as const } : {}) }));
  // 쓰는 단계가 하나도 없으면(모두 뺀 단계) 읽을 수 없는 자료로 보고 처음 값을 쓴다
  return list.some((s) => !s.gone) ? list : DEFAULT_STAGES.map((s) => ({ ...s, was: [] }));
}

export function upgradeCompany(raw: unknown): Company {
  const r = isObj(raw) ? raw : {};
  const lab: Lab = r.lab === '있음' || r.lab === '없음' ? r.lab : '';
  const labOf = (v: unknown): Lab => (v === '있음' || v === '없음' ? v : '');
  const inno = labOf(r.inno);
  return {
    intro: str(r.intro),
    industries: strs(r.industries),
    headcount: str(r.headcount),
    years: str(r.years),
    region: str(r.region),
    revenue: str(r.revenue),
    lab,
    inno,
    main: labOf(r.main),
    venture: labOf(r.venture),
    competitors: Array.isArray(r.competitors)
      ? r.competitors.filter(isObj).map((c, i) => ({ id: typeof c.id === 'string' && c.id ? c.id : 'c' + (i + 1), name: str(c.name), url: str(c.url) }))
      : [],
    features: strs(r.features),
    stages: stagesOf(r.stages),
  };
}

export function upgradeHarness(raw: unknown, fallback: Harness): Harness {
  if (!isObj(raw)) return fallback;
  const off = isObj(raw.off) ? raw.off : {};
  const lv = (v: unknown) => (v === 'AUTO' || v === 'ASK' || v === 'DENY' ? v : 'ASK');
  return {
    ban: Array.isArray(raw.ban) ? strs(raw.ban) : fallback.ban,
    mark: Array.isArray(raw.mark) ? strs(raw.mark) : fallback.mark,
    source: Array.isArray(raw.source) ? strs(raw.source) : fallback.source,
    permissions: Array.isArray(raw.permissions)
      ? raw.permissions.filter(isObj).map((p, i) => ({ id: typeof p.id === 'string' && p.id ? p.id : 'p' + (i + 1), action: str(p.action), level: lv(p.level) }))
      : fallback.permissions,
    maxRetry: typeof raw.maxRetry === 'number' && Number.isFinite(raw.maxRetry) ? Math.max(0, Math.min(5, Math.round(raw.maxRetry))) : fallback.maxRetry,
    off: Object.fromEntries((['market', 'grant', 'feature'] as AgentId[]).map((a) => [a, strs(off[a])])) as Record<AgentId, string[]>,
    web: typeof raw.web === 'boolean' ? raw.web : fallback.web,      // 2차 자료에는 없다 — 처음 값(켬)
    // 3차 자료에는 없다 — 처음 값(7일)
    openDays: typeof raw.openDays === 'number' && Number.isFinite(raw.openDays) ? Math.max(OPEN_DAYS_MIN, Math.min(OPEN_DAYS_MAX, Math.round(raw.openDays))) : fallback.openDays,
  };
}

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d);

export function upgradeMarketIn(raw: unknown, fallback: MarketInput): MarketInput {
  if (!isObj(raw)) return fallback;
  return {
    picked: Array.isArray(raw.picked) ? strs(raw.picked) : fallback.picked,
    period: MARKET_PERIODS.includes(str(raw.period)) ? str(raw.period) : fallback.period,
    views: Array.isArray(raw.views) ? MARKET_VIEWS.filter((v) => strs(raw.views).includes(v)) : fallback.views,
    usePrev: raw.usePrev === true,
  };
}

export function upgradeGrantIn(raw: unknown, fallback: GrantInput): GrantInput {
  if (!isObj(raw)) return fallback;
  return {
    keywords: Array.isArray(raw.keywords) ? strs(raw.keywords) : fallback.keywords,
    region: str(raw.region),
    minDays: num(raw.minDays, 0, 365, fallback.minDays),     // 1차에 저장된 값(14 등)은 그대로 둔다
    usePrev: raw.usePrev === true,
  };
}

/** 1차에는 단계 「이름」이 들어 있다 — 단계 id 로 옮긴다(고른 단계는 그대로). 뺀 단계는 고른 것에서 빠진다. */
export function upgradeFeatureIn(raw: unknown, fallback: FeatureInput, stages: Stage[]): FeatureInput {
  if (!isObj(raw)) return fallback;
  return {
    industry: str(raw.industry),
    stages: Array.isArray(raw.stages) ? pickStages(strs(raw.stages), stages).map((s) => s.id) : fallback.stages,
    count: num(raw.count, 3, 12, fallback.count),
    usePrev: raw.usePrev === true,
  };
}

const AGENT_IDS: AgentId[] = ['market', 'grant', 'feature'];
/** 보관할 때 남긴 사람 확인 기록(3차부터). 모양이 맞지 않으면 없는 것으로 읽는다 — 확인하지 않은 결과가 확인한 것처럼 보이면 안 된다. */
const humanOf = (v: unknown): { human?: { urls: number } } =>
  isObj(v) && typeof v.urls === 'number' && Number.isInteger(v.urls) && v.urls >= 0 ? { human: { urls: v.urls } } : {};
export function upgradeArchive(raw: unknown): Saved[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isObj)
    .filter((s) => typeof s.id === 'string' && AGENT_IDS.includes(s.agent as AgentId) && typeof s.text === 'string')
    .map((s) => ({ id: s.id as string, agent: s.agent as AgentId, at: str(s.at), cond: str(s.cond), text: s.text as string, ...(typeof s.by === 'string' && s.by ? { by: s.by } : {}), ...humanOf(s.human) }));
}

export type Defaults = { harness: Harness; market: MarketInput; grant: GrantInput; feature: FeatureInput };

/**
 * 저장 자료(열쇠 → 값)를 지금 판으로 옮길 때 **다시 써야 할 열쇠만** 돌려준다.
 * - 이미 지금 판이거나 더 새 판이면 아무것도 쓰지 않는다.
 * - 저장돼 있지 않은 열쇠는 만들지 않는다(화면의 처음 값이 쓰인다).
 * - 보관함(archive)은 손대지 않는다.
 */
export function upgradeStore(data: Record<string, unknown>, d: Defaults): Record<string, unknown> {
  const ver = typeof data.ver === 'number' ? data.ver : 1;
  if (ver >= SCHEMA) return {};
  const out: Record<string, unknown> = { ver: SCHEMA };
  const company = 'company' in data ? upgradeCompany(data.company) : null;
  if (company) out.company = company;
  if ('harness' in data) out.harness = upgradeHarness(data.harness, d.harness);
  if ('market_in' in data) out.market_in = upgradeMarketIn(data.market_in, d.market);
  if ('grant_in' in data) out.grant_in = upgradeGrantIn(data.grant_in, d.grant);
  if ('feature_in' in data) out.feature_in = upgradeFeatureIn(data.feature_in, d.feature, company?.stages ?? DEFAULT_STAGES);
  return out;
}
