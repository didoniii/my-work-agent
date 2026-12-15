import { diffDays, parseDate } from './dates';
import { clean, col, findTable, urlIn } from './mdtable';
import type { CertId, CertNeed } from './types';

const CERT_IDS: CertId[] = ['inno', 'main', 'venture'];

/** 출처를 찾지 못했다는 표시. 지시문은 「확인 불가」로 적게 하고, 1차 때 쓰던 「확인 필요」도 같은 뜻으로 읽는다. */
export const NO_SOURCE = '확인 불가';
export const isNoSource = (s: string) => /확인\s*불가|확인\s*필요/.test(s);
/** 사이트 첫 화면 주소인가(그 내용이 적힌 페이지의 주소가 아니다) */
export const isRootUrl = (u: string) => /^https?:\/\/[^/?#]+\/?(#.*)?$/.test(u.trim());

// ── 시장조사 ──
export type MarketRow = { name: string; view: string; change: string; url: string | null; date: string | null; unsure: boolean };

export function parseMarket(text: string): MarketRow[] {
  const t = findTable(text, ['경쟁사', '회사'], ['근거', '주소', '출처']);
  if (!t) return [];
  const iN = col(t.headers, '경쟁사', '회사'), iV = col(t.headers, '관점', '구분'), iC = col(t.headers, '바뀐', '변화', '내용');
  const iU = col(t.headers, '근거', '주소', '출처'), iD = col(t.headers, '확인일', '날짜');
  return t.rows.map((r) => ({
    name: clean(r[iN] ?? ''),
    view: iV >= 0 ? clean(r[iV] ?? '') : '',
    change: iC >= 0 ? clean(r[iC] ?? '') : '',
    url: urlIn(r[iU] ?? ''),
    date: iD >= 0 ? parseDate(r[iD] ?? '') : null,
    unsure: isNoSource(iU >= 0 ? r[iU] ?? '' : r.join(' ')),   // 근거 주소 칸에 「확인 불가」라고 적은 줄
  }));
}

// ── 정부지원사업 ──
export type GrantRow = {
  name: string; org: string; deadlineRaw: string;
  deadline: string | null;    // 'YYYY-MM-DD'
  always: boolean;            // 상시 접수
  left: number | null;        // 오늘부터 마감까지 남은 날 수
  quote: string; fit: string; url: string | null;
  lab: boolean;               // 자격 문장에 기업부설연구소 · 연구개발전담부서 보유가 걸려 있다
  inno: boolean;              // 3차 — 이노비즈 인증 보유가 「필수」로 걸려 있다(certs.inno === '필수')
  certs: Record<CertId, CertNeed>;   // 4차 — 인증 세 가지가 어떻게 걸려 있는가. 「인증 조건」 칸에 이름이 적혀 있으면 그 값, 아니면 자격 문장에서 읽은 값
  certRaw: string | null;     // 「인증 조건」 칸의 글(칸이 없으면 null — 3차까지의 결과)
  certOk: boolean;            // 그 칸이 정해진 모양으로 적혀 있다(칸이 없으면 false)
  certMiss: CertId[];         // 자격 문장에는 조건으로 보이는데 「인증 조건」 칸에 이름이 없는 인증
  either: boolean;            // 자격 문장이 「~ 또는 ~」처럼 여러 조건 가운데 하나만 채우면 된다고 적혀 있다
  openedRaw: string;          // 3차 — 「열어 본 날」 칸의 글(칸이 없으면 '')
  opened: string | null;      // 그 날짜('YYYY-MM-DD')
  na: CertId[];               // 5차 — 「인증 조건」 칸에 「(인증) 인증 조건 없음」 · 「해당 없음」으로 밝힌 인증(이름은 보이지만 조건이 아닌 뜻)
  points: Partial<Record<CertId, string>>;   // 5차 — 「우대 · 가점」에 붙은 가점 점수(「2점」) 또는 NO_POINTS
  pointsMiss: CertId[];       // 5차 — 칸에 「우대 · 가점」으로 적었는데 점수도 「점수 미기재」도 없는 인증
  vague: string[];            // 5차 — 자격 문장에 어느 인증인지 알 수 없게 줄여 적힌 표기(「혁신형 중소기업」 등)
  guessed: CertId[];          // 5차 — 줄인 표기만 있는데 칸에 이노비즈 · 메인비즈 조건으로 풀어 적은 것(읽지 말라는 답과 어긋남)
};

export const FIT_VALUES = ['맞음', '확인 필요', '안 맞음'];

const LAB_RE = /부설\s*연구소|연구\s*(개발\s*)?전담\s*부서/;
const LAB_NEG = /(연구소|전담\s*부서)[^.。"”]{0,14}(없|미보유|무관|아니어도|불필요|않아도)/;
/** 자격 문장이 연구소 보유를 조건으로 거는가(「없어도 된다」 같은 문장은 조건으로 보지 않는다). */
export const needsLab = (quote: string) => LAB_RE.test(quote) && !LAB_NEG.test(quote);

// 인증 세 가지 — 공고 문장에 그 이름이 적힌 경우만 읽는다. 인증의 요건 · 혜택은 이 앱이 다루지 않는다.
// 4차(요청자 답): 「기술혁신형 중소기업」도 이노비즈로, 「경영혁신형 중소기업」도 메인비즈로 읽는다(띄어쓰기 · 괄호 표기 포함).
const CERT_SRC: Record<CertId, string> = {
  inno: '이노\\s*비즈|inno[\\s-]?biz|기술\\s*혁신\\s*형\\s*(?:\\([^)]{0,20}\\)\\s*)?중소\\s*기업',
  main: '메인\\s*비즈|main[\\s-]?biz|경영\\s*혁신\\s*형\\s*(?:\\([^)]{0,20}\\)\\s*)?중소\\s*기업',
  venture: '벤처\\s*기업|벤처\\s*확인|벤처\\s*인증',
};
/** 기관 이름에 든 「벤처기업」은 인증 조건이 아니다(중소벤처기업부 · 벤처기업협회 등) — 읽기 전에 걷어 낸다. */
const ORG_NAMES = /중소\s*벤처\s*기업\s*(?:부|진흥\s*공단|청)|벤처\s*기업\s*(?:협회|부)/g;
const NEG = '(?:없|미보유|무관|아니어도|불필요|않아도)';
const SOFT = '(?:우대|가점|가산)';
const CERT_RE = Object.fromEntries(CERT_IDS.map((id) => [id, {
  any: new RegExp(CERT_SRC[id], 'i'),
  neg: new RegExp(`(?:${CERT_SRC[id]})(?:(?!필수)[^.。"”]){0,14}${NEG}`, 'i'),
  // 「이노비즈 인증 기업 우대」(이름 뒤) · 「가점 대상: 이노비즈 인증 기업」(이름 앞, 쌍점 · 줄표가 있을 때만).
  // 사이에 「필수」가 끼면 다른 조건의 말이므로 넘어가지 않는다(「벤처기업 확인서 필수, 이노비즈 우대」).
  soft: new RegExp(`(?:${CERT_SRC[id]})(?:(?!필수)[^.。"”]){0,24}${SOFT}|${SOFT}\\s*(?:사항|대상|항목|조건)?\\s*[:：\\-–—]\\s*(?:(?!필수)[^.。"”]){0,12}(?:${CERT_SRC[id]})`, 'i'),
}])) as Record<CertId, { any: RegExp; neg: RegExp; soft: RegExp }>;

/**
 * 자격 문장이 그 인증을 어떻게 거는가 — 「없어도 된다」는 조건이 아니고, 「우대」 · 「가점」은 없어도 신청할 수 있는 조건이다.
 * 이름이 적혀 있고 둘 다 아니면 「필수」로 읽는다.
 */
export function certNeedIn(quote: string, id: CertId): CertNeed {
  const q = quote.replace(ORG_NAMES, ' ');
  const re = CERT_RE[id];
  if (!re.any.test(q) || re.neg.test(q)) return '';
  return re.soft.test(q) ? '우대' : '필수';
}
/** 자격 문장이 이노비즈 인증 보유를 필수 조건으로 거는가(「없어도 된다」 · 「우대」 · 「가점」은 필수가 아니다). */
export const needsInno = (quote: string) => certNeedIn(quote, 'inno') === '필수';

/**
 * 표의 「인증 조건」 칸 읽기(4차). 적는 모양: 「이노비즈: 필수」 「메인비즈: 우대 · 가점」 「벤처기업: 해당 없음」, 여러 개는 쉼표로, 하나도 없으면 「없음」.
 * named = 칸에 이름이 적힌 인증과 그 값('na' = 「해당 없음」 — 자격 문장에 이름은 보이지만 조건이 아니라고 AI 가 밝힌 것).
 * ok = 정해진 모양으로 읽혔는가(빈 칸 · 값이 없는 이름 · 모르는 글은 false).
 */
export type CertCell = { ok: boolean; none: boolean; named: Partial<Record<CertId, CertNeed | 'na'>>; points: Partial<Record<CertId, string | null>> };
export function parseCertCell(cell: string): CertCell {
  const c = clean(cell).replace(ORG_NAMES, ' ');
  const hits = CERT_IDS.map((id) => { const m = c.match(CERT_RE[id].any); return m && m.index != null ? { id, at: m.index, end: m.index + m[0].length } : null; })
    .filter((x): x is { id: CertId; at: number; end: number } => !!x).sort((a, b) => a.at - b.at);
  if (!hits.length) {
    const none = /^[(\[「]?\s*(해당\s*)?없음\s*[)\]」]?\.?$/.test(c) || /^[-—–]$/.test(c);
    return { ok: none, none, named: {}, points: {} };
  }
  const named: CertCell['named'] = {};
  const points: CertCell['points'] = {};
  let ok = true;
  hits.forEach((h, i) => {
    const after = c.slice(h.end, hits[i + 1]?.at ?? c.length);
    if (/없음|무관|조건\s*아님|해당\s*안/.test(after)) named[h.id] = 'na';
    else if (/필수/.test(after)) named[h.id] = '필수';
    else if (new RegExp(SOFT).test(after)) { named[h.id] = '우대'; points[h.id] = pointsIn(after); }
    else ok = false;
  });
  return { ok, none: false, named, points };
}
/**
 * 5차(요청자 답 2026-12-10) — 우대 · 가점의 점수. 공고에 점수가 적혀 있으면 「메인비즈: 우대 · 가점 2점」처럼 옮기고,
 * 없으면 「점수 미기재」라고 적는다. 앱은 점수를 짐작하지 않는다 — 원문과 같은지는 사람 확인 항목이다.
 */
export const NO_POINTS = '점수 미기재';
const POINTS_RE = /(\d+(?:\.\d+)?)\s*점(?!수)/;
const NO_POINTS_RE = /점수\s*(?:미\s*기재|미\s*표기|없음|적혀\s*있지\s*않음)/;
/** 「우대 · 가점」 뒤의 글에서 점수를 읽는다 — 「2점」 · NO_POINTS · 없으면 null */
export function pointsIn(after: string): string | null {
  const m = after.match(POINTS_RE);
  if (m) return `${m[1]}점`;
  return NO_POINTS_RE.test(after) ? NO_POINTS : null;
}

/**
 * 5차(요청자 답 2026-12-10) — 「혁신형 중소기업」처럼 어느 인증인지 알 수 없게 줄여 적은 표기는 읽지 않고
 * 「확인하지 못한 항목」에 이 이름으로 올린다. 「기술혁신형」(이노비즈) · 「경영혁신형」(메인비즈)은 줄인 표기가 아니다.
 */
export const VAGUE_CERT = '인증 종류 불명 표기';
const VAGUE_RE = /(?<!(?:기술|경영)\s*)혁신\s*형\s*(?:\([^)]{0,20}\)\s*)?(?:중소\s*)?기업/g;
/** 자격 문장에서 줄여 적은 인증 표기를 찾는다(적힌 그대로) */
export const vagueIn = (quote: string): string[] => [...new Set((quote.match(VAGUE_RE) ?? []).map((x) => x.replace(/\s+/g, ' ').trim()))];

/** 여러 조건 가운데 하나만 채우면 되는 문장인가 */
export const isEither = (quote: string) => /또는|혹은|이거나|거나\s|중\s*(하나|1\s*개|한\s*가지)/.test(quote);

/** 한 줄의 인증 조건 — 칸에 이름이 적힌 인증은 칸의 값을, 적히지 않은 인증은 자격 문장에서 읽은 값을 쓴다. */
function certsOf(quote: string, cell: string | null): Pick<GrantRow, 'inno' | 'certs' | 'certRaw' | 'certOk' | 'certMiss' | 'na' | 'points' | 'pointsMiss' | 'vague' | 'guessed'> {
  const fromQuote = Object.fromEntries(CERT_IDS.map((id) => [id, certNeedIn(quote, id)])) as Record<CertId, CertNeed>;
  const vague = vagueIn(quote);
  const parsed = cell == null ? null : parseCertCell(cell);
  const certs = Object.fromEntries(CERT_IDS.map((id) => {
    const v = parsed?.named[id];
    return [id, v == null ? fromQuote[id] : v === 'na' ? '' : v];
  })) as Record<CertId, CertNeed>;
  return {
    inno: certs.inno === '필수', certs,
    certRaw: cell == null ? null : clean(cell),
    certOk: !!parsed?.ok,
    certMiss: parsed ? CERT_IDS.filter((id) => fromQuote[id] !== '' && parsed.named[id] == null) : [],
    na: parsed ? CERT_IDS.filter((id) => parsed.named[id] === 'na') : [],
    points: parsed ? Object.fromEntries(CERT_IDS.filter((id) => parsed.points[id]).map((id) => [id, parsed.points[id] as string])) : {},
    pointsMiss: parsed ? CERT_IDS.filter((id) => parsed.named[id] === '우대' && !parsed.points[id]) : [],
    vague,
    // 줄인 표기만 보이는 문장인데(인증 이름이 따로 적혀 있지 않은데) 칸에 이노비즈 · 메인비즈 조건으로 적었다 = 풀어 읽은 것
    guessed: parsed && vague.length ? (['inno', 'main'] as CertId[]).filter((id) => fromQuote[id] === '' && (parsed.named[id] === '필수' || parsed.named[id] === '우대')) : [],
  };
}

export function parseGrants(text: string, today: string): GrantRow[] {
  const t = findTable(text, ['마감'], ['사업', '공고']);
  if (!t) return [];
  const iN = col(t.headers, '사업명', '공고명', '사업', '공고');
  const iO = col(t.headers, '기관', '주관');
  const iD = col(t.headers, '마감');
  const iQ = col(t.headers, '자격');
  const iF = col(t.headers, '맞는지', '적합', '판단');
  const iU = col(t.headers, '주소', '원문', '링크', 'URL', 'url');
  const iOp = col(t.headers, '열어본', '열람', '확인일');
  const iC = col(t.headers, '인증');
  const rows = t.rows.map((r) => {
    const raw = clean(r[iD] ?? '');
    const deadline = parseDate(raw);
    const quote = iQ >= 0 ? clean(r[iQ] ?? '') : '';
    return {
      name: clean(r[iN] ?? ''),
      org: iO >= 0 ? clean(r[iO] ?? '') : '',
      deadlineRaw: raw,
      deadline,
      always: !deadline && /상시|수시/.test(raw),
      left: deadline ? diffDays(today, deadline) : null,
      quote,
      fit: iF >= 0 ? clean(r[iF] ?? '') : '',
      url: urlIn(iU >= 0 ? r[iU] ?? '' : r.join(' ')),
      lab: needsLab(quote),
      ...certsOf(quote, iC >= 0 ? r[iC] ?? '' : null),
      either: isEither(quote),
      openedRaw: iOp >= 0 ? clean(r[iOp] ?? '') : '',
      opened: iOp >= 0 ? parseDate(r[iOp] ?? '') : null,
    };
  });
  // 마감이 가까운 것부터, 날짜가 없는 줄은 뒤로
  return rows.sort((a, b) => (a.left ?? Infinity) - (b.left ?? Infinity));
}

// ── AI 기능 기획 ──
export type FeatureRow = {
  name: string; stage: string; problem: string; data: string;
  diff: number | null; effect: number | null;
  given: number | null;       // AI 가 적은 우선순위 점수
  score: number | null;       // 앱이 다시 계산한 점수
  reason: string;
};

/** 우선순위 점수 = 효과 × 2 − 난이도. 지시문에 같은 식을 적는다. */
export const priorityScore = (effect: number, diff: number) => effect * 2 - diff;
export const PRIORITY_RULE = '우선순위 점수 = 효과 × 2 − 난이도 (점수가 같으면 난이도가 낮은 것이 앞)';

const int = (s: string): number | null => {
  const m = clean(s).match(/^-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

/** 표를 적힌 순서 그대로 읽는다(정렬하지 않는다). */
export function parseFeatures(text: string): FeatureRow[] {
  const t = findTable(text, ['난이도'], ['효과']);
  if (!t) return [];
  const iN = col(t.headers, '기능', '아이디어'), iS = col(t.headers, '단계'), iP = col(t.headers, '문제');
  const iDt = col(t.headers, '데이터'), iDf = col(t.headers, '난이도'), iE = col(t.headers, '효과');
  const iG = col(t.headers, '점수'), iR = col(t.headers, '근거', '이유');
  return t.rows.map((r) => {
    const diff = int(r[iDf] ?? ''), effect = int(r[iE] ?? '');
    return {
      name: clean(r[iN] ?? ''),
      stage: iS >= 0 ? clean(r[iS] ?? '') : '',
      problem: iP >= 0 ? clean(r[iP] ?? '') : '',
      data: iDt >= 0 ? clean(r[iDt] ?? '') : '',
      diff, effect,
      given: iG >= 0 ? int(r[iG] ?? '') : null,
      score: diff != null && effect != null ? priorityScore(effect, diff) : null,
      reason: iR >= 0 ? clean(r[iR] ?? '') : '',
    };
  });
}

/** 「단계별 어려움」 절의 제목 — 지시문과 검증이 같은 말을 쓴다. */
export const STEPS_TITLE = '단계별 어려움';

/**
 * 「단계별 어려움」 절에서 단계 이름을 적힌 순서대로 읽는다(한 줄에 한 단계: 「- 단계 이름: 어려움」).
 * 절이 없으면 빈 목록. 다음 제목이나 표가 나오면 거기서 끝난다.
 */
export function parseSteps(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const start = lines.findIndex((l) => !l.includes('|') && l.replace(/\s/g, '').includes(STEPS_TITLE.replace(/\s/g, '')));
  if (start < 0) return [];
  const out: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) continue;
    if (/^#{1,6}\s/.test(l) || l.includes('|') || /^(\*\*|__)[^*_]+(\*\*|__)$/.test(l)) break;      // 다음 제목 · 표
    const m = l.match(/^(?:[-*•·]|\d+[.)])\s*(.+)$/);
    if (!m) { if (out.length) break; continue; }
    const name = clean(m[1]).split(/\s*(?::|：|—|–|\s-\s)\s*/)[0];
    if (name) out.push(name.trim());
  }
  return out;
}

/** 점수 높은 순, 같으면 난이도 낮은 순. 점수를 못 읽은 줄은 뒤로. */
export function sortFeatures(rows: FeatureRow[]): FeatureRow[] {
  return [...rows].sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) || (a.diff ?? Infinity) - (b.diff ?? Infinity));
}

export const isSorted = (rows: FeatureRow[]) => {
  const s = sortFeatures(rows);
  return rows.every((r, i) => r.score === s[i].score);
};
