import { hasDate, hasTable, minLen, type Check } from '../lib/harness';
import { openFrom, openedOk } from './dates';
import { FIT_VALUES, isNoSource, isRootUrl, isSorted, NO_POINTS, NO_SOURCE, parseFeatures, parseGrants, parseMarket, parseSteps, PRIORITY_RULE, STEPS_TITLE, VAGUE_CERT } from './parse';
import { CERTS, LAB_LABEL, MARKET_MAX, MARKET_MIN, NEED_LABEL, OPEN_DAYS, type AgentId, type CertId, type CertNeed, type Lab } from './types';

// 검증 기준의 이름표 — 「Harness 설정」에서 켜고 끌 때 쓴다(실제 규칙은 아래 함수가 입력 조건에 맞춰 만든다).
export const CHECK_META: Record<AgentId, { id: string; label: string }[]> = {
  market: [
    { id: 'm_table', label: '결과가 표로 정리돼 있다' },
    { id: 'm_names', label: '고른 경쟁사 이름이 모두 나온다' },
    { id: 'm_count', label: `조사한 경쟁사가 ${MARKET_MIN}~${MARKET_MAX}곳이다` },
    { id: 'm_view', label: '관점 칸이 고른 관점 가운데 하나다' },
    { id: 'm_url', label: '근거 주소가 하나 이상 있다(모두 「확인 불가」가 아니다)' },
    { id: 'm_rowsrc', label: '표의 모든 줄에 근거 주소(또는 「확인 불가」)가 있다' },
    { id: 'm_srcvar', label: '주소 하나를 여러 경쟁사의 근거로 돌려 쓰지 않았다' },
    { id: 'm_srcdeep', label: '근거 주소가 사이트 첫 화면이 아니다' },
    { id: 'm_date', label: '확인일이 최근 며칠 안의 날짜다(「열어 본 날」과 같은 범위)' },
    { id: 'm_insight', label: '「시사점」이 있다' },
    { id: 'm_unsure', label: '「확인 불가」 목록이 있다' },
    { id: 'm_diff', label: '(지난 결과를 넣었을 때) 「지난번과 달라진 것」이 있다' },
  ],
  grant: [
    { id: 'g_table', label: '결과가 표로 정리돼 있다' },
    { id: 'g_url', label: '모든 공고에 원문 주소가 있다' },
    { id: 'g_srcvar', label: '공고마다 원문 주소가 다르다' },
    { id: 'g_srcdeep', label: '원문 주소가 사이트 첫 화면이 아니다' },
    { id: 'g_date', label: '마감일이 날짜(또는 「상시」)로 적혀 있다' },
    { id: 'g_past', label: '마감이 지난 공고가 없다' },
    { id: 'g_min', label: '마감까지 최소 일수보다 적게 남은 공고가 없다' },
    { id: 'g_quote', label: '지원 자격이 공고 문장 인용(따옴표)으로 적혀 있다' },
    { id: 'g_fit', label: '맞는지 판단이 정해진 세 값 가운데 하나다' },
    { id: 'g_lab', label: '기업부설연구소가 걸린 공고의 판단이 우리 조건과 어긋나지 않는다' },
    { id: 'g_certcol', label: '「인증 조건」 칸이 「필수」 · 「우대 · 가점」 · 「없음」으로 나뉘어 적혀 있다' },
    { id: 'g_inno', label: '인증(이노비즈 · 메인비즈 · 벤처기업)이 「필수」로 걸린 공고의 판단이 우리 조건과 어긋나지 않는다' },
    { id: 'g_points', label: '「우대 · 가점」에 공고에 적힌 가점 점수(없으면 「점수 미기재」)가 붙어 있다' },
    { id: 'g_vague', label: '줄여 적은 인증 표기(「혁신형 중소기업」 등)를 풀어 읽지 않고 「인증 종류 불명 표기」로 올렸다' },
    { id: 'g_opened', label: '(AI 가 웹을 직접 열 때) 모든 공고의 열어 본 날이 최근 며칠 안이다' },
    { id: 'g_unsure', label: '「확인 불가」 목록이 있다' },
    { id: 'g_decide', label: '「신청 여부는 담당자가 정합니다」 안내가 있다' },
    { id: 'g_diff', label: '(지난 결과를 넣었을 때) 「지난번과 달라진 것」이 있다' },
  ],
  feature: [
    { id: 'f_table', label: '결과가 표로 정리돼 있다' },
    { id: 'f_count', label: '아이디어가 요청한 수만큼 있다' },
    { id: 'f_scale', label: '난이도 · 효과가 1~5의 정수다' },
    { id: 'f_score', label: '우선순위 점수가 정한 식대로 계산돼 있다' },
    { id: 'f_order', label: '우선순위 점수가 높은 순서로 정렬돼 있다' },
    { id: 'f_stage', label: '영업 단계 칸이 고른 단계 가운데 하나다' },
    { id: 'f_steps', label: '「단계별 어려움」의 단계 수 · 순서가 고른 단계와 같다' },
    { id: 'f_reason', label: '모든 줄에 근거가 적혀 있다' },
    { id: 'f_dup', label: '지금 있는 기능과 이름이 같은 제안이 없다' },
    { id: 'f_diff', label: '(지난 결과를 넣었을 때) 「지난번과 달라진 것」이 있다' },
  ],
};

/**
 * 규칙으로는 볼 수 없어 사람이 확인해야 하는 것 — 검증 통과 표시와 따로 보여 준다.
 * (주소가 실제로 열리는지, 그 페이지에 그 내용이 있는지는 이 앱이 확인하지 못한다.)
 */
export const HUMAN_CHECKS: Record<AgentId, string[]> = {
  market: [
    '근거 주소가 실제로 열리고, 그 경쟁사의 페이지가 맞는지',
    '그 페이지에 「바뀐 것」의 내용이 실제로 적혀 있는지',
    '확인일이 그 페이지에 적힌 날짜 · 기간과 어긋나지 않는지',
  ],
  grant: [
    '공고 원문 주소가 실제로 열리고, 그 공고의 상세 페이지가 맞는지',
    '마감일 · 지원 자격 문장이 원문과 같은지',
    '「맞음」으로 나온 공고의 자격을 우리 회사 서류로 채울 수 있는지',
    '기업부설연구소 · 이노비즈 · 메인비즈 · 벤처기업 확인이 걸린 공고는 인정서 · 인증서 · 확인서의 유효기간이 공고의 조건에 맞는지',
    '「인증 조건」 칸의 「필수」 · 「우대 · 가점」 구분이 공고 원문과 같은지',
    '「우대 · 가점」에 옮긴 가점 점수가 공고 원문에 적힌 값과 같은지(원문에 없으면 「점수 미기재」)',
    '「인증 종류 불명 표기」로 올린 공고는 원문이나 주관 기관에 어느 인증인지 물어 확인했는지',
  ],
  feature: [
    '아이디어가 우리 제품과 고객의 영업 방식에 맞는지',
    '난이도 · 효과 점수가 개발 · 영업 담당자가 보기에 납득되는지',
  ],
};

const DIFF_FIX = '맨 끝에 「지난번과 달라진 것」 제목을 달고 새로 생긴 것 · 사라진 것 · 바뀐 것을 나눠 적어줘.';
const hasDiff = (t: string) => t.includes('지난번과 달라진 것');
const norm = (s: string) => s.replace(/\s/g, '').toLowerCase();

export function marketChecks(ctx: { names: string[]; views: string[]; usePrev: boolean; today?: string; openDays?: number }): Check[] {
  const views = ctx.views.map(norm);
  const days = ctx.openDays ?? OPEN_DAYS;
  // 5차(요청자 답 2026-12-10): 확인일도 「열어 본 날」과 같이 조사하는 날부터 최근 N일 안. 오늘을 모르면(시험의 옛 호출) 날짜인지만 본다.
  const dateOk = (d: string | null) => d != null && (!ctx.today || openedOk(d, ctx.today, days));
  const range = ctx.today ? `${openFrom(ctx.today, days)} ~ ${ctx.today}` : '';
  const list: Check[] = [
    { id: 'm_table', label: '결과가 표로 정리돼 있다', test: (t) => hasTable(t) && parseMarket(t).length > 0, fix: '「경쟁사 | 관점 | 바뀐 것 | 근거 주소 | 확인일」 열을 가진 마크다운 표로 정리해줘.' },
    { id: 'm_names', label: `고른 경쟁사 ${ctx.names.length}곳의 이름이 모두 나온다`, test: (t) => ctx.names.length > 0 && ctx.names.every((x) => norm(t).includes(norm(x))), fix: `빠진 경쟁사가 있어. ${ctx.names.join(', ')} 를 모두 1줄 이상 넣어줘. 찾은 것이 없으면 바뀐 것 칸에 「확인된 변화 없음」, 근거 주소 칸에 「${NO_SOURCE}」라고 적어줘.` },
    { id: 'm_count', label: `조사한 경쟁사가 ${MARKET_MIN}~${MARKET_MAX}곳이다`, test: (t) => { const k = new Set(parseMarket(t).map((r) => norm(r.name)).filter(Boolean)).size; return k >= MARKET_MIN && k <= MARKET_MAX; }, fix: `표에 나온 경쟁사 수가 ${MARKET_MIN}~${MARKET_MAX}곳을 벗어났어. 내가 준 경쟁사 목록만, 빠짐없이 넣어줘. 목록에 없는 회사는 빼줘.` },
    { id: 'm_view', label: `관점 칸이 ${ctx.views.join(' / ')} 가운데 하나다`, test: (t) => { const r = parseMarket(t); return r.length > 0 && views.length > 0 && r.every((x) => views.includes(norm(x.view))); }, fix: `관점 칸에는 ${ctx.views.map((v) => `「${v}」`).join(' ')} 가운데 하나만, 글자 그대로 적어줘.` },
    { id: 'm_url', label: '근거 주소가 하나 이상 있다(모두 「확인 불가」가 아니다)', test: (t) => parseMarket(t).some((x) => x.url), fix: '근거 주소(https://…)가 하나도 없어. 웹 검색으로 그 내용이 적힌 페이지를 열어 보고 전체 주소를 적어줘. 검색을 할 수 없는 상태라면 표를 채우지 말고 그렇다고 알려줘.' },
    { id: 'm_rowsrc', label: '표의 모든 줄에 근거 주소(또는 「확인 불가」)가 있다', test: (t) => { const r = parseMarket(t); return r.length > 0 && r.every((x) => x.url || x.unsure); }, fix: `근거 주소가 빈 줄이 있어. 주소를 채우고, 찾지 못한 줄은 근거 주소 칸에 「${NO_SOURCE}」라고 적어줘. 주소를 지어내지 말아줘.` },
    { id: 'm_srcvar', label: '주소 하나를 여러 경쟁사의 근거로 돌려 쓰지 않았다', test: (t) => { const r = parseMarket(t); if (!r.length) return false; const by = new Map<string, Set<string>>(); for (const x of r) if (x.url) by.set(x.url, (by.get(x.url) ?? new Set()).add(norm(x.name))); return [...by.values()].every((s) => s.size === 1); }, fix: `같은 주소가 서로 다른 경쟁사의 근거로 쓰였어. 줄마다 그 경쟁사의 그 내용이 적힌 페이지 주소를 따로 적어줘. 찾지 못한 줄은 「${NO_SOURCE}」라고 적어줘.` },
    { id: 'm_srcdeep', label: '근거 주소가 사이트 첫 화면이 아니다', test: (t) => { const r = parseMarket(t); return r.length > 0 && r.every((x) => !x.url || !isRootUrl(x.url)); }, fix: `근거 주소가 사이트 첫 화면인 줄이 있어. 그 내용이 실제로 적힌 페이지(요금표 · 공지 · 보도자료 등)의 주소로 바꿔줘. 그런 페이지를 찾지 못했으면 「${NO_SOURCE}」라고 적어줘.` },
    { id: 'm_date', label: ctx.today ? `확인일이 최근 ${days}일 안이다(${range})` : '확인일이 날짜로 적혀 있다', test: (t) => { const r = parseMarket(t); return r.length > 0 ? r.every((x) => dateOk(x.date)) : hasDate(t); }, fix: ctx.today ? `확인일이 비었거나, 날짜가 아니거나, 오늘(${ctx.today})보다 뒤이거나, ${days}일보다 오래된 줄이 있어. 모든 줄의 확인일을 YYYY-MM-DD 로, ${openFrom(ctx.today, days)}부터 오늘까지의 날짜로 적어줘. 그보다 전에 확인한 내용은 그 페이지를 지금 다시 열어 보고 날짜를 새로 적어줘. 근거가 「${NO_SOURCE}」인 줄은 찾아본 날을 적어줘.` : '모든 줄의 확인일을 YYYY-MM-DD 로 적어줘. 근거가 「확인 불가」인 줄은 찾아본 날을 적어줘.' },
    { id: 'm_insight', label: '「시사점」이 있다', test: (t) => t.includes('시사점'), fix: '표 아래에 「시사점」 제목을 달고 우리 제품에 주는 의미를 3개 이내로 적어줘.' },
    { id: 'm_unsure', label: `「${NO_SOURCE}」 목록이 있다`, test: (t) => { const rest = t.split('\n').filter((l) => !l.includes('|')).join('\n'); return isNoSource(rest); }, fix: `맨 끝에 「${NO_SOURCE}」 제목을 달고 찾지 못한 항목을 적어줘. 없으면 「없음」이라고 적어줘.` },
  ];
  if (ctx.usePrev) list.push({ id: 'm_diff', label: '「지난번과 달라진 것」이 있다', test: hasDiff, fix: DIFF_FIX });
  return list;
}

type CertRow = { lab: boolean; fit: string; inno?: boolean; either?: boolean };
/**
 * 연구소 보유가 걸린 공고인데, 우리 회사가 「보유」가 아니면서 「맞음」으로 판단한 줄.
 * 자격이 「연구소 또는 이노비즈」처럼 둘 중 하나면 되는 문장이고 다른 쪽을 보유하고 있으면 어긋난 것이 아니다.
 */
export const labConflict = (row: CertRow, lab: Lab, inno: Lab = '') =>
  row.lab && lab !== '있음' && row.fit === '맞음' && !(row.inno && row.either && inno === '있음');
/** 이노비즈 인증 보유가 걸린 공고인데, 우리 회사가 「보유」가 아니면서 「맞음」으로 판단한 줄 */
export const innoConflict = (row: CertRow, inno: Lab, lab: Lab = '') =>
  !!row.inno && inno !== '있음' && row.fit === '맞음' && !(row.lab && row.either && lab === '있음');

/** 우리 회사의 보유 여부 — 기업부설연구소와 인증 세 가지 */
export type Own = { lab: Lab } & Record<CertId, Lab>;
export type OwnKey = 'lab' | CertId;
type NeedRow = { lab: boolean; fit: string; either: boolean; certs: Record<CertId, CertNeed> };
/**
 * 4차 — 「맞음」으로 판단한 줄에서, 「필수」로 걸렸는데 우리 회사가 「보유」가 아닌 것(연구소 · 인증 세 가지).
 * 「~ 또는 ~」 문장이면 걸린 것 가운데 하나라도 보유하면 어긋나지 않는다(3차의 연구소 · 이노비즈 규칙을 그대로 넓혔다).
 * 「우대 · 가점」으로만 걸린 인증은 여기에 들지 않는다 — 없어도 신청할 수 있다.
 */
export function certConflicts(row: NeedRow, own: Own): OwnKey[] {
  if (row.fit !== '맞음') return [];
  const req: OwnKey[] = [...(row.lab ? ['lab' as const] : []), ...CERTS.filter((c) => row.certs[c.id] === '필수').map((c) => c.id)];
  if (!req.length) return [];
  if (row.either && req.some((k) => own[k] === '있음')) return [];
  return req.filter((k) => own[k] !== '있음');
}
/** 「우대 · 가점」으로 걸린 인증 가운데 우리 회사가 「보유」가 아닌 것 — 신청은 할 수 있지만 그 가점은 없다(검증에서 걸리지 않고 표시만 한다). */
export const noBonus = (row: { certs: Record<CertId, CertNeed> }, own: Own): CertId[] =>
  CERTS.filter((c) => row.certs[c.id] === '우대' && own[c.id] !== '있음').map((c) => c.id);
/** 인증 조건 칸에 보여 줄 글 — 「이노비즈 필수」 「메인비즈 우대 · 가점」 */
export const needText = (certs: Record<CertId, CertNeed>): string[] =>
  CERTS.filter((c) => certs[c.id] !== '').map((c) => `${c.short} ${NEED_LABEL[certs[c.id]]}`);

export function grantChecks(ctx: { today: string; minDays: number; lab: Lab; inno?: Lab; main?: Lab; venture?: Lab; web?: boolean; openDays?: number; usePrev: boolean }): Check[] {
  const rows = (t: string) => parseGrants(t, ctx.today);
  const own: Own = { lab: ctx.lab, inno: ctx.inno ?? '', main: ctx.main ?? '', venture: ctx.venture ?? '' };
  const days = ctx.openDays ?? OPEN_DAYS;
  const other = (mine: Lab) => (mine === '없음' ? '「안 맞음」(다른 길이 공고에 적혀 있으면 「확인 필요」)' : '「확인 필요」');
  const ownText = CERTS.map((c) => `${c.name}${c.id === 'venture' ? '는' : '은'} 「${LAB_LABEL[own[c.id]]}」`).join(', ');
  const list: Check[] = [
    { id: 'g_table', label: '결과가 표로 정리돼 있다', test: (t) => hasTable(t) && rows(t).length > 0, fix: '「사업명 | 주관 기관 | 마감일 | 지원 자격 | 인증 조건 | 우리 조건과 맞는지 | 공고 원문 주소」 열을 가진 마크다운 표로 정리해줘.' },
    { id: 'g_url', label: '모든 공고에 원문 주소가 있다', test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => x.url); }, fix: `공고 원문 주소가 빈 줄이 있어. 그 공고의 상세 페이지 주소(https://…)를 적고, 주소를 찾지 못한 공고는 표에서 빼서 「${NO_SOURCE}」 목록으로 옮겨줘. 주소를 지어내지 말아줘.` },
    { id: 'g_srcvar', label: '공고마다 원문 주소가 다르다', test: (t) => { const u = rows(t).map((x) => x.url).filter(Boolean); return rows(t).length > 0 && new Set(u).size === u.length; }, fix: `같은 주소가 여러 공고에 쓰였어. 공고마다 그 공고의 상세 페이지 주소를 따로 적어줘. 찾지 못한 공고는 표에서 빼서 「${NO_SOURCE}」 목록으로 옮겨줘.` },
    { id: 'g_srcdeep', label: '원문 주소가 사이트 첫 화면이 아니다', test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => !x.url || !isRootUrl(x.url)); }, fix: '원문 주소가 사이트 첫 화면인 줄이 있어. 그 공고의 상세 페이지 주소로 바꿔줘.' },
    { id: 'g_date', label: '마감일이 날짜(또는 「상시」)로 적혀 있다', test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => x.deadline || x.always); }, fix: '마감일을 YYYY-MM-DD 로 적어줘. 상시 접수면 「상시」, 마감일을 확인하지 못한 공고는 표에서 빼고 「확인 필요」 목록으로 옮겨줘.' },
    { id: 'g_past', label: `마감이 지난 공고가 없다 (오늘 ${ctx.today})`, test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => x.left == null || x.left >= 0); }, fix: `오늘(${ctx.today})보다 마감일이 앞선 공고가 있어. 그 줄을 빼줘.` },
    { id: 'g_quote', label: '지원 자격이 공고 문장 인용(따옴표)으로 적혀 있다', test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => /["“”「『']/.test(x.quote) || isNoSource(x.quote)); }, fix: `지원 자격은 요약하지 말고 공고에 적힌 문장을 따옴표("…")로 묶어 그대로 옮겨줘. 원문에서 찾지 못했으면 「${NO_SOURCE}」라고 적어줘.` },
    { id: 'g_fit', label: `맞는지 판단이 「${FIT_VALUES.join(' / ')}」 가운데 하나다`, test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => FIT_VALUES.includes(x.fit)); }, fix: `우리 조건과 맞는지 칸에는 「${FIT_VALUES.join('」 「')}」 가운데 하나만 적어줘. 설명은 「확인 필요」 목록으로 옮겨줘.` },
    // 4차(요청자 답): 「우대 · 가점」으로만 적힌 공고는 「필수」와 나눠 적게 한다. 자격 문장에 인증 이름이 보이는데 칸에 없으면 떨어진다.
    { id: 'g_certcol', label: '「인증 조건」 칸이 「필수」 · 「우대 · 가점」 · 「없음」으로 나뉘어 적혀 있다', test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => x.certOk && x.certMiss.length === 0); }, fix: `「인증 조건」 칸이 없거나, 비었거나, 정해진 값이 아닌 줄이 있어. 공고에 이노비즈(「기술혁신형 중소기업」 표기 포함) · 메인비즈(「경영혁신형 중소기업」 표기 포함) · 벤처기업 확인이 걸려 있으면 「이노비즈: 필수」 「벤처기업: 우대 · 가점」처럼 인증 이름과 값을 적어줘. 없으면 신청할 수 없는 조건은 「필수」, 없어도 신청할 수 있는 우대 · 가점은 「우대 · 가점」이야. 하나도 걸려 있지 않으면 「없음」이라고 적고, 「중소 · 벤처기업 대상」처럼 인증 이름이 보이는데 인증 조건이 아닌 뜻이면 「벤처기업 인증 조건 없음」이라고 적어줘.` },
    { id: 'g_lab', label: `기업부설연구소가 걸린 공고의 판단이 우리 조건(${LAB_LABEL[ctx.lab]})과 어긋나지 않는다`, test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => !certConflicts(x, own).includes('lab')); }, fix: `자격에 기업부설연구소(연구개발전담부서) 보유가 걸려 있는데 「맞음」으로 적은 공고가 있어. 우리 회사의 기업부설연구소는 「${LAB_LABEL[ctx.lab]}」이야. 그 줄의 판단을 ${other(ctx.lab)}로 바꿔줘.` },
    { id: 'g_inno', label: `인증이 「필수」로 걸린 공고의 판단이 우리 조건(${CERTS.map((c) => `${c.short} ${LAB_LABEL[own[c.id]]}`).join(' · ')})과 어긋나지 않는다`, test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => !certConflicts(x, own).some((k) => k !== 'lab')); }, fix: `인증 보유가 「필수」로 걸려 있는데 「맞음」으로 적은 공고가 있어. 우리 회사의 ${ownText}야. 「보유」가 아닌 인증이 필수인 줄은, 그 인증이 「미보유」면 판단을 「안 맞음」(다른 길이 공고에 적혀 있으면 「확인 필요」)으로, 「알려 주지 않음」이면 「확인 필요」로 바꿔줘. 「우대 · 가점」으로만 걸린 인증은 없어도 신청할 수 있으니 그것 때문에 판단을 바꾸지는 말아줘.` },
    // 5차(요청자 답): 우대 · 가점에는 공고에 적힌 점수만, 없으면 「점수 미기재」. 줄여 적은 인증 표기는 풀어 읽지 않고 「인증 종류 불명 표기」로 올린다.
    { id: 'g_points', label: `「우대 · 가점」에 가점 점수(없으면 「${NO_POINTS}」)가 붙어 있다`, test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => x.pointsMiss.length === 0); }, fix: `「인증 조건」 칸에 「우대 · 가점」으로 적은 인증에 점수가 없어. 공고에 가점 점수가 적혀 있으면 「메인비즈: 우대 · 가점 2점」처럼 그 점수를 그대로 붙이고, 공고에 점수가 적혀 있지 않으면 「메인비즈: 우대 · 가점(${NO_POINTS})」로 적어줘. 점수를 짐작해 적지 말아줘.` },
    { id: 'g_vague', label: `줄여 적은 인증 표기를 풀어 읽지 않고 「${VAGUE_CERT}」로 올렸다`, test: (t) => { const r = rows(t); if (!r.length) return false; const rest = t.split('\n').filter((l) => !l.includes('|') && l.replace(/\s/g, '').includes(VAGUE_CERT.replace(/\s/g, ''))).map(norm); return r.every((x) => !x.vague.length || (x.guessed.length === 0 && rest.some((l) => l.includes(norm(x.name))))); }, fix: `지원 자격에 「혁신형 중소기업」처럼 어느 인증인지 알 수 없게 줄여 적힌 공고가 있어. 그 표기를 이노비즈 · 메인비즈로 풀어 읽지 말고(인증 조건 칸에 넣지 말고), 「확인 필요」 목록에 「${VAGUE_CERT}: (사업명) — "(공고의 표기)"」로 한 줄씩 적어줘.` },
    { id: 'g_unsure', label: `「${NO_SOURCE}」 목록이 있다`, test: (t) => t.split('\n').filter((l) => !l.includes('|')).join('\n').replace(/\s/g, '').includes(NO_SOURCE.replace(/\s/g, '')), fix: `「확인 필요」 목록 아래에 「${NO_SOURCE}」 제목을 달고, 원문 주소를 찾지 못해 표에 넣지 못한 공고를 사업명만 적어줘. 없으면 「없음」이라고 적어줘.` },
    { id: 'g_decide', label: '「신청 여부는 담당자가 정합니다」 안내가 있다', test: (t) => /신청 여부[^\n]{0,20}(담당자|사람)/.test(t), fix: '맨 끝 줄에 「신청 여부는 담당자가 정합니다」라고 적어줘. 신청을 권하거나 말리는 문장은 빼줘.' },
  ];
  // 4차(요청자 답): 「열어 본 날」은 조사하는 날부터 최근 N일 안(처음 값 7일, 「Harness 설정」에서 고친다). 오늘보다 뒤인 날도 받지 않는다.
  if (ctx.web) list.splice(4, 0, { id: 'g_opened', label: `모든 공고의 열어 본 날이 최근 ${days}일 안이다(${openFrom(ctx.today, days)} ~ ${ctx.today})`, test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => x.opened != null && openedOk(x.opened, ctx.today, days)); }, fix: `「열어 본 날」 칸이 비었거나, 날짜가 아니거나, 오늘(${ctx.today})보다 뒤이거나, ${days}일보다 오래된 줄이 있어. 공고마다 네가 그 공고 원문 페이지를 직접 열어 본 날을 YYYY-MM-DD 로 적어줘. ${openFrom(ctx.today, days)}보다 전에 열어 본 공고는 지금 다시 열어 보고 날짜를 새로 적어줘. 열어 보지 않은 공고는 표에서 빼서 「${NO_SOURCE}」 목록으로 옮겨줘.` });
  if (ctx.minDays > 0) list.splice(list.findIndex((c) => c.id === 'g_past') + 1, 0, { id: 'g_min', label: `마감까지 ${ctx.minDays}일보다 적게 남은 공고가 없다`, test: (t) => { const r = rows(t); return r.length > 0 && r.every((x) => x.left == null || x.left >= ctx.minDays); }, fix: `마감까지 ${ctx.minDays}일보다 적게 남은 공고가 있어. 그 줄을 빼줘.` });
  if (ctx.usePrev) list.push({ id: 'g_diff', label: '「지난번과 달라진 것」이 있다', test: hasDiff, fix: DIFF_FIX });
  return list;
}

export function featureChecks(ctx: { count: number; stages: string[]; existing: string[]; usePrev: boolean }): Check[] {
  const inScale = (n: number | null) => n != null && Number.isInteger(n) && n >= 1 && n <= 5;
  const stages = ctx.stages.map(norm);
  const list: Check[] = [
    { id: 'f_table', label: '결과가 표로 정리돼 있다', test: (t) => hasTable(t) && parseFeatures(t).length > 0, fix: '「순위 | 기능 | 영업 단계 | 푸는 문제 | 필요한 데이터 | 난이도 | 효과 | 우선순위 점수 | 근거」 열을 가진 마크다운 표로 정리해줘.' },
    { id: 'f_count', label: `아이디어가 ${ctx.count}개 이상 있다`, test: (t) => parseFeatures(t).length >= ctx.count, fix: `아이디어가 모자라. 표를 ${ctx.count}줄로 채워줘.` },
    { id: 'f_scale', label: '난이도 · 효과가 1~5의 정수다', test: (t) => { const r = parseFeatures(t); return r.length > 0 && r.every((x) => inScale(x.diff) && inScale(x.effect)); }, fix: '난이도와 효과는 1~5의 정수로만 적어줘.' },
    { id: 'f_score', label: '우선순위 점수가 「효과 × 2 − 난이도」로 계산돼 있다', test: (t) => { const r = parseFeatures(t); return r.length > 0 && r.every((x) => x.given != null && x.score != null && x.given === x.score); }, fix: `우선순위 점수가 식과 다른 줄이 있어. ${PRIORITY_RULE} 로 모든 줄을 다시 계산해줘.` },
    { id: 'f_order', label: '우선순위 점수가 높은 순서로 정렬돼 있다', test: (t) => { const r = parseFeatures(t); return r.length > 0 && isSorted(r); }, fix: '표를 우선순위 점수가 높은 순서로 다시 정렬하고 순위를 새로 매겨줘. 점수가 같으면 난이도가 낮은 것을 앞에 둬줘.' },
    { id: 'f_stage', label: `영업 단계 칸이 ${ctx.stages.join(' / ')} 가운데 하나다`, test: (t) => { const r = parseFeatures(t); return r.length > 0 && r.every((x) => stages.includes(norm(x.stage))); }, fix: `영업 단계 칸에는 ${ctx.stages.map((s) => `「${s}」`).join(' ')} 가운데 하나만, 글자 그대로 적어줘. 옛 이름이나 다른 말로 바꿔 적지 말아줘.` },
    { id: 'f_steps', label: `「${STEPS_TITLE}」에 고른 ${ctx.stages.length}단계가 순서대로 한 줄씩 있다`, test: (t) => { const got = parseSteps(t).map(norm); return got.length === stages.length && got.every((g, i) => g === stages[i]); }, fix: `「${STEPS_TITLE}」 절의 단계 수나 순서가 내가 준 단계와 달라. 표 아래에 「${STEPS_TITLE}」 제목을 달고 ${ctx.stages.map((s) => `「${s}」`).join(' → ')} 순서로 ${ctx.stages.length}줄, 한 줄에 「- 단계 이름: 그 단계의 어려움 1문장」으로 적어줘. 단계를 더하거나 빼거나 이름을 바꾸지 말아줘.` },
    { id: 'f_reason', label: '모든 줄에 근거가 적혀 있다', test: (t) => { const r = parseFeatures(t); return r.length > 0 && r.every((x) => minLen(6)(x.reason)); }, fix: '근거 칸이 빈 줄이 있어. 어떤 영업 단계의 어떤 어려움에서 나온 아이디어인지 1문장으로 적어줘.' },
    { id: 'f_dup', label: '지금 있는 기능과 이름이 같은 제안이 없다', test: (t) => { const r = parseFeatures(t); const ex = ctx.existing.map(norm).filter(Boolean); return r.length > 0 && r.every((x) => !ex.includes(norm(x.name))); }, fix: '지금 제품에 이미 있는 기능과 같은 제안이 있어. 그 줄을 다른 아이디어로 바꿔줘.' },
  ];
  if (ctx.usePrev) list.push({ id: 'f_diff', label: '「지난번과 달라진 것」이 있다', test: hasDiff, fix: DIFF_FIX });
  return list;
}

/** 「Harness 설정」에서 꺼 둔 기준을 뺀다. */
export const activeChecks = (checks: Check[], off: string[]) => checks.filter((c) => !off.includes(c.id));
