import type { Company, Competitor, FeatureInput, GrantInput, Harness, MarketInput, Saved } from './types';
import { CERTS, LAB_LABEL, MARKET_VIEW_DEFS, NEAR_DAYS, OPEN_DAYS } from './types';
import { openFrom } from './dates';
import { FIT_VALUES, NO_POINTS, NO_SOURCE, PRIORITY_RULE, STEPS_TITLE, VAGUE_CERT } from './parse';
import { pickStages, stageAliases, withCurrentStages } from './stages';

// 지시문은 모두 같은 틀로 짠다: [역할] [맥락] [과업] [형식] [규칙] [권한] [예시] (+ [지난 결과])
// 규칙 · 권한은 「Harness 설정」의 값이 그대로 들어간다.

const bullets = (xs: string[], empty = '(적지 않음)') => (xs.filter((x) => x.trim()).length ? xs.filter((x) => x.trim()).map((x) => `- ${x.trim()}`).join('\n') : `- ${empty}`);
const or = (s: string, empty = '알려 주지 않음') => (s.trim() ? s.trim() : empty);

function contextBlock(c: Company, purpose: string): string {
  return [
    '[맥락]',
    `- 우리 회사: ${or(c.intro, 'B2B SaaS CRM 을 만드는 회사')}`,
    `- 주요 고객 산업군: ${c.industries.length ? c.industries.join(', ') : '(적지 않음)'}`,
    `- 지금 제품의 기능: ${c.features.length ? c.features.join(', ') : '(적지 않음)'}`,
    `- 목적: ${purpose}`,
  ].join('\n');
}

export function rulesBlock(h: Harness, extra: string[] = []): string {
  return [
    '[규칙]',
    '금지',
    bullets(h.ban),
    '추정 표시',
    bullets(h.mark),
    '출처',
    bullets(h.source),
    ...(extra.length ? ['이 일에만 해당', bullets(extra)] : []),
  ].join('\n');
}

export function permBlock(h: Harness): string {
  const by = (lv: string) => h.permissions.filter((p) => p.level === lv && p.action.trim()).map((p) => p.action.trim());
  return [
    '[권한]',
    `- 혼자 해도 되는 일(AUTO): ${by('AUTO').join(' / ') || '없음'}`,
    `- 하기 전에 나에게 물어야 하는 일(ASK): ${by('ASK').join(' / ') || '없음'}`,
    `- 하지 않는 일(DENY): ${by('DENY').join(' / ') || '없음'}`,
    'ASK 에 해당하는 일이 필요하면 멈추고 무엇을 하려는지 먼저 물어봐줘.',
  ].join('\n');
}

const NO_FAKE = `출처 주소는 지어내지 말아줘. 찾지 못한 항목은 비워 두거나 짐작으로 채우지 말고 「${NO_SOURCE}」라고 적어줘.`;
/** 「AI 가 웹을 직접 열어 봅니다」를 끈 경우 — 웹을 볼 수 없으면 먼저 알리게 한다(2차의 규칙 그대로). */
export const SOURCE_RULES = [
  '웹 검색과 페이지 열람으로 네가 직접 연 페이지에 적힌 내용만 써줘. 검색 · 열람을 할 수 없는 상태라면 조사를 시작하지 말고 그렇다고 먼저 알려줘.',
  NO_FAKE,
];
/** 켠 경우(처음 값, 요청자 답 3차: 팀의 AI 는 웹 검색과 페이지 열람을 실제로 한다) — 줄마다 직접 열어 본 페이지의 주소와 열어 본 날짜를 적게 한다. */
export const SOURCE_RULES_WEB = [
  '너는 웹 검색과 페이지 열람을 직접 할 수 있어. 검색 결과에 뜬 요약만 보고 적지 말고, 그 페이지를 직접 열어 본 뒤 거기 적힌 내용만 써줘.',
  '표의 줄마다 네가 직접 열어 본 페이지의 주소와 열어 본 날짜(YYYY-MM-DD)를 적어줘. 열어 보지 않은 페이지의 주소는 적지 말아줘.',
  NO_FAKE,
];
/** 조사 에이전트 두 개(시장조사 · 지원사업)가 함께 지키는 출처 규칙 — 「Harness 설정」의 값을 따른다. */
export const sourceRules = (h: Harness): string[] => (h.web === false ? SOURCE_RULES : SOURCE_RULES_WEB);

export const PREV_LIMIT = 3000;

export function prevBlock(prev: Saved | null | undefined, note = ''): string {
  if (!prev) return '';
  const body = prev.text.length > PREV_LIMIT ? prev.text.slice(0, PREV_LIMIT) + '\n(뒤는 줄임)' : prev.text;
  return [
    '',
    '[지난 결과]',
    `아래는 지난번(${prev.at.slice(0, 10)}) 결과야. 이번 결과의 맨 끝에 「지난번과 달라진 것」 제목을 달고 새로 생긴 것 · 사라진 것 · 바뀐 것을 나눠 적어줘. 달라진 것이 없으면 「달라진 것 없음」이라고 적어줘.`,
    ...(note ? [note] : []),
    '"""',
    body,
    '"""',
  ].join('\n');
}

const compLine = (c: Competitor) => `- ${c.name}${c.url.trim() ? ` (${c.url.trim()})` : ' (사이트 주소 모름 — 공식 사이트부터 찾아줘)'}`;

// ── 시장조사 ──
export function marketPrompt(c: Company, inp: MarketInput, h: Harness, today: string, prev?: Saved | null): string {
  const picked = c.competitors.filter((x) => inp.picked.includes(x.id) && x.name.trim());
  const views = MARKET_VIEW_DEFS.filter((v) => inp.views.includes(v.name));
  if (!picked.length || !views.length) return '';
  const days = h.openDays ?? OPEN_DAYS;
  return [
    '[역할]',
    '너는 B2B SaaS CRM 시장을 10년 넘게 조사해 온 시장조사 담당자야. 우리 회사 제품 기획자의 관점에서, 확인한 사실과 추정을 나눠서 보고해줘.',
    '',
    contextBlock(c, '제품 기획 회의에서 쓰려는 동종업계 조사 자료야. 매주 1회 같은 틀로 점검해. 읽는 대상은 기획 · 영업 팀원이야.'),
    '',
    '[과업]',
    `아래 경쟁사 ${picked.length}곳이 ${inp.period} 동안 무엇을 바꿨는지, 공개된 자료(공식 사이트 · 요금표 · 공지 · 보도자료 · 도입 사례)를 웹 검색으로 찾아 열어 보고 정리해줘. 오늘은 ${today} 이야.`,
    picked.map(compLine).join('\n'),
    `보는 관점은 아래 ${views.length}가지야.`,
    views.map((v) => `- ${v.name}: ${v.look}`).join('\n'),
    '',
    '[형식]',
    '1) 표 1개. 열은 「경쟁사 | 관점 | 바뀐 것 | 근거 주소 | 확인일」 순서로. 경쟁사마다 1줄 이상, 한 줄에 바뀐 것 1가지만, 바뀐 것은 1문장으로.',
    `2) 관점 칸에는 ${views.map((v) => `「${v.name}」`).join(' ')} 가운데 하나만 적어줘.`,
    `3) 근거 주소는 ${h.web === false ? '그 내용이 실제로 적힌 페이지' : '네가 직접 열어 본, 그 내용이 실제로 적힌 페이지'}의 전체 주소(https://…), 확인일은 네가 그 페이지를 ${h.web === false ? '연' : '직접 열어 본'} 날(YYYY-MM-DD). ${openFrom(today, days)}부터 오늘(${today})까지, 최근 ${days}일 안의 날짜만 받아. 그보다 전에 확인한 내용은 지금 다시 열어 보고 날짜를 새로 적어줘.`,
    '4) 표 아래에 「시사점」 제목을 달고 우리 제품에 주는 의미를 3개 이내로, 한 항목 2문장 이내.',
    `5) 맨 끝에 「${NO_SOURCE}」 제목을 달고 찾지 못한 항목을 목록으로. 없으면 「없음」이라고 적어줘.`,
    '말투는 간결한 보고서체로 써줘.',
    '',
    rulesBlock(h, [
      ...sourceRules(h),
      '표의 줄마다 그 줄의 근거 주소를 따로 붙여줘. 주소 하나를 여러 경쟁사의 근거로 돌려 쓰지 말고, 사이트 첫 화면 주소로 때우지 말아줘.',
      `근거를 찾지 못한 줄은 근거 주소 칸에 「${NO_SOURCE}」라고 적어줘. 그 경쟁사에서 찾은 변화가 없으면 바뀐 것 칸에 「확인된 변화 없음」이라고 적어줘.`,
      `가격은 공개 요금표에 적힌 값만 써줘. 요금표가 없으면 「${NO_SOURCE}」로 적어줘.`,
      `${inp.period}보다 오래된 변화는 넣지 말아줘. 내가 준 ${picked.length}곳 말고 다른 회사는 넣지 말아줘.`,
    ]),
    '',
    permBlock(h),
    '',
    '[예시]',
    '| 경쟁사 | 관점 | 바뀐 것 | 근거 주소 | 확인일 |',
    '| --- | --- | --- | --- | --- |',
    `| (경쟁사 이름) | ${views[0].name} | (바뀐 내용 1문장) | https://(그 내용이 적힌 페이지) | ${today} |`,
    `| (경쟁사 이름) | ${views[views.length - 1].name} | 확인된 변화 없음 | ${NO_SOURCE} | ${today} |`,
    prevBlock(prev),
  ].join('\n').trimEnd();
}

// ── 정부지원사업 조사 ──
export function grantPrompt(c: Company, inp: GrantInput, h: Harness, today: string, prev?: Saved | null): string {
  const kw = inp.keywords.filter((k) => k.trim());
  if (!kw.length) return '';
  const web = h.web !== false;
  const days = h.openDays ?? OPEN_DAYS;
  const cols = `사업명 | 주관 기관 | 마감일 | 지원 자격 | 인증 조건 | 우리 조건과 맞는지 | 공고 원문 주소${web ? ' | 열어 본 날' : ''}`;
  return [
    '[역할]',
    '너는 중소기업의 정부지원사업 신청을 8년 동안 도와 온 지원사업 조사 담당자야. 신청 담당자의 관점에서, 공고 원문에 적힌 내용만으로 정리해줘.',
    '',
    contextBlock(c, '우리 회사가 지원할 수 있는 정부지원사업 · R&D 과제 · 공공 입찰 공고를 놓치지 않기 위해 쓰려는 자료야. 읽는 대상은 신청 담당자야.'),
    '- 자격을 볼 때 쓰는 우리 회사 조건',
    `  · 직원 수: ${or(c.headcount)} · 업력: ${or(c.years)} · 소재지: ${or(c.region)} · 매출 구간: ${or(c.revenue)} · 기업부설연구소: ${LAB_LABEL[c.lab] ?? LAB_LABEL['']} · ${CERTS.map((x) => `${x.name}: ${LAB_LABEL[c[x.id]] ?? LAB_LABEL['']}`).join(' · ')}`,
    '  · 「알려 주지 않음」인 조건이 자격에 걸리면 맞는지 판단을 「확인 필요」로 적어줘.',
    '',
    '[과업]',
    `오늘(${today}) 기준으로 접수 중이거나 곧 접수하는 공고 가운데, 아래 분야와 관련 있고 마감까지 ${inp.minDays}일 이상 남은 것을 웹 검색으로 찾아 공고 원문을 열어 보고 정리해줘.${inp.minDays < NEAR_DAYS ? ` 마감까지 ${NEAR_DAYS}일 안 남은 공고도 빼지 말아줘(「마감 임박」 표시는 내가 마감일로 따로 해).` : ''}`,
    `- 분야 낱말: ${kw.join(', ')}`,
    `- 지역: ${or(inp.region, '전국')}`,
    '',
    '[형식]',
    `1) 표 1개. 열은 「${cols}」 순서로. 공고 1건에 1줄, 마감이 가까운 순서로.`,
    '2) 마감일은 YYYY-MM-DD. 상시 접수면 마감일 칸에 「상시」라고 적고, 상시 접수 공고는 표의 맨 아래에 모아줘.',
    '3) 지원 자격은 공고에 적힌 문장을 따옴표("…")로 묶어 그대로 옮겨줘. 1~2문장 이내.',
    `4) 인증 조건 칸에는 공고에 이노비즈 · 메인비즈 인증이나 벤처기업 확인이 걸려 있으면 「이노비즈: 필수」 「벤처기업: 우대 · 가점」처럼 인증 이름과 값을 적어줘. 값은 「필수」(없으면 신청할 수 없음)와 「우대 · 가점」(없어도 신청할 수 있음) 2가지 가운데 하나야. 「우대 · 가점」에는 공고에 적힌 가점 점수를 「메인비즈: 우대 · 가점 2점」처럼 붙이고, 공고에 점수가 없으면 「메인비즈: 우대 · 가점(${NO_POINTS})」로 적어줘. 여러 개면 쉼표로 잇고, 하나도 걸려 있지 않으면 「없음」이라고 적어줘.`,
    `5) 우리 조건과 맞는지는 「${FIT_VALUES.join('」 「')}」 가운데 하나만 적어줘.`,
    ...(web ? [`6) 열어 본 날 칸에는 네가 그 공고 원문 페이지를 직접 열어 본 날을 YYYY-MM-DD 로 적어줘. ${openFrom(today, days)}부터 오늘(${today})까지, 최근 ${days}일 안의 날짜만 받아. 그보다 전에 열어 본 공고는 지금 다시 열어 보고 날짜를 새로 적어줘.`] : []),
    `${web ? 7 : 6}) 표 아래에 「확인 필요」 제목을 달고 공고 원문에서 사람이 직접 확인해야 할 것을 목록으로.`,
    `${web ? 8 : 7}) 그 아래에 「${NO_SOURCE}」 제목을 달고, 원문 주소를 찾지 못해 표에 넣지 못한 공고를 사업명만 목록으로. 없으면 「없음」이라고 적어줘.`,
    `${web ? 9 : 8}) 맨 끝 줄에 「신청 여부는 담당자가 정합니다」라고 적어줘.`,
    '말투는 간결한 보고서체로 써줘.',
    '',
    rulesBlock(h, [
      ...sourceRules(h),
      '마감이 지난 공고는 넣지 말아줘.',
      '공고 원문 주소는 목록 페이지나 사이트 첫 화면이 아니라 그 공고의 상세 페이지 주소로, 공고마다 따로 적어줘.',
      `원문에서 자격 문장을 찾지 못한 공고는 지원 자격 칸에 「${NO_SOURCE}」라고 적고, 맞는지 판단은 「확인 필요」로 적어줘.`,
      '자격에 기업부설연구소(또는 연구개발전담부서) 보유가 걸려 있으면 위 우리 회사 조건과 대조해 판단해줘. 「미보유」이거나 「알려 주지 않음」인데 「맞음」이라고 적지 말아줘.',
      '자격에 이노비즈 · 메인비즈 인증이나 벤처기업 확인이 「필수」로 걸려 있으면 위 우리 회사 조건의 그 인증 값과 대조해 판단해줘. 「미보유」이거나 「알려 주지 않음」인데 「맞음」이라고 적지 말고, 그 조건이 적힌 문장을 지원 자격 칸에 그대로 옮겨줘.',
      '공고에 「기술혁신형 중소기업」이라고 적힌 것은 이노비즈로, 「경영혁신형 중소기업」이라고 적힌 것은 메인비즈로 읽어서 인증 조건 칸에 적어줘.',
      '인증이 「우대 · 가점」으로만 걸려 있으면 없어도 신청할 수 있어. 그것만으로 「안 맞음」이라고 적지 말고, 인증 조건 칸에 「우대 · 가점」으로 나눠 적어줘. 가점 점수는 짐작하지 말고 공고에 적힌 값만 옮겨줘.',
      '「중소 · 벤처기업 대상」처럼 인증이 아닌 뜻으로 「벤처기업」이 적혀 있으면 인증 조건 칸에 「벤처기업 인증 조건 없음」이라고 밝혀줘.',
      `「혁신형 중소기업」처럼 어느 인증인지 알 수 없게 줄여 적힌 표기는 이노비즈 · 메인비즈로 풀어 읽지 말고 인증 조건 칸에도 넣지 말아줘. 그 공고는 「확인 필요」 목록에 「${VAGUE_CERT}: (사업명) — "(공고의 표기)"」로 한 줄씩 적어줘.`,
      '지원 금액 · 선정 건수는 공고에 적힌 경우에만 「확인 필요」 목록에 원문 그대로 옮겨줘.',
      '신청을 권하거나 말리지 말아줘. 판단에 필요한 사실만 정리해줘.',
    ]),
    '',
    permBlock(h),
    '',
    '[예시]',
    `| ${cols} |`,
    `| --- | --- | --- | --- | --- | --- | --- |${web ? ' --- |' : ''}`,
    `| (공고에 적힌 사업명) | (기관 이름) | YYYY-MM-DD | "(공고의 자격 문장)" | 없음 | 확인 필요 | https://(공고 상세 페이지) |${web ? ` ${today} |` : ''}`,
    `| (공고에 적힌 사업명) | (기관 이름) | 상시 | "(인증이 적힌 자격 문장)" | 이노비즈: 필수, 벤처기업: 우대 · 가점(${NO_POINTS}) | 확인 필요 | https://(공고 상세 페이지) |${web ? ` ${today} |` : ''}`,
    prevBlock(prev),
  ].join('\n').trimEnd();
}

// ── AI 기능 기획 ──
export function featurePrompt(c: Company, inp: FeatureInput, h: Harness, prev?: Saved | null): string {
  const stages = pickStages(inp.stages, c.stages).map((s) => s.name);
  if (!inp.industry.trim() || !stages.length) return '';
  const alias = stageAliases(c.stages);
  // 지난 결과에 지금은 없는(뺀) 단계로 적힌 줄이 있으면, 새 표에 그 단계를 쓰지 않게 알려 준다
  const gone = prev ? withCurrentStages(prev.text, c.stages).gone : [];
  const note = [
    alias.length ? `지난 결과에 적힌 옛 단계 이름은 지금 이름으로 읽어줘: ${alias.map((a) => `「${a.from}」 → 「${a.to}」`).join(', ')}.` : '',
    gone.length ? `지난 결과의 ${gone.map((g) => `「${g}」`).join(' ')} 단계는 지금은 쓰지 않는 단계야. 그 줄은 참고만 하고, 새 표의 영업 단계 칸에는 쓰지 말아줘.` : '',
  ].filter(Boolean).join(' ');
  return [
    '[역할]',
    '너는 B2B SaaS 제품을 10년 넘게 기획해 온 CRM 기능 기획자야. 영업 담당자의 하루를 따라가는 관점에서, 지금 제품에 붙일 AI 기능을 제안해줘.',
    '',
    contextBlock(c, '다음 분기에 개발할 AI 기능 후보를 고르기 위해 쓰려는 자료야. 읽는 대상은 제품 · 개발 팀원이야.'),
    '',
    '[과업]',
    `${inp.industry.trim()} 산업의 B2B 영업 과정을 ${stages.join(' → ')} 의 ${stages.length}단계로 나눠 살펴보고, 각 단계에서 영업 담당자가 시간을 많이 쓰거나 자주 놓치는 일을 찾아, 그 일을 덜어 주는 AI 기능 아이디어를 ${inp.count}개 제안해줘.`,
    '지금 제품에 이미 있는 기능과 같은 것은 빼줘.',
    '',
    '[형식]',
    `1) 표 1개. 열은 「순위 | 기능 | 영업 단계 | 푸는 문제 | 필요한 데이터 | 난이도 | 효과 | 우선순위 점수 | 근거」 순서로, ${inp.count}줄.`,
    `2) 영업 단계 칸에는 ${stages.map((s) => `「${s}」`).join(' ')} 가운데 하나만, 글자 그대로 적어줘.`,
    '3) 난이도와 효과는 1~5의 정수로. 난이도 5는 「만들기 가장 어렵다」, 효과 5는 「영업 담당자의 시간을 가장 많이 줄인다」는 뜻이야.',
    `4) ${PRIORITY_RULE}. 표는 우선순위 점수가 높은 순서로 정렬해줘.`,
    '5) 근거 칸에는 그 영업 단계의 어떤 어려움에서 나온 아이디어인지 1문장으로.',
    `6) 표 아래에 「${STEPS_TITLE}」 제목을 달고, ${stages.map((s) => `「${s}」`).join(' → ')} 순서로 ${stages.length}줄. 한 줄에 「- 단계 이름: 그 단계에서 영업 담당자가 겪는 어려움 1문장」으로 적어줘. 단계를 더하거나 빼지 말아줘.`,
    '7) 그 아래에 「먼저 확인할 것」 제목을 달고, 상위 3개를 만들기 전에 사람이 확인해야 할 것을 3개 이내로.',
    '말투는 간결한 보고서체로 써줘.',
    '',
    rulesBlock(h, [
      '통계 · 시장 규모 같은 수치는 출처가 있을 때만 써줘. 없으면 수치 없이 적어줘.',
      '필요한 데이터 칸에는 CRM 안에 이미 쌓이는 데이터인지, 새로 모아야 하는 데이터인지 밝혀줘.',
      '개발 일정 · 비용은 적지 말아줘.',
    ]),
    '',
    permBlock(h),
    '',
    '[예시]',
    '| 순위 | 기능 | 영업 단계 | 푸는 문제 | 필요한 데이터 | 난이도 | 효과 | 우선순위 점수 | 근거 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    `| 1 | (기능 이름) | ${stages[0]} | (덜어 주는 일 1문장) | (이미 쌓이는 데이터 / 새로 모을 데이터) | 2 | 4 | 6 | (어떤 어려움에서 나왔는지 1문장) |`,
    '',
    `${STEPS_TITLE}`,
    ...stages.map((s) => `- ${s}: (이 단계에서 겪는 어려움 1문장)`),
    prevBlock(prev, note),
  ].join('\n').trimEnd();
}
