import { addDays } from '../lib/io';
import { priorityScore } from '../domain/parse';
import { NO_POINTS, NO_SOURCE, STEPS_TITLE, VAGUE_CERT } from '../domain/parse';
import type { Defaults } from '../domain/upgrade';
import { DEFAULT_STAGES, GRANT_MIN_DAYS, MARKET_VIEWS, OPEN_DAYS, type Company, type FeatureInput, type GrantInput, type Harness, type Lab, type MarketInput } from '../domain/types';

// 예시는 모두 가상 값이다. 실제 회사 · 경쟁사 · 공고 이름을 넣지 않는다(쓰는 사람이 자기 값으로 바꾼다).
export const SAMPLE_COMPANY: Company = {
  intro: '중소 제조 · 유통 기업의 영업팀이 쓰는 B2B SaaS CRM 을 만드는 가상 A사',
  industries: ['제조', '유통 · 도매', 'IT 서비스'],
  headcount: '30명',
  years: '6년',
  region: '서울',
  revenue: '',
  lab: '',
  inno: '',
  main: '',
  venture: '',
  // 한 번에 5~8곳을 본다(요청자 답 2026-12-09) — 예시는 여섯 곳
  competitors: ['B', 'C', 'D', 'E', 'F', 'G'].map((x, i) => ({ id: 'c' + (i + 1), name: `가상 ${x}사`, url: '' })),
  features: ['고객 · 거래처 관리', '영업 기회(파이프라인) 관리', '견적서 작성', '활동 기록(전화 · 방문 · 메일)', '영업 보고서'],
  stages: DEFAULT_STAGES,
};

export const EMPTY_COMPANY: Company = { intro: '', industries: [], headcount: '', years: '', region: '', revenue: '', lab: '', inno: '', main: '', venture: '', competitors: [], features: [], stages: DEFAULT_STAGES };

/** 1차 때의 문장 — 저장된 설정에 남아 있으면 「Harness 설정」이 새 문장으로 바꿀지 묻는다(스스로 바꾸지 않는다). */
export const MARK_V1 = '찾지 못했거나 불확실한 것은 「확인 필요」라고 적어줘. 빈칸을 그럴듯한 말로 채우지 말아줘.';
export const MARK_V2 = `찾지 못한 것은 「${NO_SOURCE}」, 찾았지만 불확실한 것은 「확인 필요」라고 적어줘. 빈칸을 그럴듯한 말로 채우지 말아줘.`;

export const DEFAULT_HARNESS: Harness = {
  ban: [
    '확인하지 못한 내용을 사실처럼 쓰지 말아줘. 지어낸 회사 · 사업 · 수치 · 주소는 넣지 말아줘.',
    '우리 회사 내부 자료나 고객 정보를 물어보거나 넣으려 하지 말아줘.',
    '요청한 범위 밖의 주제로 넓히지 말아줘.',
  ],
  mark: [
    '추정한 내용은 문장 앞에 「추정」이라고 표시해줘.',
    MARK_V2,
  ],
  source: [
    '모든 사실에는 그 내용이 실제로 적힌 페이지의 전체 주소(https://…)를 근거로 붙여줘.',
    '공식 사이트 · 공고 원문 같은 1차 자료를 먼저 쓰고, 블로그 · 커뮤니티 글만으로는 쓰지 말아줘.',
    '검색을 할 수 없는 상태라면 주소를 만들어 내지 말고, 검색할 수 없다고 먼저 알려줘.',
  ],
  permissions: [
    { id: 'p1', action: '공개된 웹 자료 찾기 · 읽기', level: 'AUTO' },
    { id: 'p2', action: '표 · 요약 초안 쓰기', level: 'AUTO' },
    { id: 'p3', action: '조사 범위(경쟁사 · 분야 · 기간) 넓히기', level: 'ASK' },
    { id: 'p4', action: '지원사업 신청 여부 정하기', level: 'ASK' },
    { id: 'p5', action: '개발 우선순위 확정하기', level: 'ASK' },
    { id: 'p6', action: '외부로 메일 · 문의 보내기', level: 'DENY' },
    { id: 'p7', action: '가격 · 자격 · 마감일을 짐작해서 채우기', level: 'DENY' },
  ],
  maxRetry: 2,
  off: { market: [], grant: [], feature: [] },
  web: true,      // 팀의 AI 는 웹 검색과 페이지 열람을 실제로 한다(요청자 답 3차)
  openDays: OPEN_DAYS,      // 「열어 본 날」은 최근 7일 안(요청자 답 4차)
};

export const DEFAULT_MARKET: MarketInput = { picked: SAMPLE_COMPANY.competitors.map((c) => c.id), period: '최근 1주', views: MARKET_VIEWS, usePrev: false };
export const DEFAULT_GRANT: GrantInput = { keywords: ['AI', 'SaaS', '소프트웨어'], region: '', minDays: GRANT_MIN_DAYS, usePrev: false };
export const DEFAULT_FEATURE: FeatureInput = { industry: '제조', stages: DEFAULT_STAGES.map((s) => s.id), count: 6, usePrev: false };
export const DEFAULTS: Defaults = { harness: DEFAULT_HARNESS, market: DEFAULT_MARKET, grant: DEFAULT_GRANT, feature: DEFAULT_FEATURE };

/** 접속을 확인한 공식 사이트(2026-12-09 확인). 이름과 주소만 싣는다 — 사업 내용 · 일정은 싣지 않는다. */
export const OFFICIAL_SITES: { name: string; url: string; note: string }[] = [
  { name: '기업마당', url: 'https://www.bizinfo.go.kr/', note: '지원사업 공고' },
  { name: 'K-Startup', url: 'https://www.k-startup.go.kr/', note: '창업 지원사업 공고' },
  { name: '범부처통합연구지원시스템(IRIS)', url: 'https://www.iris.go.kr/', note: 'R&D 과제 공고' },
  { name: '중소기업 기술개발사업 종합관리시스템(SMTECH)', url: 'https://www.smtech.go.kr/', note: '중소기업 R&D 과제 공고' },
  { name: '나라장터', url: 'https://www.g2b.go.kr/', note: '공공 입찰 공고' },
];

// ── 예시 결과(가상) — 검증이 어떻게 움직이는지 눌러 보는 용도. 주소는 모두 example.com 이다. ──
const slug = (i: number) => String.fromCharCode(98 + (i % 24));

/**
 * 통과 예시: 줄마다 다른 근거 주소, 마지막 경쟁사는 「확인된 변화 없음 · 확인 불가」.
 * 다시 예시: 첫 줄은 사이트 첫 화면 주소, 둘째 · 셋째 줄은 같은 주소 돌려 쓰기, 마지막 줄은 근거 칸이 비어 있고 「시사점」이 없다.
 */
export function sampleMarket(names: string[], views: string[], today: string, ok: boolean): string {
  const v = views.length ? views : ['기능'];
  const page = ['release-notes', 'pricing', 'ai', 'customers', 'news', 'integrations'];
  const rows = names.map((n, i) => {
    const view = v[i % v.length];
    const last = i === names.length - 1 && names.length > 1;
    if (ok && last) return `| ${n} | ${view} | 확인된 변화 없음 | ${NO_SOURCE} | ${today} |`;
    let url = `https://example.com/${slug(i)}/${page[i % page.length]}`;
    if (!ok) {
      if (i === 0) url = 'https://example.com/';
      else if (last) url = '';
      else if (i === 2) url = `https://example.com/${slug(1)}/${page[1]}`;
    }
    // 다시 예시의 둘째 줄은 확인일이 열흘 전 — 5차부터 「최근 7일 안」에서 떨어진다
    return `| ${n} | ${view} | (가상 예시) ${view} 쪽에서 바뀐 내용 1문장 | ${url} | ${!ok && i === 1 ? addDays(today, -10) : today} |`;
  });
  return [
    '※ 가상 예시 결과입니다. 실제 조사 내용이 아닙니다.',
    '',
    '| 경쟁사 | 관점 | 바뀐 것 | 근거 주소 | 확인일 |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
    ...(ok ? ['## 시사점', '- (가상 예시) 우리 제품에 주는 의미 1', '- (가상 예시) 우리 제품에 주는 의미 2', ''] : []),
    `## ${NO_SOURCE}`,
    '- (가상 예시) 요금표가 공개돼 있지 않은 곳의 가격',
  ].join('\n');
}

/**
 * 통과 예시: 셋째 줄은 이노비즈(「기술혁신형 중소기업」 표기)가 필수, 넷째 줄은 메인비즈가 「우대 · 가점」, 다섯째 줄은 벤처기업 확인서가 필수,
 * 마지막 줄은 기업부설연구소가 걸린 공고 — 필수인 줄의 판단은 회사 조건(lab · inno · venture)을 따르고, 「우대 · 가점」인 줄은 조건과 상관없이 「맞음」이다.
 * 다시 예시: 필수인 줄을 조건과 어긋나게 「맞음」으로 적고, 넷째 줄의 「인증 조건」 칸이 비어 있고, 둘째 줄이 첫 줄의 주소를 돌려 쓰고, 마감이 지난 줄이 하나 있다.
 * web(「AI 가 웹을 직접 열어 봅니다」)이 켜져 있으면 「열어 본 날」 칸이 붙는다 — 다시 예시는 둘째 줄의 그 칸이 비어 있다.
 * 5차: 첫 줄은 「중소 · 벤처기업」(인증이 아닌 뜻 → 「벤처기업 인증 조건 없음」), 넷째 줄의 우대 · 가점에 「점수 미기재」,
 * 「혁신형 중소기업」(줄인 표기) 줄은 「확인 필요」 목록에 「인증 종류 불명 표기」로 올린다. 다시 예시는 그 표기를 이노비즈로 풀어 읽고 목록에 올리지 않는다.
 * 첫 줄은 마감까지 최소 일수 + 7일 — 최소 일수가 처음 값(7일)이면 14일 남아 「마감 임박」으로 보인다.
 */
export function sampleGrant(today: string, minDays: number, lab: Lab, ok: boolean, opt: { inno?: Lab; main?: Lab; venture?: Lab; web?: boolean } = {}): string {
  const d = (n: number) => addDays(today, Math.max(minDays, 0) + n);
  const past = addDays(today, -3);
  const fit = (v: Lab) => (ok ? (v === '있음' ? '맞음' : v === '없음' ? '안 맞음' : '확인 필요') : '맞음');
  const web = opt.web === true;
  const op = (blank = false) => (web ? ` ${blank ? '' : today} |` : '');
  return [
    '※ 가상 예시 결과입니다. 실제 공고가 아닙니다.',
    '',
    `| 사업명 | 주관 기관 | 마감일 | 지원 자격 | 인증 조건 | 우리 조건과 맞는지 | 공고 원문 주소 |${web ? ' 열어 본 날 |' : ''}`,
    `| --- | --- | --- | --- | --- | --- | --- |${web ? ' --- |' : ''}`,
    `| (가상) AI 솔루션 실증 지원 | (가상) 가 기관 | ${d(7)} | "(가상) 업력 7년 이내 중소 · 벤처기업" | ${ok ? '벤처기업 인증 조건 없음' : '없음'} | 맞음 | https://example.com/notice/101 |${op()}`,
    `| (가상) SaaS 전환 지원 | (가상) 나 기관 | ${d(30)} | "(가상) 소프트웨어 사업자로 신고한 기업" | 없음 | 확인 필요 | https://example.com/notice/${ok ? 102 : 101} |${op(!ok)}`,
    `| (가상) 기술 사업화 지원 | (가상) 마 기관 | ${d(45)} | "(가상) 기술혁신형 중소기업(이노비즈)으로 확인된 기업" | 이노비즈: 필수 | ${fit(opt.inno ?? '')} | https://example.com/notice/104 |${op()}`,
    `| (가상) 판로 개척 지원 | (가상) 바 기관 | ${d(50)} | "(가상) 중소기업. 메인비즈 인증 기업 우대" | ${ok ? `메인비즈: 우대 · 가점(${NO_POINTS})` : ''} | 맞음 | https://example.com/notice/105 |${op()}`,
    `| (가상) 혁신 성장 지원 | (가상) 아 기관 | ${d(55)} | "(가상) 혁신형 중소기업" | ${ok ? '없음' : '이노비즈: 필수'} | 확인 필요 | https://example.com/notice/107 |${op()}`,
    `| (가상) 성장 단계 지원 | (가상) 사 기관 | ${d(60)} | "(가상) 벤처기업 확인서를 보유한 기업" | 벤처기업: 필수 | ${fit(opt.venture ?? '')} | https://example.com/notice/106 |${op()}`,
    `| (가상) 기술개발 상시 과제 | (가상) 다 기관 | 상시 | "(가상) 기업부설연구소를 둔 중소기업" | 없음 | ${fit(lab)} | https://example.com/notice/103 |${op()}`,
    ...(ok ? [] : [`| (가상) 지난 공고 | (가상) 라 기관 | ${past} | 중소기업이면 가능 | 없음 | 지원 추천 | |${op()}`]),
    '',
    '## 확인 필요',
    '- (가상 예시) 소프트웨어 사업자 신고 여부',
    ...(ok ? [`- ${VAGUE_CERT}: (가상) 혁신 성장 지원 — "혁신형 중소기업"`] : []),
    '',
    ...(ok ? [`## ${NO_SOURCE}`, '- 없음', '', '신청 여부는 담당자가 정합니다.'] : []),
  ].join('\n');
}

export function sampleFeature(stages: string[], count: number, ok: boolean): string {
  const st = stages.length ? stages : ['리드'];
  const base = [[5, 2], [4, 1], [5, 3], [4, 2], [3, 1], [4, 3], [3, 2], [2, 1], [3, 3], [2, 2], [3, 4], [2, 3]];
  const rows = Array.from({ length: Math.max(1, count) }, (_, i) => {
    const [effect, diff] = base[i % base.length];
    return { name: `(가상) AI 기능 ${i + 1}`, stage: st[i % st.length], effect, diff, score: priorityScore(effect, diff) };
  }).sort((a, b) => b.score - a.score || a.diff - b.diff);
  if (!ok && rows.length > 1) { rows[1].score += 3; rows[rows.length - 1].diff = 7; }
  return [
    '※ 가상 예시 결과입니다. 실제 기획 내용이 아닙니다.',
    '',
    '| 순위 | 기능 | 영업 단계 | 푸는 문제 | 필요한 데이터 | 난이도 | 효과 | 우선순위 점수 | 근거 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((r, i) => `| ${i + 1} | ${r.name} | ${r.stage} | (가상 예시) 덜어 주는 일 1문장 | 이미 쌓이는 활동 기록 | ${r.diff} | ${r.effect} | ${r.score} | (가상 예시) ${r.stage} 단계에서 반복되는 어려움 |`),
    '',
    `## ${STEPS_TITLE}`,
    // 다시 예시는 마지막 단계를 빠뜨린다(단계가 둘 이상일 때) — 단계 수가 설정과 다르면 검증에서 걸린다
    ...(ok || st.length < 2 ? st : st.slice(0, -1)).map((x) => `- ${x}: (가상 예시) 이 단계에서 반복되는 어려움 1문장`),
    '',
    '## 먼저 확인할 것',
    '- (가상 예시) 활동 기록이 충분히 쌓여 있는지',
  ].join('\n');
}
