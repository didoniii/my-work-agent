// 계산 · 조립 · 검증 규칙 시험. 통과해야 할 경우와 떨어져야 할 경우를 함께 본다.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { runChecks, retryPrompt } from '../src/lib/harness';
import { diffDays, openedOk, openFrom, parseDate, shiftDays } from '../src/domain/dates';
import { col, parseTables, urlsIn } from '../src/domain/mdtable';
import { certNeedIn, isEither, isRootUrl, isSorted, needsInno, needsLab, NO_POINTS, parseCertCell, pointsIn, vagueIn, VAGUE_CERT, parseFeatures, parseGrants, parseMarket, parseSteps, priorityScore, sortFeatures, STEPS_TITLE } from '../src/domain/parse';
import { featurePrompt, grantPrompt, marketPrompt, PREV_LIMIT } from '../src/domain/prompts';
import { activeChecks, certConflicts, CHECK_META, featureChecks, grantChecks, HUMAN_CHECKS, innoConflict, labConflict, marketChecks, needText, noBonus } from '../src/domain/checks';
import { buildReport, defaultPick, DOC_TITLE, humanText, NEAR_DAYS, NOTE_HEAD, reportHtml, reportMarkdown, SUMMARY_LEAD, toBlocks } from '../src/domain/report';
import { DEFAULTS, DEFAULT_FEATURE, DEFAULT_GRANT, DEFAULT_HARNESS, DEFAULT_MARKET, EMPTY_COMPANY, MARK_V1, SAMPLE_COMPANY, sampleFeature, sampleGrant, sampleMarket } from '../src/data/sample';
import { checkConfig, checkKey, checkUrl, explain, planSync, type Row } from '../src/domain/cloud';
import { bootUpgrade, brief, changedKeys, ITEM_KEYS, mergeBundle, NEW_IN_3, NEW_IN_4, parseBundle, toBundle, type State } from '../src/domain/share';
import { addStage, aliasesUsed, goneStages, liveStages, moveStage, pickStages, removeStage, renameStage, restoreStage, stageOf, withCurrentStages } from '../src/domain/stages';
import { upgradeArchive, upgradeCompany, upgradeFeatureIn, upgradeGrantIn, upgradeHarness, upgradeStore } from '../src/domain/upgrade';
import { diffCount, diffMarket, weekStart, weekStatus } from '../src/domain/weekly';
import { DEFAULT_STAGES, GRANT_MIN_DAYS, MARKET_VIEWS, OPEN_DAYS_MAX, OPEN_DAYS_MIN, SCHEMA, STAGE_MAX, STAGE_MIN, type Company, type Harness, type Lab, type Saved, type Stage } from '../src/domain/types';

let n = 0;
const fails: string[] = [];
const ok = (cond: unknown, name: string) => { n++; if (!cond) fails.push(name); };
const eq = (a: unknown, b: unknown, name: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${name} — 받은 값 ${JSON.stringify(a)} / 기대 ${JSON.stringify(b)}`);
const failedIds = (text: string, checks: ReturnType<typeof marketChecks>) => runChecks(text, checks).filter((r) => !r.pass).map((r) => r.id);

const TODAY = '2026-12-09';

// ── 날짜 ──
eq(parseDate('2026-12-31'), '2026-12-31', '날짜 - 기본');
eq(parseDate('마감 2027. 1. 5.(화)'), '2027-01-05', '날짜 - 점');
eq(parseDate('2027년 2월 3일'), '2027-02-03', '날짜 - 한글');
eq(parseDate('2026-02-30'), null, '날짜 - 달력에 없는 날은 null');
eq(parseDate('상시'), null, '날짜 - 글은 null');
eq(diffDays('2026-12-09', '2026-12-09'), 0, '남은 날 - 같은 날');
eq(diffDays('2026-12-09', '2027-01-08'), 30, '남은 날 - 해 넘김');
eq(diffDays('2026-12-09', '2026-12-06'), -3, '남은 날 - 지난 날은 음수');

// ── 표 읽기 ──
const T = ['머리말', '| A | B 열 |', '|---|:--:|', '| 1 | **굵게** |', '| a \\| b | `x` |', '', '표 아님 | 그냥 글'].join('\n');
const tables = parseTables(T);
eq(tables.length, 1, '표 - 1개만 읽는다');
eq(tables[0].headers, ['A', 'B 열'], '표 - 머리글');
eq(tables[0].rows.length, 2, '표 - 줄 수');
eq(tables[0].rows[1][0], 'a | b', '표 - 막대 글자 지키기');
eq(col(tables[0].headers, 'B열'), 1, '표 - 띄어쓰기 달라도 열 찾기');
eq(col(tables[0].headers, '없는열'), -1, '표 - 없는 열은 -1');
eq(parseTables('| a | b |\n| c | d |').length, 0, '표 - 구분줄이 없으면 표가 아니다');
eq(urlsIn('a https://x.com/a) b [t](https://y.com/b) https://x.com/a'), ['https://x.com/a', 'https://y.com/b'], '주소 - 겹치는 것 하나로');

// ── 지시문 ──
const names = SAMPLE_COMPANY.competitors.map((c) => c.name);
const mp = marketPrompt(SAMPLE_COMPANY, DEFAULT_MARKET, DEFAULT_HARNESS, TODAY);
const gp = grantPrompt(SAMPLE_COMPANY, DEFAULT_GRANT, DEFAULT_HARNESS, TODAY);
const fp = featurePrompt(SAMPLE_COMPANY, DEFAULT_FEATURE, DEFAULT_HARNESS);
for (const [name, p] of [['시장조사', mp], ['지원사업', gp], ['기능기획', fp]] as const) {
  for (const tag of ['[역할]', '[맥락]', '[과업]', '[형식]', '[규칙]', '[권한]', '[예시]']) ok(p.includes(tag), `지시문 ${name} - ${tag} 있음`);
  ok(p.includes(DEFAULT_HARNESS.ban[0]) && p.includes(DEFAULT_HARNESS.source[0]), `지시문 ${name} - Harness 규칙이 들어감`);
  ok(p.includes('AUTO') && p.includes('ASK') && p.includes('DENY'), `지시문 ${name} - 권한 세 수준`);
  ok(!p.includes('[지난 결과]'), `지시문 ${name} - 지난 결과를 안 넣으면 없음`);
  ok(!/undefined|NaN|\[object/.test(p), `지시문 ${name} - 깨진 값 없음`);
}
ok(names.every((x) => mp.includes(x)), '시장조사 - 고른 경쟁사가 모두 들어감');
ok(!marketPrompt(SAMPLE_COMPANY, { ...DEFAULT_MARKET, picked: ['c1'] }, DEFAULT_HARNESS, TODAY).includes('가상 C사'), '시장조사 - 안 고른 경쟁사는 빠짐');
eq(marketPrompt(SAMPLE_COMPANY, { ...DEFAULT_MARKET, picked: [] }, DEFAULT_HARNESS, TODAY), '', '시장조사 - 경쟁사를 안 고르면 빈 지시문');
eq(marketPrompt(SAMPLE_COMPANY, { ...DEFAULT_MARKET, views: [] }, DEFAULT_HARNESS, TODAY), '', '시장조사 - 관점이 없으면 빈 지시문');
ok(gp.includes(TODAY) && gp.includes('7일 이상') && gp.includes('마감까지 14일 안 남은 공고도 빼지 말아줘'), '지원사업 - 오늘 날짜와 최소 일수(처음 값 7일, 5차) · 14일 안 공고는 빼지 않게');
ok(!grantPrompt(SAMPLE_COMPANY, { ...DEFAULT_GRANT, minDays: 30 }, DEFAULT_HARNESS, TODAY).includes('14일 안 남은 공고도'), '지원사업 - 최소 일수가 14일 이상이면 「마감 임박」 안내를 붙이지 않는다');
ok(gp.includes('매출 구간: 알려 주지 않음'), '지원사업 - 빈 조건은 「알려 주지 않음」');
eq(grantPrompt(SAMPLE_COMPANY, { ...DEFAULT_GRANT, keywords: [' '] }, DEFAULT_HARNESS, TODAY), '', '지원사업 - 낱말이 없으면 빈 지시문');
ok(fp.includes('효과 × 2 − 난이도') && fp.includes('6개'), '기능기획 - 우선순위 식과 개수');
eq(featurePrompt(SAMPLE_COMPANY, { ...DEFAULT_FEATURE, stages: [] }, DEFAULT_HARNESS), '', '기능기획 - 단계가 없으면 빈 지시문');
ok(!/undefined/.test(marketPrompt({ ...EMPTY_COMPANY, competitors: [{ id: 'x', name: '가', url: '' }] }, { ...DEFAULT_MARKET, picked: ['x'] }, DEFAULT_HARNESS, TODAY)), '시장조사 - 빈 회사 조건에서도 깨지지 않음');
const custom = { ...DEFAULT_HARNESS, ban: ['시험용 금지 문장'], permissions: [{ id: 'z', action: '시험용 행동', level: 'DENY' as const }] };
const cp = featurePrompt(SAMPLE_COMPANY, DEFAULT_FEATURE, custom);
ok(cp.includes('시험용 금지 문장') && cp.includes('하지 않는 일(DENY): 시험용 행동') && cp.includes('(AUTO): 없음'), 'Harness 설정을 바꾸면 지시문에 반영');
const prev: Saved = { id: 'p', agent: 'market', at: '2026-11-01 10:00', cond: '', text: '지난 표 내용 ' + 'ㄱ'.repeat(PREV_LIMIT + 50) };
const mpPrev = marketPrompt(SAMPLE_COMPANY, DEFAULT_MARKET, DEFAULT_HARNESS, TODAY, prev);
ok(mpPrev.includes('[지난 결과]') && mpPrev.includes('2026-11-01') && mpPrev.includes('지난번과 달라진 것') && mpPrev.includes('(뒤는 줄임)'), '지난 결과 - 들어가고 길면 줄임');

// ── 시장조사 검증 ──
const V = DEFAULT_MARKET.views;
const mc = marketChecks({ names, views: V, usePrev: false });
const mOk = sampleMarket(names, DEFAULT_MARKET.views, TODAY, true);
const mBad = sampleMarket(names, DEFAULT_MARKET.views, TODAY, false);
eq(failedIds(mOk, mc), [], '시장조사 - 통과 예시는 모두 통과');
eq(failedIds(mBad, mc), ['m_rowsrc', 'm_srcvar', 'm_srcdeep', 'm_insight'], '시장조사 - 다시 예시는 빈 출처 · 돌려 쓴 주소 · 첫 화면 주소 · 시사점에서 떨어짐');
eq(parseMarket(mOk).length, 6, '시장조사 - 6줄 읽음');
ok(failedIds(mOk.replace(/가상 C사/g, '다른 회사'), mc).includes('m_names'), '시장조사 - 경쟁사 하나가 빠지면 떨어짐');
ok(failedIds(mOk.replace(new RegExp(TODAY, 'g'), '어제'), mc).includes('m_date'), '시장조사 - 확인일이 날짜가 아니면 떨어짐');
ok(failedIds('표 없이 글만 적은 결과입니다. 시사점 확인 필요 https://a.com https://b.com https://c.com', mc).includes('m_table'), '시장조사 - 표가 없으면 떨어짐');
ok(failedIds(mOk, marketChecks({ names, views: V, usePrev: true })).includes('m_diff'), '시장조사 - 지난 결과를 넣었는데 달라진 것이 없으면 떨어짐');
eq(failedIds(mOk + '\n## 지난번과 달라진 것\n- 달라진 것 없음', marketChecks({ names, views: V, usePrev: true })), [], '시장조사 - 달라진 것 절이 있으면 통과');
eq(failedIds(mBad, activeChecks(mc, ['m_rowsrc', 'm_srcvar', 'm_srcdeep', 'm_insight'])), [], '꺼 둔 기준은 확인하지 않는다');
ok(mOk.includes('https://example.com/d/ai'), '시험 준비 - 통과 예시의 셋째 줄 주소');
eq(failedIds(mOk.replace('https://example.com/d/ai', '확인 필요'), mc), [], '시장조사 - 주소 대신 「확인 필요」(1차 표기)도 받는다');
eq(failedIds(mOk.replace('https://example.com/d/ai', '확인 불가'), mc), [], '시장조사 - 주소 대신 「확인 불가」는 허용');

// ── 지원사업 검증 · 마감일 ──
const gc = grantChecks({ today: TODAY, minDays: 14, lab: '', usePrev: false });
const gOk = sampleGrant(TODAY, 14, '', true);
const gBad = sampleGrant(TODAY, 14, '', false);
eq(failedIds(gOk, gc), [], '지원사업 - 통과 예시는 모두 통과');
eq(failedIds(gBad, gc), ['g_url', 'g_srcvar', 'g_past', 'g_min', 'g_quote', 'g_fit', 'g_certcol', 'g_lab', 'g_inno', 'g_vague', 'g_unsure', 'g_decide'], '지원사업 - 다시 예시는 열두 기준에서 떨어짐');
const gr = parseGrants(gBad, TODAY);
eq(gr.map((r) => r.left), [-3, 21, 44, 59, 64, 69, 74, null], '지원사업 - 마감 가까운 순, 상시는 뒤로');
ok(gr[7].always && gr[0].url === null, '지원사업 - 상시 · 주소 없음 읽기');
eq(parseGrants(gOk, '2027-06-01').filter((r) => r.left != null && r.left < 0).length, 6, '지원사업 - 오늘이 바뀌면 지난 공고가 된다');
ok(failedIds(gOk, grantChecks({ today: '2027-06-01', minDays: 14, lab: '', usePrev: false })).includes('g_past'), '지원사업 - 날이 지나면 같은 결과도 떨어짐');
ok(failedIds(gOk, grantChecks({ today: TODAY, minDays: 30, lab: '', usePrev: false })).includes('g_min'), '지원사업 - 최소 일수를 올리면 떨어짐');
ok(!grantChecks({ today: TODAY, minDays: 0, lab: '', usePrev: false }).some((c) => c.id === 'g_min'), '지원사업 - 최소 일수 0이면 그 기준은 없음');
ok(failedIds(gOk.replace('| 상시 |', '| 추후 공지 |'), gc).includes('g_date'), '지원사업 - 마감일이 날짜도 상시도 아니면 떨어짐');
eq(parseGrants('표가 없는 글', TODAY), [], '지원사업 - 표가 없으면 빈 목록');

// ── 기능 기획 검증 · 정렬 ──
const SN = SAMPLE_COMPANY.stages.map((s) => s.name);
const fcx = { count: 6, stages: SN, existing: SAMPLE_COMPANY.features, usePrev: false };
const fc = featureChecks(fcx);
const fOk = sampleFeature(SN, 6, true);
const fBad = sampleFeature(SN, 6, false);
eq(failedIds(fOk, fc), [], '기능기획 - 통과 예시는 모두 통과');
eq(failedIds(fBad, fc), ['f_scale', 'f_score', 'f_steps'], '기능기획 - 다시 예시는 범위 · 점수 · 단계 수에서 떨어짐');
eq(priorityScore(5, 2), 8, '우선순위 점수 식');
const frows = parseFeatures(['| 기능 | 영업 단계 | 난이도 | 효과 | 우선순위 점수 | 근거 |', '|---|---|---|---|---|---|', '| 가 | 리드 | 3 | 3 | 3 | 근거 문장입니다 |', '| 나 | 상담 | 1 | 4 | 7 | 근거 문장입니다 |', '| 다 | 견적 | 1 | 2 | 3 | 근거 문장입니다 |', '| 라 | 계약 | x | 2 | 3 | 근거 문장입니다 |'].join('\n'));
eq(sortFeatures(frows).map((r) => r.name), ['나', '다', '가', '라'], '정렬 - 점수 높은 순, 같으면 난이도 낮은 순, 못 읽은 줄은 뒤');
ok(!isSorted(frows) && isSorted(sortFeatures(frows)), '정렬 여부 판정');
ok(failedIds(fOk, featureChecks({ ...fcx, count: 7 })).includes('f_count'), '기능기획 - 개수가 모자라면 떨어짐');
ok(failedIds(fOk, featureChecks({ ...fcx, stages: ['리드'] })).includes('f_stage'), '기능기획 - 고르지 않은 단계가 있으면 떨어짐');
ok(failedIds(fOk.replace('(가상) AI 기능 1', '견적서 작성'), fc).includes('f_dup'), '기능기획 - 이미 있는 기능과 같으면 떨어짐');
const lines = fOk.split('\n'); const body = lines.slice(4, 10);
ok(failedIds([...lines.slice(0, 4), ...body.reverse(), ...lines.slice(10)].join('\n'), fc).includes('f_order'), '기능기획 - 순서가 뒤집히면 떨어짐');

// ── 기준표 · 다시 시키는 지시문 ──
const metaIds = (a: 'market' | 'grant' | 'feature') => CHECK_META[a].map((c) => c.id).sort();
eq(metaIds('market'), marketChecks({ names, views: V, usePrev: true }).map((c) => c.id).sort(), '기준 이름표 = 실제 기준(시장조사)');
eq(metaIds('grant'), grantChecks({ today: TODAY, minDays: 14, lab: '', web: true, usePrev: true }).map((c) => c.id).sort(), '기준 이름표 = 실제 기준(지원사업)');
eq(metaIds('feature'), featureChecks({ ...fcx, usePrev: true }).map((c) => c.id).sort(), '기준 이름표 = 실제 기준(기능기획)');
const rp = retryPrompt(runChecks(gBad, gc), 1, 2);
ok(rp.includes('12가지') && rp.includes('1/2회') && rp.includes('따옴표'), '다시 시키는 지시문 - 떨어진 기준만 모음');
eq(retryPrompt(runChecks(gOk, gc), 1, 2), '', '다시 시키는 지시문 - 모두 통과면 없음');

// ════════ 2차(2026-12-09) — 요청자 답 6가지 ════════

// ── 답 1. 출처: 항목마다 링크, 찾지 못하면 「확인 불가」, 같은 주소로 때우지 않기 ──
for (const [name, p] of [['시장조사', mp], ['지원사업', gp]] as const) {
  ok(p.includes('「확인 불가」') && p.includes('지어내지') && p.includes('웹 검색'), `출처 규칙 ${name} - 지시문에 들어감`);
}
const H_OFF: Harness = { ...DEFAULT_HARNESS, web: false };
const mpOff = marketPrompt(SAMPLE_COMPANY, DEFAULT_MARKET, H_OFF, TODAY);
const gpOff = grantPrompt(SAMPLE_COMPANY, DEFAULT_GRANT, H_OFF, TODAY);
for (const [name, p] of [['시장조사', mpOff], ['지원사업', gpOff]] as const) ok(p.includes('검색 · 열람을 할 수 없는 상태라면 조사를 시작하지 말고'), `출처 규칙 ${name} - (웹 열람을 끄면) 검색이 안 되면 먼저 알리게 한다`);
for (const [name, p] of [['시장조사', mp], ['지원사업', gp], ['기능기획', fp]] as const) ok(!/ChatGPT|GPT|Claude|Gemini|Perplexity|Copilot|클로드|제미나이|퍼플렉시티|코파일럿|챗지피티/i.test(p), `지시문 ${name} - 특정 AI 제품 이름이 없다`);
ok(!fp.includes('「확인 불가」라고 적어줘. 그 경쟁사'), '출처 규칙 - 조사가 아닌 기능 기획에는 조사 규칙을 넣지 않는다');
const mRow = (name: string, view: string, url: string) => `| ${name} | ${view} | 바뀐 내용 한 문장 | ${url} | ${TODAY} |`;
const mDoc = (rows: string[], tail = '## 시사점\n- 의미\n\n## 확인 불가\n- 없음') => ['| 경쟁사 | 관점 | 바뀐 것 | 근거 주소 | 확인일 |', '| --- | --- | --- | --- | --- |', ...rows, '', tail].join('\n');
const five = names.slice(0, 5);
const mc5 = marketChecks({ names: five, views: V, usePrev: false });
eq(failedIds(mDoc(five.map((x, i) => mRow(x, V[i], `https://example.com/p/${i}`))), mc5), [], '출처 - 줄마다 다른 주소면 통과');
eq(failedIds(mDoc(five.map((x) => mRow(x, V[0], 'https://example.com/p/same'))), mc5), ['m_srcvar'], '출처 - 주소 하나로 모든 경쟁사를 때우면 떨어짐');
eq(failedIds(mDoc([...five.map((x, i) => mRow(x, V[0], `https://example.com/p/${i}`)), mRow(five[0], V[1], 'https://example.com/p/0')]), mc5), [], '출처 - 같은 경쟁사의 두 줄이 같은 페이지를 가리키는 것은 괜찮다');
eq(failedIds(mDoc(five.map((x, i) => mRow(x, V[0], i === 1 ? 'https://example.com' : `https://example.com/p/${i}`))), mc5), ['m_srcdeep'], '출처 - 사이트 첫 화면 주소면 떨어짐');
eq(failedIds(mDoc(five.map((x, i) => mRow(x, V[0], i === 1 ? '' : `https://example.com/p/${i}`))), mc5), ['m_rowsrc'], '출처 - 근거 칸이 비면 떨어짐');
eq(failedIds(mDoc(five.map((x, i) => mRow(x, V[0], i === 1 ? '확인 불가' : `https://example.com/p/${i}`))), mc5), [], '출처 - 찾지 못한 줄을 「확인 불가」로 적으면 통과');
eq(failedIds(mDoc(five.map((x) => mRow(x, V[0], '확인 불가'))), mc5), ['m_url'], '출처 - 모든 줄이 「확인 불가」면 조사하지 못한 것이므로 떨어짐');
eq(failedIds(mDoc(five.map((x, i) => mRow(x, V[0], i === 1 ? '확인 불가' : `https://example.com/p/${i}`)), '## 시사점\n- 의미'), mc5), ['m_unsure'], '출처 - 표 안의 「확인 불가」만으로는 목록이 있는 것으로 보지 않는다');
eq(failedIds(mDoc(five.map((x, i) => mRow(x, V[0], `example.com/p/${i}`))), mc5), ['m_url', 'm_rowsrc'], '출처 - https 로 시작하지 않는 글은 주소로 보지 않는다');
eq([isRootUrl('https://a.com'), isRootUrl('https://a.com/'), isRootUrl('https://a.com/#top'), isRootUrl('https://a.com/pricing'), isRootUrl('https://a.com/?id=3')], [true, true, true, false, false], '첫 화면 주소 판정');
const gRow = (name: string, url: string, quote = '"업력 7년 이내 중소기업"', fit = '확인 필요', cert = '없음') => `| ${name} | 가 기관 | 2027-03-01 | ${quote} | ${cert} | ${fit} | ${url} |`;
const gDoc = (rows: string[], tail = '## 확인 필요\n- 항목\n\n## 확인 불가\n- 없음\n\n신청 여부는 담당자가 정합니다.') => ['| 사업명 | 주관 기관 | 마감일 | 지원 자격 | 인증 조건 | 우리 조건과 맞는지 | 공고 원문 주소 |', '| --- | --- | --- | --- | --- | --- | --- |', ...rows, '', tail].join('\n');
eq(failedIds(gDoc([gRow('가 사업', 'https://example.com/n/1'), gRow('나 사업', 'https://example.com/n/2')]), gc), [], '지원사업 출처 - 공고마다 다른 주소면 통과');
eq(failedIds(gDoc([gRow('가 사업', 'https://example.com/n/1'), gRow('나 사업', 'https://example.com/n/1')]), gc), ['g_srcvar'], '지원사업 출처 - 같은 주소를 두 공고에 쓰면 떨어짐');
eq(failedIds(gDoc([gRow('가 사업', 'https://example.com/')]), gc), ['g_srcdeep'], '지원사업 출처 - 사이트 첫 화면 주소면 떨어짐');
eq(failedIds(gDoc([gRow('가 사업', '확인 불가')]), gc), ['g_url'], '지원사업 출처 - 주소를 찾지 못한 공고는 표에 둘 수 없다');
eq(failedIds(gDoc([gRow('가 사업', 'https://example.com/n/1')], '## 확인 필요\n- 항목\n\n신청 여부는 담당자가 정합니다.'), gc), ['g_unsure'], '지원사업 출처 - 「확인 불가」 목록이 없으면 떨어짐');
eq(failedIds(gDoc([gRow('가 사업', 'https://example.com/n/1', '확인 불가')]), gc), [], '지원사업 출처 - 자격 문장을 찾지 못했으면 「확인 불가」로 적어도 된다');
for (const a of ['market', 'grant', 'feature'] as const) ok(HUMAN_CHECKS[a].length >= 2, `사람 확인 항목이 있다(${a})`);
ok(HUMAN_CHECKS.market.some((x) => x.includes('실제로 열리')) && HUMAN_CHECKS.grant.some((x) => x.includes('실제로 열리')), '사람 확인 - 주소가 실제로 열리는지는 사람 몫으로 적혀 있다');
ok(!CHECK_META.market.some((c) => c.label.includes('열리')) && !CHECK_META.grant.some((c) => c.label.includes('열리')), '자동 검증 기준에는 「열리는지」가 없다(통과시킨 것처럼 보이지 않게)');

// ── 답 2. 경쟁사 5~8곳 · 관점 여섯 가지 · 주간 점검 ──
eq(MARKET_VIEWS, ['기능', '가격', 'AI 전략', '고객 사례', '최근 출시 · 공지', '연동 대상'], '관점 여섯 가지');
eq(DEFAULT_MARKET.views, MARKET_VIEWS, '관점 - 처음 값은 여섯 가지 모두');
ok(MARKET_VIEWS.every((v) => mp.includes(`- ${v}:`)) && mp.includes('ERP') && mp.includes('어느 업종'), '관점 - 지시문에 여섯 가지와 찾을 것이 들어감');
ok(mp.includes('매주 1회') && mp.includes('6곳'), '시장조사 - 주 1회 점검과 경쟁사 수');
eq(SAMPLE_COMPANY.competitors.length, 6, '예시 경쟁사는 5~8곳 안');
const cnt = (k: number) => { const ns = Array.from({ length: k }, (_, i) => `시험 ${i + 1}사`); return failedIds(mDoc(ns.map((x, i) => mRow(x, V[0], `https://example.com/q/${i}`))), marketChecks({ names: ns, views: V, usePrev: false })); };
eq([cnt(4), cnt(5), cnt(8), cnt(9)], [['m_count'], [], [], ['m_count']], '경쟁사 수 - 4곳 · 9곳은 떨어지고 5곳 · 8곳은 통과');
eq(failedIds(mDoc(five.map((x, i) => mRow(x, i === 0 ? '마케팅' : V[0], `https://example.com/p/${i}`))), mc5), ['m_view'], '관점 - 고르지 않은 관점이 적히면 떨어짐');
eq(failedIds(mDoc(five.map((x, i) => mRow(x, V[i], `https://example.com/p/${i}`))), marketChecks({ names: five, views: [V[0]], usePrev: false })), ['m_view'], '관점 - 고른 관점을 줄이면 같은 결과도 떨어짐');
eq([weekStart('2026-12-09'), weekStart('2026-12-07'), weekStart('2026-12-13'), weekStart('2026-12-14'), weekStart('2027-01-01')], ['2026-12-07', '2026-12-07', '2026-12-07', '2026-12-14', '2026-12-28'], '주간 점검 - 한 주는 월요일에 시작(일요일은 그 주의 끝)');
const run = (id: string, at: string, text: string): Saved => ({ id, agent: 'market', at, cond: '', text });
const wk1 = mDoc([mRow('가상 B사', '기능', 'https://example.com/b/1').replace('바뀐 내용 한 문장', '보고서 기능 추가'), mRow('가상 B사', '가격', 'https://example.com/b/2').replace('바뀐 내용 한 문장', '기본 요금제 인상'), mRow('가상 C사', '기능', 'https://example.com/c/1').replace('바뀐 내용 한 문장', '모바일 앱 출시'), mRow('가상 D사', '기능', '확인 불가').replace('바뀐 내용 한 문장', '확인된 변화 없음')]);
const wk2 = mDoc([mRow('가상 B사', '기능', 'https://example.com/b/1').replace('바뀐 내용 한 문장', '보고서  기능 추가'), mRow('가상 B사', '가격', 'https://example.com/b/3').replace('바뀐 내용 한 문장', '기본 요금제 동결'), mRow('가상 C사', 'AI 전략', 'https://example.com/c/2').replace('바뀐 내용 한 문장', 'AI 요약 발표'), mRow('가상 D사', '기능', '확인 불가').replace('바뀐 내용 한 문장', '확인된 변화 없음')]);
const dr = diffMarket(wk1, wk2);
eq(dr.map((r) => `${r.name}/${r.view}/${r.kind}`), ['가상 B사/기능/같음', '가상 B사/가격/바뀜', '가상 C사/AI 전략/새로 생김', '가상 C사/기능/사라짐'], '주간 점검 - 경쟁사 × 관점으로 맞대어 달라진 점(띄어쓰기 차이는 같음, 두 번 모두 변화 없음은 뺌)');
eq(diffCount(dr), { added: 1, gone: 1, changed: 1, same: 1 }, '주간 점검 - 달라진 점 세기');
eq(dr[1].before + ' → ' + dr[1].after, '기본 요금제 인상 → 기본 요금제 동결', '주간 점검 - 앞 · 뒤를 나란히');
eq(diffMarket(wk1, wk1).every((r) => r.kind === '같음'), true, '주간 점검 - 같은 결과끼리는 모두 같음');
eq(diffMarket('표 없음', wk1).every((r) => r.kind === '새로 생김'), true, '주간 점검 - 앞 결과를 읽지 못하면 모두 새로 생김');
const arch0: Saved[] = [run('a', '2026-12-01 10:00', wk1), { id: 'g', agent: 'grant', at: '2026-12-09 09:00', cond: '', text: '' }];
const ws0 = weekStatus(arch0, TODAY);
eq([ws0.done, ws0.daysAgo, ws0.count, ws0.from, ws0.to], [false, 8, 1, '2026-12-07', '2026-12-13'], '주간 점검 - 지난주에만 했으면 이번 주는 점검 전(다른 에이전트 결과는 세지 않는다)');
const ws1 = weekStatus([run('b', '2026-12-08 09:30', wk2), run('b2', '2026-12-07 09:30', wk2), ...arch0], TODAY);
eq([ws1.done, ws1.daysAgo, ws1.count, ws1.weeks, ws1.last?.id], [true, 1, 3, 2, 'b'], '주간 점검 - 이번 주에 보관했으면 점검함, 같은 주의 두 번은 한 주로 센다');
eq(weekStatus([], TODAY).done, false, '주간 점검 - 보관한 것이 없으면 점검 전');

// ── 답 3. 기업부설연구소 ──
ok(gp.includes('기업부설연구소: 알려 주지 않음'), '연구소 - 고르지 않으면 「알려 주지 않음」으로 들어감');
ok(grantPrompt({ ...SAMPLE_COMPANY, lab: '없음' }, DEFAULT_GRANT, DEFAULT_HARNESS, TODAY).includes('기업부설연구소: 미보유') && grantPrompt({ ...SAMPLE_COMPANY, lab: '있음' }, DEFAULT_GRANT, DEFAULT_HARNESS, TODAY).includes('기업부설연구소: 보유'), '연구소 - 회사 조건이 지시문에 들어감');
ok(gp.includes('연구개발전담부서') && gp.includes('「맞음」이라고 적지 말아줘'), '연구소 - 자격 판단 규칙이 지시문에 들어감');
eq([needsLab('"기업부설연구소를 보유한 중소기업"'), needsLab('연구개발 전담부서 보유 기업'), needsLab('"기업부설연구소가 없어도 신청할 수 있음"'), needsLab('"업력 7년 이내 중소기업"')], [true, true, false, false], '연구소 - 자격 문장에 보유 조건이 걸렸는지 읽기');
const labDoc = (fit: string) => gDoc([gRow('연구 과제', 'https://example.com/n/9', '"기업부설연구소를 보유한 중소기업"', fit)]);
const labFail = (lab: '' | '있음' | '없음', fit: string) => failedIds(labDoc(fit), grantChecks({ today: TODAY, minDays: 14, lab, usePrev: false }));
eq([labFail('', '맞음'), labFail('없음', '맞음'), labFail('있음', '맞음')], [['g_lab'], ['g_lab'], []], '연구소 - 보유가 아닌데 「맞음」이면 떨어지고, 보유면 통과');
eq([labFail('', '확인 필요'), labFail('없음', '안 맞음'), labFail('없음', '확인 필요')], [[], [], []], '연구소 - 「확인 필요」 · 「안 맞음」은 통과');
eq(failedIds(gDoc([gRow('일반 과제', 'https://example.com/n/8', '"기업부설연구소가 없어도 신청할 수 있음"', '맞음')]), grantChecks({ today: TODAY, minDays: 14, lab: '없음', usePrev: false })), [], '연구소 - 「없어도 된다」는 공고는 걸리지 않는다');
eq([failedIds(sampleGrant(TODAY, 14, '있음', true), grantChecks({ today: TODAY, minDays: 14, lab: '있음', usePrev: false })), failedIds(sampleGrant(TODAY, 14, '없음', true), grantChecks({ today: TODAY, minDays: 14, lab: '없음', usePrev: false }))], [[], []], '연구소 - 통과 예시는 회사 조건을 따라간다');
ok(retryPrompt(runChecks(labDoc('맞음'), grantChecks({ today: TODAY, minDays: 14, lab: '없음', usePrev: false })), 1, 2).includes('「미보유」'), '연구소 - 다시 시키는 지시문에 우리 조건이 적힌다');

// ── 답 4. 마감까지 최소 일수 처음 값 30일(2차) → 7일(5차) ──
eq([GRANT_MIN_DAYS, DEFAULT_GRANT.minDays, NEAR_DAYS], [7, 7, 14], '최소 일수 - 처음 값은 7일, 마감 임박은 14일 안(5차 요청자 답)');
eq(upgradeGrantIn({ keywords: ['AI'], region: '', minDays: 30, usePrev: false }, DEFAULT_GRANT).minDays, 30, '최소 일수 - 2~4차에 저장된 30일은 바꾸지 않는다(화면에 「7일로 맞추기」만)');
ok(grantPrompt(SAMPLE_COMPANY, { ...DEFAULT_GRANT, minDays: 45 }, DEFAULT_HARNESS, TODAY).includes('45일 이상'), '최소 일수 - 화면에서 바꾼 값이 지시문에 들어감');
eq(upgradeGrantIn({ keywords: ['AI'], region: '부산', minDays: 14, usePrev: true }, DEFAULT_GRANT), { keywords: ['AI'], region: '부산', minDays: 14, usePrev: true }, '최소 일수 - 1차에 저장된 14일은 바꾸지 않는다');

// ── 답 5. 영업 단계 이름 바꾸기 ──
const st0 = DEFAULT_STAGES;
const r1 = renameStage(st0, 's1', ' 잠재 고객 ');
ok(r1.ok && r1.stages[0].name === '잠재 고객' && r1.stages[0].was.join() === '리드' && r1.stages[0].id === 's1', '단계 - 이름을 바꾸면 옛 이름이 남고 id 는 그대로');
const st1 = r1.ok ? r1.stages : st0;
eq([renameStage(st1, 's2', '').ok, renameStage(st1, 's2', '잠재 고객').ok, renameStage(st1, 's2', '리드').ok, renameStage(st1, 's9', '가').ok], [false, false, false, false], '단계 - 빈 이름 · 다른 단계의 지금 이름 · 옛 이름 · 없는 단계는 받지 않는다');
eq(st0[0].name, '리드', '단계 - 원래 목록은 바뀌지 않는다');
const r2 = renameStage(st1, 's1', '발굴');
const st2 = r2.ok ? r2.stages : st1;
eq(st2[0].was, ['리드', '잠재 고객'], '단계 - 두 번 바꾸면 옛 이름이 둘');
const r3 = renameStage(st2, 's1', '리드');
ok(r3.ok && r3.stages[0].name === '리드' && r3.stages[0].was.join() === '잠재 고객,발굴', '단계 - 옛 이름으로 되돌릴 수 있다');
const r4 = renameStage(st1, 's1', '잠재 고객');
ok(r4.ok && r4.stages[0].was.join() === '리드', '단계 - 같은 이름으로는 기록이 늘지 않는다');
eq(pickStages(['s1', 's3'], st1).map((s) => s.name), ['잠재 고객', '견적'], '단계 - id 로 고른 단계는 이름을 바꿔도 그대로 골라져 있다');
eq(pickStages(['리드', '상담'], st1).map((s) => s.id), ['s1', 's2'], '단계 - 1차 자료(이름)와 옛 이름으로도 고른다');
eq([stageOf('잠재고객', st1)?.old, stageOf('리드', st1)?.old, stageOf('리드', st1)?.stage.name, stageOf('없는 단계', st1)], [false, true, '잠재 고객', null], '단계 - 칸의 글이 지금 이름인지 옛 이름인지');
const co1: Company = { ...SAMPLE_COMPANY, stages: st1 };
const fp1 = featurePrompt(co1, DEFAULT_FEATURE, DEFAULT_HARNESS);
ok(fp1.includes('잠재 고객 → 상담') && fp1.includes('「잠재 고객」') && !fp1.includes('「리드」') && !fp1.includes('리드 →'), '단계 - 지시문이 새 이름을 쓴다(고른 단계는 그대로)');
const SN1 = st1.map((s) => s.name);
const fc1 = featureChecks({ ...fcx, stages: SN1 });
eq(failedIds(fOk, fc1), ['f_stage', 'f_steps'], '단계 - 이름을 바꾼 뒤 옛 이름으로 적힌 새 결과는 떨어짐(표의 단계 칸 · 단계별 어려움)');
eq(failedIds(sampleFeature(SN1, 6, true), fc1), [], '단계 - 새 이름으로 적힌 결과는 통과');
ok(runChecks(fOk, fc1).find((r) => r.id === 'f_stage')!.fix.includes('「잠재 고객」'), '단계 - 다시 시키는 말이 새 이름을 알려 준다');
const conv = withCurrentStages(fOk, st1);
ok(conv.changed.length === 1 && conv.changed[0].from === '리드' && conv.changed[0].to === '잠재 고객', '단계 - 보관한 결과의 옛 이름을 지금 이름으로 대응');
eq(failedIds(conv.text, fc1), [], '단계 - 대응해 읽은 보관 결과는 지금 기준으로 통과');
ok(conv.text.includes('(가상 예시) 리드 단계에서 반복되는 어려움'), '단계 - 표의 단계 칸만 바꾸고 다른 칸의 글은 건드리지 않는다');
eq(withCurrentStages(fOk, st0).changed, [], '단계 - 이름을 바꾸지 않았으면 그대로');
eq(aliasesUsed(['리드', '리드', '상담', '잠재 고객'], st1), [{ from: '리드', to: '잠재 고객' }], '단계 - 옛 이름으로 적힌 칸만 모은다');
const fPrev: Saved = { id: 'f', agent: 'feature', at: '2026-12-01 10:00', cond: '', text: fOk };
ok(featurePrompt(co1, { ...DEFAULT_FEATURE, usePrev: true }, DEFAULT_HARNESS, fPrev).includes('「리드」 → 「잠재 고객」'), '단계 - 지난 결과를 넣을 때 옛 이름 대응을 알려 준다');
ok(!featurePrompt(SAMPLE_COMPANY, DEFAULT_FEATURE, DEFAULT_HARNESS, fPrev).includes('옛 단계 이름'), '단계 - 바꾼 적이 없으면 대응 안내가 없다');

// ── 판 올리기: 1차 자료는 덮어쓰지 않고 없는 칸만 채운다 ──
const V1_COMPANY = { intro: '우리 회사 소개', industries: ['물류'], headcount: '12명', years: '3년', region: '부산', revenue: '5억 원 미만', competitors: [{ id: 'k1', name: '실제 가', url: 'https://a.example/' }, { id: 'k2', name: '실제 나', url: '' }], features: ['견적'] };
const V1_HARNESS = { ban: ['내 금지'], mark: [MARK_V1], source: ['내 출처'], permissions: [{ id: 'p1', action: '찾기', level: 'AUTO' }], maxRetry: 3, off: { market: ['m_date'], grant: [], feature: [] } };
const V1 = {
  company: V1_COMPANY, harness: V1_HARNESS,
  market_in: { picked: ['k1'], period: '최근 3개월', views: ['기능', '가격'], usePrev: true },
  grant_in: { keywords: ['물류'], region: '부산', minDays: 14, usePrev: false },
  feature_in: { industry: '물류', stages: ['리드', '견적'], count: 4, usePrev: false },
  archive: [{ id: 'z1', agent: 'market', at: '2026-12-08 10:00', cond: 'c', text: 't' }],
  market_check_result: '붙여 둔 결과',
};
const NOW = '2026-12-09T03:00:00.000Z';
const up1 = bootUpgrade(V1, DEFAULTS, NOW);
const upC = up1.company as Company;
eq(Object.fromEntries(Object.keys(V1_COMPANY).map((k) => [k, (upC as unknown as Record<string, unknown>)[k]])), V1_COMPANY, '판 올리기 - 회사 조건의 있던 값은 그대로');
eq([upC.lab, upC.inno, upC.stages.map((s) => s.name).join()], ['', '', '리드,상담,견적,계약,유지'], '판 올리기 - 없는 칸(연구소 · 이노비즈 · 단계 이름)만 처음 값으로 채운다');
eq(up1.harness, { ...V1_HARNESS, web: true, openDays: 7 }, '판 올리기 - Harness 설정은 그대로(예전 문장도 스스로 바꾸지 않는다), 없던 칸(웹 열람 · 열어 본 날 범위)만 처음 값으로');
eq(up1.market_in, V1.market_in, '판 올리기 - 시장조사 조건은 그대로(관점 2가지 · 기간)');
eq(up1.grant_in, V1.grant_in, '판 올리기 - 최소 일수 14일은 그대로');
eq(up1.feature_in, { industry: '물류', stages: ['s1', 's3'], count: 4, usePrev: false }, '판 올리기 - 고른 단계는 이름에서 id 로 옮긴다(고른 것은 같다)');
ok(!('archive' in up1) && !('market_check_result' in up1) && up1.ver === SCHEMA, '판 올리기 - 보관함과 붙여 둔 결과는 손대지 않고 판 번호만 적는다');
const st = up1.stamps as Record<string, { at: string; by: string }>;
eq([Object.keys(st).length, st['company.intro'], st['in.feature']?.at], [ITEM_KEYS.length - NEW_IN_3.length - NEW_IN_4.length, { at: NOW, by: '' }, NOW], '판 올리기 - 1차에 저장돼 있던 묶음에는 고친 기록(판 올린 때)을 붙인다(3차 · 4차에 생긴 항목은 빼고)');
eq(bootUpgrade({ ...V1, ...up1 }, DEFAULTS, '2027-01-01T00:00:00.000Z'), {}, '판 올리기 - 두 번째는 아무것도 쓰지 않는다');
eq(bootUpgrade({}, DEFAULTS, NOW), { ver: SCHEMA }, '판 올리기 - 저장한 것이 없으면 판 번호만 적는다(예시 값을 저장하지 않는다)');
eq(bootUpgrade({ ver: SCHEMA + 1, company: V1_COMPANY }, DEFAULTS, NOW), {}, '판 올리기 - 더 새 판의 자료는 건드리지 않는다');
eq(Object.keys(bootUpgrade({ archive: V1.archive }, DEFAULTS, NOW)), ['ver'], '판 올리기 - 보관함만 있던 사람은 판 번호만');
eq(Object.keys(upgradeStore({ company: V1_COMPANY }, DEFAULTS)).sort(), ['company', 'ver'], '판 올리기 - 저장돼 있지 않던 열쇠는 만들지 않는다');
eq(upgradeCompany({ ...V1_COMPANY, lab: '있음', stages: st1 }).stages[0].name, '잠재 고객', '판 올리기 - 2차 값은 그대로 읽는다');

// ── 답 6-가. 팀 공유 파일: 덮어쓰지 않고 합치기 ──
const base: State = { company: SAMPLE_COMPANY, harness: DEFAULT_HARNESS, market: DEFAULT_MARKET, grant: DEFAULT_GRANT, feature: DEFAULT_FEATURE, archive: [], stamps: {} };
const T1 = '2026-12-09T01:00:00.000Z', T2 = '2026-12-09T02:00:00.000Z', T3 = '2026-12-09T03:00:00.000Z';
const A: State = { ...base, company: { ...SAMPLE_COMPANY, headcount: '40명', region: '대전', lab: '있음' }, stamps: { 'company.headcount': { at: T2, by: '가' }, 'company.region': { at: T1, by: '가' }, 'company.lab': { at: T1, by: '가' } }, archive: [run('a1', '2026-12-08 10:00', 'A 결과'), run('s1', '2026-12-07 10:00', '같은 결과')] };
const B: State = { ...base, company: { ...SAMPLE_COMPANY, headcount: '45명', region: '광주', years: '9년', revenue: '10억' }, stamps: { 'company.headcount': { at: T1, by: '나' }, 'company.region': { at: T3, by: '나' }, 'company.revenue': { at: T3, by: '나' } }, archive: [run('b1', '2026-12-09 09:00', 'B 결과'), run('s1', '2026-12-07 10:00', '같은 결과'), run('s9', '2026-12-08 10:00', 'A 결과')] };
const fileB = JSON.stringify(toBundle(B, '나', T3));
const pb = parseBundle(fileB, DEFAULTS);
ok(pb.ok && pb.bundle.by === '나' && pb.bundle.archive.length === 3 && pb.bundle.version === SCHEMA, '공유 파일 - 받은 파일을 다시 읽는다');
const mg = pb.ok ? mergeBundle(A, pb.bundle) : null;
eq(mg && [mg.next.company.headcount, mg.next.company.region, mg.next.company.revenue, mg.next.company.years, mg.next.company.lab], ['40명', '광주', '10억', '6년', '있음'], '합치기 - 같은 항목은 더 나중에 고친 쪽, 가져온 쪽에 기록이 없으면 내 값, 내 쪽에 기록이 없으면 가져온 값');
eq(mg && mg.changes.map((c) => `${c.key}:${c.take}`).sort(), ['company.headcount:false', 'company.lab:false', 'company.region:true', 'company.revenue:true', 'company.years:false'], '합치기 - 다른 항목마다 어느 쪽인지 알려 준다');
eq(mg && [mg.next.stamps['company.region'], mg.next.stamps['company.headcount']], [{ at: T3, by: '나' }, { at: T2, by: '가' }], '합치기 - 누가 언제 고쳤는지가 따라온다');
eq(mg && [mg.next.archive.map((s) => s.id), mg.added.map((s) => s.id), mg.dup], [['b1', 'a1', 's1'], ['b1'], 2], '합치기 - 보관함은 겹치지 않게 더하고(같은 id · 같은 내용은 하나), 최근 것부터');
ok(mg && A.archive.every((s) => mg.next.archive.includes(s)), '합치기 - 내 보관함의 결과는 하나도 빠지지 않는다');
eq(A.company.region, '대전', '합치기 - 원래 자료는 바뀌지 않는다(화면이 미리 보여 준 뒤 저장한다)');
const again = mg && pb.ok ? mergeBundle(mg.next, pb.bundle) : null;
eq(again && [again.changes.filter((c) => c.take).length, again.added.length], [0, 0], '합치기 - 같은 파일을 한 번 더 합쳐도 달라지지 않는다');
const same = mergeBundle(A, toBundle(A, '가'));
eq([same.changes.length, same.added.length, same.dup], [0, 0, 2], '합치기 - 내 파일을 내가 가져오면 바뀌는 것이 없다');
const tie = mergeBundle({ ...A, stamps: { ...A.stamps, 'company.region': { at: T3, by: '가' } } }, toBundle(B, '나'));
eq(tie.next.company.region, '대전', '합치기 - 고친 때가 같으면 내 값을 둔다');
eq([parseBundle('{', DEFAULTS).ok, parseBundle('{"app":"ah-project02","version":2}', DEFAULTS).ok, parseBundle(JSON.stringify({ ...JSON.parse(fileB), version: SCHEMA + 1 }), DEFAULTS).ok, parseBundle('{"app":"ah-project04","version":2}', DEFAULTS).ok, parseBundle('[]', DEFAULTS).ok], [false, false, false, false, false], '공유 파일 - 깨진 글 · 다른 앱 · 더 새 판 · 내용 없는 파일은 받지 않는다');
const dirty = parseBundle(JSON.stringify({ ...JSON.parse(fileB), archive: [{ id: 'x', agent: 'hack', text: 't' }, { id: 'y', agent: 'grant', at: '2026-12-01 10:00', cond: '', text: 't', by: '나' }, 3], stamps: { 'company.intro': { at: 'not a date', by: '나' }, evil: { at: T1, by: '나' }, 'company.region': { at: T3, by: '나' } } }), DEFAULTS);
ok(dirty.ok && dirty.bundle.archive.length === 1 && dirty.bundle.archive[0].by === '나' && Object.keys(dirty.bundle.stamps).join() === 'company.region', '공유 파일 - 모양이 맞지 않는 보관 결과 · 고친 기록은 걸러 낸다');
ok(!fileB.includes('"cloud"') && !fileB.includes('auth') && !/"key"|"url":\s*"https:\/\/[a-z0-9]+\.supabase/.test(fileB), '공유 파일 - 연결 정보 · 로그인은 들어가지 않는다');
eq(changedKeys(base, { ...base, company: { ...base.company, lab: '없음' }, grant: { ...base.grant, minDays: 60 } }), ['company.lab', 'in.grant'], '고친 기록 - 달라진 항목만 고른다');

// ── 답 6-나. 팀 공유 저장(우리 팀 Supabase): 공개 키만 · 합치는 계획 ──
const b64u = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (role: string) => `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ iss: 'supabase', ref: 'abcdefghijklmnopqrst', role, iat: 1, exp: 2 })}.c2lnbmF0dXJl`;
eq([checkKey(jwt('anon')).ok, checkKey('sb_publishable_' + 'a1B2c3D4e5F6g7H8').ok], [true, true], '공개 키 - anon · publishable 은 받는다');
eq([checkKey(jwt('service_role')).ok, checkKey('sb_secret_' + 'a1B2c3D4e5F6g7H8').ok, checkKey(jwt('authenticated')).ok, checkKey('아무 글').ok, checkKey('').ok, checkKey('eyJ.깨진.키').ok, checkKey(jwt('anon') + '\n' + jwt('service_role')).ok], [false, false, false, false, false, false, false], '공개 키 - service_role · secret · 다른 역할 · 엉뚱한 글 · 빈 값 · 깨진 키 · 두 키를 붙인 글은 받지 않는다');
const sk = checkKey(jwt('service_role'));
ok(!sk.ok && sk.why.includes('비밀') && sk.why.includes('저장하지 않았습니다'), '공개 키 - 비밀 키는 저장하지 않았다고 알린다');
const sk2 = checkKey('sb_secret_' + 'a1B2c3D4e5F6g7H8');
ok(!sk2.ok && sk2.why.includes('비밀') && sk2.why.includes('저장하지 않았습니다'), '공개 키 - sb_secret 키도 비밀 키라고 알린다');
const cu = checkUrl(' https://abcdefghijklmnopqrst.supabase.co/ ');
ok(cu.ok && cu.url === 'https://abcdefghijklmnopqrst.supabase.co', '프로젝트 주소 - 끝의 / 와 빈칸은 떼고 받는다');
eq([checkUrl('http://abc.supabase.co').ok, checkUrl('https://abc.supabase.co/rest/v1').ok, checkUrl('abc.supabase.co').ok, checkUrl('').ok], [false, false, false, false], '프로젝트 주소 - http · 경로가 붙은 주소 · https 없는 글 · 빈 값은 받지 않는다');
const cc = checkConfig('https://abcdefghijklmnopqrst.supabase.co', jwt('service_role'));
ok(!cc.ok && cc.why.includes('비밀'), '연결 - 주소가 맞아도 비밀 키면 거부한다');
ok(!checkConfig('틀린 주소', jwt('service_role')).ok && (checkConfig('틀린 주소', jwt('service_role')) as { why: string }).why.includes('비밀'), '연결 - 주소가 틀려도 비밀 키 경고가 먼저다');
eq([explain(new TypeError('Failed to fetch')).kind, explain({ message: 'Invalid API key', status: 401 }).kind, explain({ code: 'PGRST205', message: "Could not find the table 'public.ahp04_items' in the schema cache" }).kind, explain({ code: 'PGRST202', message: 'Could not find the function public.ahp04_whoami' }).kind, explain({ code: '42501', message: 'new row violates row-level security policy' }).kind, explain({ message: 'Invalid login credentials' }).kind, explain({ message: 'Email not confirmed' }).kind, explain({ message: 'User already registered' }).kind, explain({ message: '무슨 일' }).kind],
  ['network', 'key', 'no-table', 'no-table', 'not-member', 'login', 'confirm', 'exists', 'other'], '오류 풀이 - 닿지 못함 · 키 틀림 · 표 없음 · 허용 목록에 없음 · 로그인 · 이메일 확인 · 이미 가입을 가른다');
ok(explain({ code: 'PGRST205' }).text.includes('SQL') && explain({ code: '42501' }).text.includes('허용 목록') && explain({ message: 'Invalid API key' }).text.includes('공개 키'), '오류 풀이 - 무엇을 하면 되는지 적는다');
const local: State = { ...A, stamps: { ...A.stamps } };
const p0 = planSync(local, [], [], '가', T3, DEFAULTS);
eq([p0.upserts.filter((r) => r.kind === 'item').length, p0.upserts.filter((r) => r.kind === 'archive').map((r) => r.id).sort(), p0.incoming, p0.merge.changes.length], [ITEM_KEYS.length, ['a1', 's1'], 0, 0], '팀 저장 - 비어 있으면 내 자료를 모두 올리고 내 자료는 바뀌지 않는다');
eq([JSON.stringify(p0.next.company) === JSON.stringify(A.company), p0.upserts.find((r) => r.id === 'company.headcount')?.updated_at, p0.upserts.find((r) => r.id === 'company.intro')?.updated_at, Object.keys(p0.seeded).length], [true, T2, T3, ITEM_KEYS.length - 3], '팀 저장 - 고친 기록이 있으면 그때로, 없으면 지금 · 내 이름으로 올린다');
const asRows = (rows: Row[]): Row[] => rows.map((r) => ({ ...r }));
const remote = asRows(p0.upserts);
const p1 = planSync(p0.next, [], remote, '가', T3, DEFAULTS);
eq([p1.upserts.length, p1.incoming], [0, 0], '팀 저장 - 방금 올린 것과 다시 맞추면 올릴 것도 받을 것도 없다');
const set = (rows: Row[], id: string, v: unknown, at: string, by: string): Row[] => rows.map((r) => (r.id === id ? { ...r, data: { v }, updated_at: at, updated_by: by } : r));
const T4 = '2026-12-09T04:00:00.000Z', T0 = '2026-12-08T00:00:00.000Z';
const p2 = planSync(p0.next, [], set(set(remote, 'company.headcount', '99명', T4, '나'), 'company.region', '제주', T0, '나'), '가', T4, DEFAULTS);
eq([p2.next.company.headcount, p2.next.company.region, p2.incoming, p2.upserts.map((r) => r.id), p2.next.stamps['company.headcount']], ['99명', '대전', 1, ['company.region'], { at: T4, by: '나' }], '팀 저장 - 팀 쪽이 더 나중이면 내려받고, 내 쪽이 더 나중이면 그 항목만 올린다');
const withArch = [...remote, { kind: 'archive', id: 'r9', data: { id: 'r9', agent: 'grant', at: '2026-12-09 08:00', cond: '', text: '팀원 결과', by: '나' }, updated_at: T4, updated_by: '나', deleted: false } as Row];
const p3 = planSync(p0.next, [], withArch, '가', T4, DEFAULTS);
eq([p3.merge.added.map((s) => s.id), p3.next.archive.map((s) => s.id), p3.upserts.length, p3.incoming], [['r9'], ['r9', 'a1', 's1'], 0, 1], '팀 저장 - 팀원이 보관한 결과가 내 보관함에 더해진다');
const p4 = planSync(p0.next, [], remote.map((r) => (r.id === 'a1' ? { ...r, deleted: true } : r)), '가', T4, DEFAULTS);
eq([p4.removed.map((s) => s.id), p4.next.archive.map((s) => s.id), p4.upserts.length, p4.incoming], [['a1'], ['s1'], 0, 1], '팀 저장 - 팀에서 지운 결과는 내 보관함에서도 빠진다(다시 올리지 않는다)');
const afterDel: State = { ...p0.next, archive: p0.next.archive.filter((s) => s.id !== 'a1') };
const p5 = planSync(afterDel, ['a1'], remote, '가', T4, DEFAULTS);
eq([p5.upserts.map((r) => `${r.kind}/${r.id}/${r.deleted}`), p5.next.archive.map((s) => s.id), p5.merge.added.length], [['archive/a1/true'], ['s1'], 0], '팀 저장 - 내가 지운 결과는 지운 표시로 올리고 다시 내려받지 않는다');
const p6 = planSync(base, [], [{ kind: 'item', id: 'evil.key', data: { v: 'x' }, updated_at: T4, updated_by: 'x', deleted: false }, { kind: 'item', id: 'company.lab', data: { v: '이상한 값' }, updated_at: T4, updated_by: 'x', deleted: false }, { kind: 'item', id: 'company.stages', data: { nope: 1 }, updated_at: T4, updated_by: 'x', deleted: false }, { kind: 'archive', id: 'bad', data: { agent: 'hack', text: 3 }, updated_at: T4, updated_by: 'x', deleted: false }], '가', T4, DEFAULTS);
eq([p6.next.company.lab, p6.next.company.stages.length, p6.next.archive.length, p6.merge.changes.filter((c) => c.take).length], ['', 5, 0, 0], '팀 저장 - 모양이 맞지 않는 줄은 내 자료를 바꾸지 못한다');
eq(planSync(base, [], [], '', T4, DEFAULTS).upserts.every((r) => r.updated_by === null || typeof r.updated_by === 'string'), true, '팀 저장 - 이름이 없어도 올릴 수 있다');

// ── 연결하지 않으면 1차와 같다(브라우저 저장만) · 소스에 주소 · 키가 없다 ──
const mem = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); }, key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; } } });
const engine = await import('../src/cloud/engine');
eq([engine.getConfig(), engine.cloudStatus().connected, engine.cloudStatus().email], [null, false, ''], '연결 안 함 - 연결 정보가 없으면 꺼져 있다');
engine.pushSoon();
eq(engine.cloudStatus().busy, false, '연결 안 함 - 자동 올리기는 아무 일도 하지 않는다');
const refused = engine.connect('https://abcdefghijklmnopqrst.supabase.co', jwt('service_role'));
ok(!refused.ok && engine.getConfig() === null && !engine.cloudStatus().connected, '연결 - 비밀 키는 저장하지 않는다');
eq([...mem.keys()].filter((k) => k.includes('cloud')), [], '연결 - 거부한 키는 브라우저 저장소에 남지 않는다');
localStorage.setItem('ahp04_probe', '"1"');
eq(mem.get('ahp04_probe'), '"1"', '시험 준비 - 흉내 낸 저장소가 실제로 적힌다');
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = resolve(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const srcFiles = walk(resolve(process.cwd(), 'src')).filter((p) => /\.(ts|tsx|css|json)$/.test(p));
const leaks = srcFiles.filter((p) => /[a-z0-9]{20}\.supabase\.co|eyJ[A-Za-z0-9_-]{20,}\.eyJ|sb_(publishable|secret)_[A-Za-z0-9]{12,}/.test(readFileSync(p, 'utf8')));
eq(leaks, [], '소스에 Supabase 주소 · 키가 없다');
ok(readFileSync(resolve(process.cwd(), 'src/cloud/engine.ts'), 'utf8').includes("await import('@supabase/supabase-js')") && srcFiles.every((p) => !/^import (?!type)[^;]*from '@supabase\/supabase-js'/m.test(readFileSync(p, 'utf8'))), 'Supabase 라이브러리는 연결할 때만 불러온다(처음부터 불러오는 곳이 없다)');
const sql = readFileSync(resolve(process.cwd(), 'supabase/schema.sql'), 'utf8');
const made = [...sql.matchAll(/^\s*(?:create (?:or replace )?(?:table|function|policy)(?: if not exists)?|alter table|drop policy if exists|grant [a-z, ]+ on (?:table|function)|revoke all on (?:table|function))\s+(?:public\.)?([a-z0-9_]+)/gim)].map((m) => m[1]);
ok(made.length >= 20 && made.every((x) => x.startsWith('ahp04_')), `SQL - 만들고 고치는 이름이 모두 ahp04_ 로 시작한다(${made.length}곳)`);
ok(sql.includes("to_regclass('public.www_profiles')") && sql.includes("to_regclass('public.user_profiles')") && sql.includes('[내 이메일]') && !/for delete[^;]*ahp04_items|on public\.ahp04_items\s+for delete/i.test(sql), 'SQL - 실행 위치 가드 · 이메일 빈칸이 있고 items 에 delete 정책이 없다');
ok((sql.match(/set search_path = public/g) ?? []).length === 3 && (sql.match(/from public, anon/g) ?? []).length >= 5, 'SQL - 함수의 search_path 고정과 PUBLIC · anon 권한 끊기');

// ════════ 3차(2026-12-09) — 요청자 답 5가지 ════════

// ── 답 1. 팀의 AI 는 웹 검색 · 페이지 열람을 실제로 한다 → 「AI 가 웹을 직접 열어 봅니다」(처음 값 켬) ──
eq(DEFAULT_HARNESS.web, true, '웹 열람 - 처음 값은 켬');
for (const [name, p] of [['시장조사', mp], ['지원사업', gp]] as const) {
  ok(p.includes('직접 열어 본 페이지의 주소와 열어 본 날짜(YYYY-MM-DD)를 적어줘'), `웹 열람 ${name} - 켜면 줄마다 직접 열어 본 페이지의 주소와 열어 본 날짜를 적게 한다`);
  ok(!p.includes('조사를 시작하지 말고 그렇다고 먼저 알려줘'), `웹 열람 ${name} - 켜면 「볼 수 없으면 먼저 알려줘」 문장은 넣지 않는다`);
}
for (const [name, p] of [['시장조사', mpOff], ['지원사업', gpOff]] as const) ok(!p.includes('열어 본 날짜(YYYY-MM-DD)를 적어줘') && p.includes('지어내지'), `웹 열람 ${name} - 끄면 2차 규칙 그대로`);
ok(!fp.includes('열어 본 날짜') && !fp.includes('검색 · 열람을 할 수 없는'), '웹 열람 - 조사가 아닌 기능 기획 지시문은 달라지지 않는다');
ok(mp.includes('확인일은 네가 그 페이지를 직접 열어 본 날') && mpOff.includes('확인일은 네가 그 페이지를 연 날'), '웹 열람 - 시장조사의 확인일 = 열어 본 날');
ok(gp.includes('공고 원문 주소 | 열어 본 날」') && gp.includes(`https://(공고 상세 페이지) | ${TODAY} |`) && gp.includes('9) 맨 끝 줄에'), '웹 열람 - 지원사업 표에 「열어 본 날」 칸이 생기고 예시 · 번호가 따라간다');
ok(!gpOff.includes('열어 본 날') && gpOff.includes('8) 맨 끝 줄에') && gpOff.includes('공고 원문 주소」 순서로'), '웹 열람 - 끄면 지원사업 표에 「열어 본 날」 칸이 없다');
const gcWeb = grantChecks({ today: TODAY, minDays: 14, lab: '', web: true, usePrev: false });
const gOkWeb = sampleGrant(TODAY, 14, '', true, { web: true });
const gBadWeb = sampleGrant(TODAY, 14, '', false, { web: true });
eq(failedIds(gOkWeb, gcWeb), [], '웹 열람 - 통과 예시(열어 본 날 있음)는 모두 통과');
ok(failedIds(gBadWeb, gcWeb).includes('g_opened'), '웹 열람 - 다시 예시(열어 본 날이 빈 줄)는 그 기준에서 떨어짐');
eq(failedIds(gOk, gcWeb), ['g_opened'], '웹 열람 - 「열어 본 날」 칸이 아예 없는 결과는 그 기준에서만 떨어짐');
eq(failedIds(gOkWeb.replace(new RegExp(`\\| ${TODAY} \\|\\n`, 'g'), '| 2027-12-31 |\n'), gcWeb), ['g_opened'], '웹 열람 - 열어 본 날이 오늘보다 뒤면 떨어짐');
eq(failedIds(gOkWeb.replace(new RegExp(`\\| ${TODAY} \\|\\n`, 'g'), '| 2026-12-05 |\n'), gcWeb), [], '웹 열람 - 며칠 전에 열어 본 날은 통과');
ok(!gc.some((c) => c.id === 'g_opened') && failedIds(gOkWeb, gc).length === 0, '웹 열람 - 끄면 그 기준은 없고, 칸이 더 있는 결과도 통과');
eq(parseGrants(gOkWeb, TODAY).map((r) => r.opened), [TODAY, TODAY, TODAY, TODAY, TODAY, TODAY, TODAY], '웹 열람 - 열어 본 날을 줄마다 읽는다');
eq(parseGrants(gOk, TODAY).map((r) => [r.opened, r.openedRaw]), [[null, ''], [null, ''], [null, ''], [null, ''], [null, ''], [null, ''], [null, '']], '웹 열람 - 칸이 없으면 빈 값');
eq([upgradeHarness(V1_HARNESS, DEFAULT_HARNESS).web, upgradeHarness({ ...V1_HARNESS, web: false }, DEFAULT_HARNESS).web, upgradeHarness({ ...V1_HARNESS, web: '아니오' }, DEFAULT_HARNESS).web], [true, false, true], '웹 열람 - 2차 설정(칸 없음)은 켬으로 채우고, 끈 값은 그대로');
ok(HUMAN_CHECKS.market.some((x) => x.includes('실제로 열리')) && HUMAN_CHECKS.grant.some((x) => x.includes('실제로 열리')), '웹 열람 - 켜도 사람이 출처를 열어 보는 확인은 그대로 있다');
eq(brief('harness.web', true) + '/' + brief('harness.web', false), '켬/끔', '웹 열람 - 합치기 미리 보기에 켬 · 끔으로 보인다');

// ── 답 2. 「주간 점검」 한 주 = 월~일(확정, 바꾸지 않음) ──
const sunday = weekStatus([run('w', '2026-12-13 23:00', wk1)], '2026-12-13');
eq([sunday.from, sunday.to, sunday.done, weekStatus([run('w', '2026-12-13 23:00', wk1)], '2026-12-14').done], ['2026-12-07', '2026-12-13', true, false], '주간 점검 - 일요일에 보관한 것은 그 주에 들고, 월요일이 되면 새 주다');

// ── 답 3. 이노비즈 인증 보유 여부 ──
eq([SAMPLE_COMPANY.inno, EMPTY_COMPANY.inno], ['', ''], '이노비즈 - 처음 값은 「알려 주지 않음」');
const withInno = (inno: Lab, lab: Lab = '') => ({ ...SAMPLE_COMPANY, inno, lab });
ok(gp.includes('이노비즈 인증: 알려 주지 않음') && grantPrompt(withInno('있음'), DEFAULT_GRANT, DEFAULT_HARNESS, TODAY).includes('이노비즈 인증: 보유') && grantPrompt(withInno('없음'), DEFAULT_GRANT, DEFAULT_HARNESS, TODAY).includes('이노비즈 인증: 미보유'), '이노비즈 - 회사 조건이 지원사업 지시문의 맥락에 들어감');
ok(gp.includes('자격에 이노비즈 · 메인비즈 인증이나 벤처기업 확인이 「필수」로 걸려 있으면') && gp.includes('그 조건이 적힌 문장을 지원 자격 칸에 그대로 옮겨줘'), '이노비즈 - 자격 판단 규칙이 지시문에 들어감');
ok(!mp.includes('이노비즈') && !fp.includes('이노비즈'), '이노비즈 - 지원사업 조사 말고 다른 지시문에는 들어가지 않는다');
eq([needsInno('"이노비즈 인증을 받은 중소기업"'), needsInno('"Inno-Biz 인증 기업"'), needsInno('"INNOBIZ 확인서를 보유한 기업"'), needsInno('"이노비즈 인증이 없어도 신청할 수 있음"'), needsInno('"이노비즈 인증 기업 우대"'), needsInno('"이노비즈 기업은 가점 3점"'), needsInno('"업력 7년 이내 중소기업"')], [true, true, true, false, false, false, false], '이노비즈 - 자격 문장에 보유 조건이 걸렸는지 읽기(없어도 됨 · 우대 · 가점은 조건이 아니다)');
const innoDoc = (fit: string, quote = '"이노비즈 인증을 받은 중소기업"', cert = '이노비즈: 필수') => gDoc([gRow('인증 과제', 'https://example.com/n/7', quote, fit, cert)]);
const innoFail = (inno: Lab, fit: string, lab: Lab = '', quote?: string, cert?: string) => failedIds(innoDoc(fit, quote, cert), grantChecks({ today: TODAY, minDays: 14, lab, inno, usePrev: false }));
eq([innoFail('', '맞음'), innoFail('없음', '맞음'), innoFail('있음', '맞음')], [['g_inno'], ['g_inno'], []], '이노비즈 - 보유가 아닌데 「맞음」이면 떨어지고, 보유면 통과');
eq([innoFail('', '확인 필요'), innoFail('없음', '안 맞음'), innoFail('없음', '확인 필요')], [[], [], []], '이노비즈 - 「확인 필요」 · 「안 맞음」은 통과');
eq(innoFail('없음', '맞음', '', '"이노비즈 인증 기업 우대"', '이노비즈: 우대 · 가점(점수 미기재)'), [], '이노비즈 - 「우대」라고만 적힌 공고는 걸리지 않는다');
const EITHER = '"기업부설연구소 또는 이노비즈 인증을 보유한 중소기업"';
ok(isEither(EITHER) && !isEither('"이노비즈 인증을 받은 중소기업"'), '이노비즈 - 「~ 또는 ~」 문장 읽기');
eq([innoFail('없음', '맞음', '있음', EITHER), innoFail('있음', '맞음', '없음', EITHER), innoFail('없음', '맞음', '없음', EITHER), innoFail('', '맞음', '', EITHER)], [[], [], ['g_lab', 'g_inno'], ['g_lab', 'g_inno']], '이노비즈 - 연구소 또는 이노비즈 가운데 하나를 보유하면 「맞음」이 어긋나지 않고, 둘 다 아니면 두 기준에서 떨어짐');
eq([labConflict({ lab: true, inno: false, either: false, fit: '맞음' }, '없음', '있음'), innoConflict({ lab: false, inno: true, either: false, fit: '맞음' }, '없음', '있음')], [true, true], '이노비즈 - 「또는」이 아닌 문장에서는 다른 쪽 보유로 넘어가지 않는다');
for (const v of ['', '있음', '없음'] as Lab[]) eq(failedIds(sampleGrant(TODAY, 14, '', true, { inno: v }), grantChecks({ today: TODAY, minDays: 14, lab: '', inno: v, usePrev: false })), [], `이노비즈 - 통과 예시는 회사 조건(${v || '알려 주지 않음'})을 따라간다`);
ok(parseGrants(gOk, TODAY).filter((r) => r.inno).length === 1 && parseGrants(gOk, TODAY).filter((r) => r.lab).length === 1, '이노비즈 - 예시 표에서 이노비즈가 걸린 공고와 연구소가 걸린 공고를 따로 구분한다');
ok(retryPrompt(runChecks(innoDoc('맞음'), grantChecks({ today: TODAY, minDays: 14, lab: '', inno: '없음', usePrev: false })), 1, 2).includes('이노비즈 인증은 「미보유」'), '이노비즈 - 다시 시키는 지시문에 우리 조건이 적힌다');
eq([upgradeCompany(V1_COMPANY).inno, upgradeCompany({ ...V1_COMPANY, inno: '있음' }).inno, upgradeCompany({ ...V1_COMPANY, inno: '이상한 값' }).inno], ['', '있음', ''], '이노비즈 - 없는 칸은 「알려 주지 않음」, 있는 값은 그대로, 모양이 틀린 값은 받지 않는다');
ok(ITEM_KEYS.includes('company.inno') && brief('company.inno', '있음') === '보유', '이노비즈 - 팀과 합칠 때 따로 보는 항목이다');

// ── 답 4. 영업 단계를 더하고 빼고 순서를 바꾼다 ──
eq([STAGE_MIN, STAGE_MAX, liveStages(DEFAULT_STAGES).length], [2, 10, 5], '단계 - 2~10단계, 처음 값은 다섯 단계');
const a1 = addStage(DEFAULT_STAGES, ' 시연 ');
ok(a1.ok && a1.id === 's6' && a1.stages.length === 6 && a1.stages[5].name === '시연' && a1.stages[5].was.length === 0, '단계 더하기 - 맨 뒤에 붙고 새 id 를 받는다');
const S6 = a1.ok ? a1.stages : DEFAULT_STAGES;
eq(DEFAULT_STAGES.length, 5, '단계 더하기 - 원래 목록은 바뀌지 않는다');
eq([addStage(S6, '').ok, addStage(S6, ' 상 담 ').ok, addStage(st1, '리드').ok], [false, false, false], '단계 더하기 - 빈 이름 · 쓰고 있는 이름 · 다른 단계의 옛 이름은 받지 않는다');
let full: Stage[] = DEFAULT_STAGES;
for (let i = 0; i < 5; i++) { const r = addStage(full, `더한 단계 ${i + 1}`); if (r.ok) full = r.stages; }
ok(liveStages(full).length === STAGE_MAX && !addStage(full, '열한 번째').ok && (addStage(full, '열한 번째') as { why: string }).why.includes('10개까지'), '단계 더하기 - 10단계를 넘기지 못한다');
const m1 = moveStage(S6, 's6', -1);
eq(m1.ok && liveStages(m1.stages).map((s) => s.name), ['리드', '상담', '견적', '계약', '시연', '유지'], '단계 순서 - 한 칸 앞으로');
eq([moveStage(S6, 's1', -1).ok, moveStage(S6, 's6', 1).ok, moveStage(S6, 's99', 1).ok], [false, false, false], '단계 순서 - 맨 앞 · 맨 뒤를 넘기지 못하고 없는 단계는 받지 않는다');
const d1 = removeStage(S6, 's5');
ok(d1.ok && liveStages(d1.stages).map((s) => s.name).join() === '리드,상담,견적,계약,시연' && goneStages(d1.stages).map((s) => s.name).join() === '유지' && d1.stages.length === 6, '단계 빼기 - 쓰는 목록에서 빠지지만 이름은 「뺀 단계」로 남는다');
const S5 = d1.ok ? d1.stages : S6;
const m2 = moveStage(S5, 's6', -1);
eq(m2.ok && [liveStages(m2.stages).map((s) => s.name), goneStages(m2.stages).map((s) => s.name)], [['리드', '상담', '견적', '시연', '계약'], ['유지']], '단계 순서 - 뺀 단계는 건너뛰고 쓰는 단계끼리 바꾼다');
let two: Stage[] = DEFAULT_STAGES;
for (const id of ['s3', 's4', 's5']) { const r = removeStage(two, id); if (r.ok) two = r.stages; }
ok(liveStages(two).length === 2 && !removeStage(two, 's1').ok && (removeStage(two, 's1') as { why: string }).why.includes('2개 이상'), '단계 빼기 - 2단계 아래로 줄이지 못한다');
eq([removeStage(S5, 's5').ok, removeStage(S5, 's99').ok, renameStage(S5, 's5', '사후 관리').ok], [false, false, false], '단계 빼기 - 이미 뺀 단계 · 없는 단계는 받지 않고, 뺀 단계는 이름을 바꾸지 못한다');
const a2 = addStage(S5, '유지');
ok(!a2.ok && a2.why.includes('뺀 단계가 쓰던 이름') && a2.why.includes('되살리기'), '단계 더하기 - 뺀 단계의 이름으로 새로 만들지 않고 되살리기를 알려 준다');
ok(!renameStage(S5, 's1', '유지').ok, '단계 이름 - 뺀 단계의 이름으로 바꾸지 못한다(지난 결과를 잘못 잇지 않게)');
const a3 = addStage(S5, '사후 관리');
ok(a3.ok && a3.id === 's7', '단계 더하기 - 뺀 단계의 id 는 다시 쓰지 않는다');
const b1 = restoreStage(S5, 's5');
ok(b1.ok && liveStages(b1.stages).map((s) => `${s.id}:${s.name}`).join() === 's1:리드,s2:상담,s3:견적,s4:계약,s6:시연,s5:유지' && goneStages(b1.stages).length === 0 && !('gone' in b1.stages[5]), '단계 되살리기 - id · 이름 그대로 맨 뒤로 돌아온다');
eq([restoreStage(S5, 's1').ok, restoreStage(full, 's5').ok], [false, false], '단계 되살리기 - 쓰고 있는 단계는 받지 않는다');
eq(pickStages(['s1', 's5', 's6', '유지'], S5).map((s) => s.name), ['리드', '시연'], '단계 - 뺀 단계는 고른 것에서 빠진다');
eq(upgradeFeatureIn({ industry: '제조', stages: ['s1', 's5', 's6'], count: 6, usePrev: false }, DEFAULT_FEATURE, S5).stages, ['s1', 's6'], '단계 - 저장된 조건에서도 뺀 단계는 빠진다');
eq([stageOf('유지', S5)?.gone, stageOf('유지', S5)?.stage.name, stageOf('시연', S5)?.gone, stageOf('유지', S6)?.gone], [true, '유지', false, false], '단계 - 뺀 단계로 적힌 칸은 「지금은 없는 단계」로 읽는다(이름을 잃지 않는다)');
const goneConv = withCurrentStages(fOk, S5);
ok(goneConv.text === fOk && goneConv.changed.length === 0 && goneConv.gone.join() === '유지', '단계 - 뺀 단계로 적힌 보관 결과는 글을 바꾸지 않고 그 이름만 알려 준다');
eq(parseFeatures(goneConv.text).length, 6, '단계 - 단계를 빼도 보관 결과의 줄은 하나도 사라지지 않는다');
const co6: Company = { ...SAMPLE_COMPANY, stages: S5 };
const in6 = { ...DEFAULT_FEATURE, stages: ['s1', 's2', 's3', 's4', 's5', 's6'] };
const fp6 = featurePrompt(co6, in6, DEFAULT_HARNESS);
ok(fp6.includes('리드 → 상담 → 견적 → 계약 → 시연 의 5단계') && !fp6.includes('유지') && fp6.includes('「시연」'), '단계 - 지시문이 더하고 뺀 단계 목록을 따라간다');
ok(fp6.includes(`「${STEPS_TITLE}」 제목을 달고`) && fp6.includes('순서로 5줄') && fp6.includes('- 시연: (이 단계에서 겪는 어려움 1문장)'), '단계 - 지시문이 「단계별 어려움」을 단계 수만큼 적게 한다');
ok(featurePrompt(co6, { ...in6, usePrev: true }, DEFAULT_HARNESS, fPrev).includes('「유지」 단계는 지금은 쓰지 않는 단계야'), '단계 - 지난 결과에 뺀 단계가 있으면 새 표에 쓰지 않게 알려 준다');
ok(!featurePrompt(SAMPLE_COMPANY, { ...DEFAULT_FEATURE, usePrev: true }, DEFAULT_HARNESS, fPrev).includes('지금은 쓰지 않는 단계'), '단계 - 뺀 단계가 없으면 그 안내가 없다');
const N6 = liveStages(S5).map((s) => s.name);
const fc6 = featureChecks({ ...fcx, stages: N6 });
const f6 = sampleFeature(N6, 6, true);
eq(failedIds(f6, fc6), [], '단계 수 - 설정한 5단계가 순서대로 한 줄씩 있으면 통과');
eq(parseSteps(f6), N6, '단계 수 - 「단계별 어려움」에서 단계 이름을 순서대로 읽는다');
eq(parseSteps('표만 있는 글\n| 영업 단계 |\n|---|\n| 단계별 어려움 |'), [], '단계 수 - 절이 없으면(표 안의 글은 절이 아니다) 빈 목록');
const dropLine = (t: string, name: string) => t.split('\n').filter((l) => !l.startsWith(`- ${name}:`)).join('\n');
eq(failedIds(dropLine(f6, '계약'), fc6), ['f_steps'], '단계 수 - 한 단계가 빠지면(4줄) 떨어짐');
eq(failedIds(f6.replace(`## ${STEPS_TITLE}`, `## ${STEPS_TITLE}\n- 소개: 한 줄 더`), fc6), ['f_steps'], '단계 수 - 설정에 없는 단계를 더 적으면(6줄) 떨어짐');
const swapped = f6.replace('- 리드: (가상 예시) 이 단계에서 반복되는 어려움 1문장\n- 상담: (가상 예시) 이 단계에서 반복되는 어려움 1문장', '- 상담: (가상 예시) 이 단계에서 반복되는 어려움 1문장\n- 리드: (가상 예시) 이 단계에서 반복되는 어려움 1문장');
ok(swapped !== f6 && failedIds(swapped, fc6).join() === 'f_steps', '단계 수 - 순서가 설정과 다르면 떨어짐');
eq(failedIds(f6.split(`## ${STEPS_TITLE}`)[0] + '## 먼저 확인할 것\n- 항목', fc6), ['f_steps'], '단계 수 - 「단계별 어려움」 절이 없으면 떨어짐');
eq(failedIds(fOk, fc6), ['f_stage', 'f_steps'], '단계 수 - 뺀 단계(유지)로 적힌 새 결과는 떨어짐');
ok(runChecks(dropLine(f6, '계약'), fc6).find((r) => r.id === 'f_steps')!.fix.includes('「리드」 → 「상담」 → 「견적」 → 「계약」 → 「시연」 순서로 5줄'), '단계 수 - 다시 시키는 말이 지금 단계 목록을 알려 준다');
const ren = withCurrentStages(fOk, st1);
ok(ren.text.includes('- 잠재 고객: (가상 예시)') && !ren.text.includes('- 리드:') && ren.changed.length === 1, '단계 - 보관 결과의 「단계별 어려움」에 적힌 옛 이름도 지금 이름으로 이어 읽는다');
eq(brief('company.stages', S5), '5단계 — 리드 → 상담 → 견적 → 계약 → 시연 (뺀 단계 1개)', '단계 - 합치기 미리 보기에 쓰는 단계와 뺀 단계 수가 보인다');
eq(upgradeCompany({ ...V1_COMPANY, stages: S5 }).stages, S5, '단계 - 뺀 단계 표시가 저장 · 팀 공유를 거쳐도 남는다');
eq(upgradeCompany({ ...V1_COMPANY, stages: DEFAULT_STAGES.map((s) => ({ ...s, gone: true })) }).stages.map((s) => s.name).join(), '리드,상담,견적,계약,유지', '단계 - 쓰는 단계가 하나도 없는 자료는 처음 값으로 읽는다');

// ── 판 올리기 2차 → 지금 판: 있는 값은 그대로, 없는 칸(이노비즈 · 웹 열람 · 4차의 메인비즈 · 벤처기업 · 열어 본 날 범위)만 채운다 ──
const V2_COMPANY = { ...V1_COMPANY, lab: '있음', stages: st2.map((s) => ({ ...s })) };      // 1단계 이름을 두 번 바꾼 2차 자료(옛 이름 2개)
const V2_HARNESS = { ...V1_HARNESS, maxRetry: 4 };
const V2_STAMPS = { 'company.lab': { at: T1, by: '가' }, 'company.stages': { at: T2, by: '나' }, 'in.grant': { at: T1, by: '가' } };
const V2 = {
  ver: 2, company: V2_COMPANY, harness: V2_HARNESS,
  market_in: { picked: ['k1', 'k2'], period: '최근 1주', views: ['기능', '연동 대상'], usePrev: false },
  grant_in: { keywords: ['물류'], region: '부산', minDays: 21, usePrev: true },
  feature_in: { industry: '물류', stages: ['s1', 's3', 's5'], count: 5, usePrev: false },
  archive: [{ id: 'z2', agent: 'feature', at: '2026-12-09 09:00', cond: 'c', text: fOk, by: '가' }],
  stamps: V2_STAMPS, me: '가', feature_check_result: '붙여 둔 2차 결과', gone: ['z0'],
};
const up2 = bootUpgrade(V2, DEFAULTS, NOW);
eq(Object.keys(up2).sort(), ['company', 'feature_in', 'grant_in', 'harness', 'market_in', 'ver'], '2차 → 3차 - 다시 쓰는 열쇠는 회사 조건 · 설정 · 조건 · 판 번호뿐(보관함 · 고친 기록 · 내 이름 · 붙여 둔 결과는 손대지 않는다)');
eq(up2.ver, SCHEMA, '2차 → 지금 판 - 판 번호');
const up2C = up2.company as Company;
eq(Object.fromEntries(Object.keys(V2_COMPANY).map((k) => [k, (up2C as unknown as Record<string, unknown>)[k]])), V2_COMPANY, '2차 → 3차 - 회사 조건의 있던 값은 그대로(연구소 「보유」 포함)');
eq(up2C.stages, st2, '2차 → 3차 - 다섯 단계의 이름 · 옛 이름 · id · 순서가 그대로');
eq(up2C.inno, '', '2차 → 3차 - 없던 칸(이노비즈)은 「알려 주지 않음」');
eq(up2.harness, { ...V2_HARNESS, web: true, openDays: 7 }, '2차 → 지금 판 - 설정은 그대로, 없던 칸(웹 열람)은 켬 · 열어 본 날 범위는 7일');
eq([up2.market_in, up2.grant_in, up2.feature_in], [V2.market_in, V2.grant_in, V2.feature_in], '2차 → 3차 - 조사 조건(관점 · 최소 일수 21일 · 고른 단계)은 그대로');
eq(bootUpgrade({ ...V2, ...up2 }, DEFAULTS, '2027-01-01T00:00:00.000Z'), {}, '2차 → 3차 - 두 번째는 아무것도 쓰지 않는다');
eq(bootUpgrade({ ver: 2 }, DEFAULTS, NOW), { ver: SCHEMA }, '2차 → 지금 판 - 저장한 것이 없으면 판 번호만');
eq(bootUpgrade({ ver: SCHEMA, company: V2_COMPANY }, DEFAULTS, NOW), {}, '지금 판의 자료는 건드리지 않는다');
const file2 = JSON.stringify({ ...toBundle({ ...base, company: upgradeCompany(V2_COMPANY) }, '나', T3), version: 2 });
const pb2 = parseBundle(file2, DEFAULTS);
ok(pb2.ok && pb2.bundle.company.inno === '' && pb2.bundle.harness.web === true && pb2.bundle.company.stages[0].was.length === 2, '2차에 받아 둔 팀 공유 파일도 읽는다(없는 칸만 채움)');
const mineInno: State = { ...base, company: { ...SAMPLE_COMPANY, inno: '있음' }, stamps: {} };
const theirInno = toBundle({ ...base, company: { ...SAMPLE_COMPANY, inno: '없음' }, stamps: { 'company.inno': { at: T1, by: '나' } } }, '나', T3);
eq([mergeBundle(mineInno, theirInno).next.company.inno, mergeBundle({ ...mineInno, stamps: { 'company.inno': { at: T2, by: '가' } } }, theirInno).next.company.inno], ['없음', '있음'], '판 올리기에서 고친 기록을 붙이지 않은 새 항목은 팀원이 먼저 고른 값을 밀어내지 않고, 내가 나중에 고르면 내 값이 남는다');

// ── 답 5. 공유 문서 만들기: 보관함에서 고른 결과를 한 문서로 ──
const sv = (id: string, agent: Saved['agent'], at: string, text: string, extra: Partial<Saved> = {}): Saved => ({ id, agent, at, cond: `${agent} 조건`, text, ...extra });
const DOCS: Saved[] = [
  sv('f1', 'feature', '2026-12-09 11:00', fOk, { human: { urls: 0 }, by: '기획 김' }),
  sv('g1', 'grant', '2026-12-09 10:00', gOkWeb),
  sv('m0', 'market', '2026-12-01 09:00', mBad),
  sv('m1', 'market', '2026-12-09 09:00', mOk, { human: { urls: 5 }, by: '기획 김' }),
];
eq(defaultPick(DOCS), ['m1', 'g1', 'f1'], '공유 문서 - 처음에는 에이전트마다 가장 최근 결과 하나씩');
eq(defaultPick([]), [], '공유 문서 - 보관한 것이 없으면 고를 것이 없다');
const rpt = buildReport(DOCS.filter((s) => defaultPick(DOCS).includes(s.id)), { ...SAMPLE_COMPANY, inno: '있음' }, { title: '  ', today: TODAY, by: '기획 김', web: true });
eq([rpt.title, rpt.date, rpt.by, rpt.parts.map((p) => p.id)], [DOC_TITLE, TODAY, '기획 김', ['m1', 'g1', 'f1']], '공유 문서 - 표지(제목은 비면 처음 값 · 만든 날 · 만든 사람)와 결과 차례(시장조사 → 지원사업 → 기능 기획)');
ok(rpt.basis.some((b) => b.includes('이노비즈 인증 보유') && b.includes('기업부설연구소 알려 주지 않음')) && rpt.basis.some((b) => b.includes('5단계 — 리드 → 상담 → 견적 → 계약 → 유지')) && rpt.basis.some((b) => b.includes('경쟁사 목록: 6곳')) && rpt.basis.some((b) => b.includes('AI 가 웹을 직접 열어 보고')), '공유 문서 - 기준 조건에 회사 조건 · 영업 단계 · 조사 방식이 들어감');
eq([rpt.sources.length, rpt.sources[0].no, rpt.sources[0].note, rpt.sources[0].from, rpt.sources[5].note, rpt.sources[8].no], [12, 1, '가상 B사 · 기능', '시장조사 2026-12-09', '(가상) AI 솔루션 실증 지원', 9], '공유 문서 - 출처 목록(시장조사 5 + 지원사업 7)에 번호 · 어느 결과의 어느 줄인지가 붙는다');
eq(new Set(rpt.sources.map((x) => x.url)).size, rpt.sources.length, '공유 문서 - 같은 주소는 한 번만');
eq(rpt.parts.map((p) => [p.checked, p.human]), [[true, '했음 — 출처 5개를 사람이 열어 보고 보관'], [false, humanText(DOCS[1])], [true, '했음 — 내용을 사람이 읽고 보관']], '공유 문서 - 「사람 확인」은 보관할 때 남긴 기록이 있을 때만 「했음」');
ok(humanText(DOCS[1]).startsWith('기록 없음'), '공유 문서 - 기록이 없는 결과를 확인한 것처럼 적지 않는다');
const uns = rpt.unsure.map((u) => `${u.from}|${u.text}`);
ok(uns.some((x) => x.startsWith('시장조사 2026-12-09|가상 G사') && x.includes('근거 주소 없음')) && uns.some((x) => x.includes('요금표가 공개돼 있지 않은 곳의 가격')), '공유 문서 - 확인하지 못한 항목: 시장조사의 「확인 불가」 줄과 목록');
ok(uns.some((x) => x.includes('(가상) SaaS 전환 지원: 우리 조건과 맞는지 「확인 필요」')) && uns.some((x) => x.includes('소프트웨어 사업자 신고 여부')) && uns.some((x) => x.includes('[먼저 확인할 것]')), '공유 문서 - 확인하지 못한 항목: 지원사업의 「확인 필요」와 기능 기획의 「먼저 확인할 것」');
ok(!uns.some((x) => /\] 없음$/.test(x)), '공유 문서 - 「없음」이라고 적힌 목록은 항목으로 세지 않는다');
const md = reportMarkdown(rpt);
for (const part of [`# ${DOC_TITLE}`, `- 만든 날: ${TODAY}`, '- 만든 사람: 기획 김', '- 담은 결과: 3건 (시장조사 1 · 정부지원사업 조사 1 · AI 기능 기획 1)', '## 기준 조건', '## 1. 시장조사 에이전트 결과 — 2026-12-09 09:00', '## 2. 정부지원사업 조사 에이전트 결과', '## 3. AI 기능 기획 에이전트 결과', '## 출처 목록', '## 「사람 확인」 여부', '## 확인하지 못한 항목', '| 경쟁사 | 관점 | 바뀐 것 | 근거 주소 | 확인일 |', '1. https://example.com/b/release-notes — 시장조사 2026-12-09 · 가상 B사 · 기능']) ok(md.includes(part), `공유 문서 MD - 「${part.slice(0, 24)}」 있음`);
ok(md.includes('### 시사점') && !/^## 시사점/m.test(md), '공유 문서 MD - 결과 안의 제목은 한 단계 내려 싣는다');
ok(!/undefined|NaN|\[object/.test(md), '공유 문서 MD - 깨진 값 없음');
const html = reportHtml(buildReport([sv('x1', 'market', '2026-12-09 09:00', mOk + '\n<script>alert(1)</script> & "따옴표"', { by: '<b>이름</b>' })], SAMPLE_COMPANY, { title: '<img src=x onerror=1>', today: TODAY, by: '', web: false }));
ok(html.startsWith('<!doctype html>') && html.includes('<html lang="ko">') && html.includes('<table>') && html.includes('<a href="https://example.com/b/release-notes">'), '공유 문서 HTML - 혼자 열리는 문서 · 표 · 주소 링크');
ok(!html.includes('<script') && !html.includes('<img') && !html.includes('<b>이름') && html.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;따옴표&quot;') && html.includes('&lt;img src=x onerror=1&gt;'), '공유 문서 HTML - 결과 글 · 제목 · 이름의 꺾쇠는 글자로만 실린다');
ok(!/<link|src=|@import|url\(/i.test(html.replace(/&lt;img src=x/g, '')), '공유 문서 HTML - 바깥 파일 · 글꼴 · 스크립트를 부르지 않는다');
ok(html.includes('AI 가 웹을 볼 수 없으면 먼저 알리게 함') && html.includes('기록 없음'), '공유 문서 HTML - 조사 방식(끔)과 사람 확인 기록 없음이 그대로 적힌다');
const emptyDoc = buildReport([], SAMPLE_COMPANY, { title: '빈 문서', today: TODAY, by: '', web: true });
ok(reportMarkdown(emptyDoc).includes('- 출처 주소가 적힌 결과가 없습니다.') && reportMarkdown(emptyDoc).includes('- 없음') && !reportMarkdown(emptyDoc).includes('만든 사람'), '공유 문서 - 고른 결과가 없어도 깨지지 않는다');
const goneDoc = buildReport([sv('f9', 'feature', '2026-12-09 12:00', fOk)], { ...SAMPLE_COMPANY, stages: S5 }, { title: '', today: TODAY, by: '', web: true });
ok(goneDoc.parts[0].note.includes('지금은 없는 단계') && goneDoc.parts[0].note.includes('「유지」') && goneDoc.basis.some((b) => b.includes('(뺀 단계: 유지)')) && goneDoc.parts[0].text.includes('| 유지 |'), '공유 문서 - 뺀 단계로 적힌 줄은 지우지 않고 알림을 붙인다');
const bl = toBlocks(mOk);
eq([bl.filter((b) => b.kind === 'table').length, bl.filter((b) => b.kind === 'h').map((b) => (b as { text: string }).text), bl.filter((b) => b.kind === 'list').length], [1, ['시사점', '확인 불가'], 2], '공유 문서 - 결과 글을 표 · 제목 · 목록으로 나눈다');
eq(upgradeArchive([{ id: 'a', agent: 'market', at: '', cond: '', text: 't', human: { urls: 3 } }, { id: 'b', agent: 'grant', text: 't', human: { urls: '많이' } }, { id: 'c', agent: 'feature', text: 't', human: true }]).map((s) => s.human), [{ urls: 3 }, undefined, undefined], '사람 확인 기록 - 모양이 맞는 것만 남긴다(확인하지 않은 결과가 확인한 것처럼 보이지 않게)');
const viaFile = parseBundle(JSON.stringify(toBundle({ ...base, archive: DOCS }, '가', T3)), DEFAULTS);
ok(viaFile.ok && viaFile.bundle.archive.find((s) => s.id === 'm1')?.human?.urls === 5 && viaFile.bundle.archive.find((s) => s.id === 'g1')?.human === undefined, '사람 확인 기록 - 팀 공유 파일을 거쳐도 그대로 따라간다');

// ══ 4차(2026-12-10) — 요청자 답 여섯 가지 ══
// ── 답 1. 「기술혁신형 중소기업」도 이노비즈로 읽는다 ──
eq(['"기술혁신형 중소기업"', '"기술 혁신형 중소기업으로 확인된 기업"', '"기술혁신형중소기업 확인서를 보유한 기업"', '"기술혁신형(Inno-Biz) 중소기업"', '"기술혁신형 (이노비즈) 중소기업"', '"기술 혁신 형 중소 기업"'].map((q) => certNeedIn(q, 'inno')), ['필수', '필수', '필수', '필수', '필수', '필수'], '기술혁신형 - 띄어쓰기 · 괄호 표기가 달라도 이노비즈 조건으로 읽는다');
eq([certNeedIn('"기술혁신형 중소기업 우대"', 'inno'), certNeedIn('"기술혁신형 중소기업이 아니어도 신청할 수 있음"', 'inno'), certNeedIn('"혁신 성장이 기대되는 중소기업"', 'inno'), certNeedIn('"기술 혁신을 추진하는 중소기업"', 'inno'), certNeedIn('"경영혁신형 중소기업"', 'inno')], ['우대', '', '', '', ''], '기술혁신형 - 우대 · 아니어도 됨 · 비슷한 말은 필수 조건이 아니다');
ok(needsInno('"기술혁신형 중소기업"') && parseGrants(gDoc([gRow('가 사업', 'https://example.com/n/1', '"기술혁신형 중소기업"', '맞음', '이노비즈: 필수')]), TODAY)[0].inno, '기술혁신형 - 표의 줄에서도 이노비즈 필수로 읽힌다');
eq(innoFail('없음', '맞음', '', '"기술혁신형 중소기업으로 확인된 기업"'), ['g_inno'], '기술혁신형 - 이노비즈 미보유인데 「맞음」이면 떨어진다');
ok(gp.includes('「기술혁신형 중소기업」이라고 적힌 것은 이노비즈로') && gp.includes('「경영혁신형 중소기업」이라고 적힌 것은 메인비즈로'), '기술혁신형 - 지시문이 그 표기를 이노비즈 · 메인비즈로 읽게 한다');

// ── 답 2. 「필수」와 「우대 · 가점」을 나눈다 ──
eq(['"이노비즈 인증 기업 우대"', '"이노비즈 기업은 가점 3점"', '"가점 대상: 이노비즈 인증 기업"', '"우대사항 - 이노비즈 인증 기업"', '"이노비즈 인증을 받은 중소기업"', '"이노비즈 인증이 없어도 신청할 수 있음"'].map((q) => certNeedIn(q, 'inno')), ['우대', '우대', '우대', '우대', '필수', ''], '필수 · 우대 - 자격 문장에서 읽기');
eq([certNeedIn('"벤처기업 확인서 필수, 이노비즈 인증 기업 우대"', 'venture'), certNeedIn('"벤처기업 확인서 필수, 이노비즈 인증 기업 우대"', 'inno'), certNeedIn('"우대 업종에 속하는 기업으로 이노비즈 인증을 받은 기업"', 'inno')], ['필수', '우대', '필수'], '필수 · 우대 - 한 문장에 둘이 섞여 있어도 인증마다 따로 읽는다');
const cell = (c: string) => { const p = parseCertCell(c); return [p.ok, p.none, p.named]; };
eq([cell('없음'), cell('이노비즈: 필수'), cell('이노비즈: 필수, 벤처기업: 우대 · 가점'), cell('메인비즈 - 가점'), cell('기술혁신형 중소기업: 필수'), cell('벤처기업: 해당 없음')],
  [[true, true, {}], [true, false, { inno: '필수' }], [true, false, { inno: '필수', venture: '우대' }], [true, false, { main: '우대' }], [true, false, { inno: '필수' }], [true, false, { venture: 'na' }]], '인증 조건 칸 - 정해진 모양 읽기');
eq([cell('')[0], cell('이노비즈')[0], cell('있음')[0], cell('확인 필요')[0]], [false, false, false, false], '인증 조건 칸 - 빈 칸 · 값이 없는 이름 · 모르는 글은 받지 않는다');
const certDoc = (quote: string, cert: string, fit = '맞음') => gDoc([gRow('인증 과제', 'https://example.com/n/7', quote, fit, cert)]);
const own4 = (o: Partial<Record<'lab' | 'inno' | 'main' | 'venture', Lab>>) => grantChecks({ today: TODAY, minDays: 14, lab: '', ...o, usePrev: false });
eq([failedIds(certDoc('"이노비즈 인증을 받은 중소기업"', '이노비즈: 필수'), own4({ inno: '없음' })), failedIds(certDoc('"중소기업. 이노비즈 인증 기업 우대"', '이노비즈: 우대 · 가점(점수 미기재)'), own4({ inno: '없음' }))], [['g_inno'], []], '필수 · 우대 - 미보유 + 필수는 「맞음」일 수 없고, 미보유 + 우대 · 가점은 「맞음」이어도 떨어지지 않는다');
const softRow = parseGrants(certDoc('"중소기업. 이노비즈 인증 기업 우대"', '이노비즈: 우대 · 가점'), TODAY)[0];
eq([noBonus(softRow, { lab: '', inno: '없음', main: '', venture: '' }), noBonus(softRow, { lab: '', inno: '있음', main: '', venture: '' }), certConflicts(softRow, { lab: '', inno: '없음', main: '', venture: '' }), needText(softRow.certs)], [['inno'], [], [], ['이노비즈 우대 · 가점']], '필수 · 우대 - 우대 · 가점인 줄은 미보유면 「가점 없음」 표시 대상이고 어긋난 줄은 아니다');
eq(failedIds(gDoc([gRow('가 사업', 'https://example.com/n/1').replace(' | 없음 | ', ' |  | ')]), gc), ['g_certcol'], '인증 조건 칸 - 비어 있으면 떨어진다');
eq(failedIds(certDoc('"이노비즈 인증을 받은 중소기업"', '없음', '확인 필요'), gc), ['g_certcol'], '인증 조건 칸 - 자격 문장에 인증이 보이는데 칸이 「없음」이면 떨어진다');
eq(failedIds(certDoc('"이노비즈 인증을 받은 중소기업"', '이노비즈', '확인 필요'), gc), ['g_certcol'], '인증 조건 칸 - 값(필수 / 우대 · 가점) 없이 이름만 적으면 떨어진다');
const old3 = ['| 사업명 | 주관 기관 | 마감일 | 지원 자격 | 우리 조건과 맞는지 | 공고 원문 주소 |', '| --- | --- | --- | --- | --- | --- |', '| 가 사업 | 가 기관 | 2027-03-01 | "이노비즈 인증 기업 우대" | 맞음 | https://example.com/n/1 |', '| 나 사업 | 가 기관 | 2027-03-02 | "메인비즈 인증을 받은 기업" | 맞음 | https://example.com/n/2 |', '', '## 확인 필요\n- 항목\n\n## 확인 불가\n- 없음\n\n신청 여부는 담당자가 정합니다.'].join('\n');
eq([failedIds(old3, own4({ main: '없음' })), parseGrants(old3, TODAY).map((r) => [r.certRaw, r.certs.inno, r.certs.main])], [['g_certcol', 'g_inno'], [[null, '우대', ''], [null, '', '필수']]], '인증 조건 칸 - 칸이 없는 3차까지의 결과는 자격 문장에서 읽고, 칸을 넣으라고 다시 시킨다');
eq(parseGrants(certDoc('"이노비즈 인증을 받은 중소기업"', '이노비즈: 우대 · 가점'), TODAY)[0].certs.inno, '우대', '인증 조건 칸 - 칸에 이름이 적혀 있으면 칸의 값이 기준이다(AI 가 공고를 읽고 나눈 값)');
ok(gp.includes('사업명 | 주관 기관 | 마감일 | 지원 자격 | 인증 조건 | 우리 조건과 맞는지 | 공고 원문 주소') && gp.includes('「필수」(없으면 신청할 수 없음)와 「우대 · 가점」(없어도 신청할 수 있음)') && gp.includes('하나도 걸려 있지 않으면 「없음」') && gp.includes('| 이노비즈: 필수, 벤처기업: 우대 · 가점(점수 미기재) |'), '필수 · 우대 - 지시문이 「인증 조건」 칸을 필수 / 우대 · 가점 / 없음으로 적게 한다');
ok(HUMAN_CHECKS.grant.some((x) => x.includes('「필수」 · 「우대 · 가점」 구분이 공고 원문과 같은지')), '필수 · 우대 - 구분이 공고와 같은지는 사람 확인 항목에 있다');
ok(retryPrompt(runChecks(certDoc('"이노비즈 인증을 받은 중소기업"', '없음', '확인 필요'), gc), 1, 2).includes('「이노비즈: 필수」'), '필수 · 우대 - 다시 시키는 지시문에 적는 모양이 들어 있다');

// ── 답 3. 메인비즈 · 벤처기업 확인서 ──
eq([SAMPLE_COMPANY.main, SAMPLE_COMPANY.venture, EMPTY_COMPANY.main, EMPTY_COMPANY.venture], ['', '', '', ''], '인증 세 가지 - 메인비즈 · 벤처기업의 처음 값은 「알려 주지 않음」');
eq(['"메인비즈 인증을 받은 기업"', '"Main-Biz 인증 기업"', '"MAINBIZ 확인서 보유 기업"', '"경영혁신형 중소기업"', '"경영 혁신형(메인비즈) 중소기업"', '"메인비즈 인증 기업 우대"', '"메인비즈 인증이 없어도 됨"', '"업력 7년 이내 중소기업"'].map((q) => certNeedIn(q, 'main')), ['필수', '필수', '필수', '필수', '필수', '우대', '', ''], '메인비즈 - 자격 문장 읽기(「경영혁신형 중소기업」 포함)');
eq(['"벤처기업 확인서를 보유한 기업"', '"벤처확인 기업"', '"벤처 기업으로 확인받은 기업"', '"벤처기업 가점 2점"', '"벤처기업이 아니어도 신청할 수 있음"', '"중소벤처기업부 장관이 정하는 중소기업"', '"중소벤처기업진흥공단의 추천을 받은 중소기업"', '"벤처기업협회 회원사 여부와 무관한 중소기업"'].map((q) => certNeedIn(q, 'venture')), ['필수', '필수', '필수', '우대', '', '', '', ''], '벤처기업 - 자격 문장 읽기(기관 이름에 든 「벤처기업」은 조건이 아니다)');
const each = (id: 'inno' | 'main' | 'venture', quote: string, cert: string) => [failedIds(certDoc(quote, cert), own4({ [id]: '없음' })), failedIds(certDoc(quote, cert), own4({ [id]: '' })), failedIds(certDoc(quote, cert), own4({ [id]: '있음' })), failedIds(certDoc(quote, cert, '안 맞음'), own4({ [id]: '없음' }))];
eq([each('main', '"메인비즈 인증을 받은 기업"', '메인비즈: 필수'), each('venture', '"벤처기업 확인서를 보유한 기업"', '벤처기업: 필수'), each('main', '"경영혁신형 중소기업"', '메인비즈: 필수')], Array(3).fill([['g_inno'], ['g_inno'], [], []]), '인증 세 가지 - 메인비즈 · 벤처기업도 필수인데 보유가 아니면 「맞음」일 수 없다');
eq(failedIds(certDoc('"메인비즈 인증을 받은 기업"', '메인비즈: 필수'), own4({ inno: '있음', venture: '있음' })), ['g_inno'], '인증 세 가지 - 다른 인증을 보유했다고 넘어가지 않는다');
const EITHER3 = '"이노비즈 또는 메인비즈 인증을 받은 중소기업"';
eq([failedIds(certDoc(EITHER3, '이노비즈: 필수, 메인비즈: 필수'), own4({ inno: '없음', main: '있음' })), failedIds(certDoc(EITHER3, '이노비즈: 필수, 메인비즈: 필수'), own4({ inno: '없음', main: '없음' })), failedIds(certDoc('"기업부설연구소 또는 벤처기업 확인서를 보유한 기업"', '벤처기업: 필수'), own4({ lab: '있음', venture: '없음' }))], [[], ['g_inno'], []], '인증 세 가지 - 「~ 또는 ~」 문장은 걸린 것 가운데 하나만 보유해도 어긋나지 않는다');
eq(failedIds(certDoc('"중소 · 벤처기업"', '없음', '확인 필요'), gc), ['g_certcol'], '벤처기업 - 자격 문장에 「벤처기업」이 보이면 칸에서 조건인지 아닌지 밝혀야 한다');
eq([failedIds(certDoc('"중소 · 벤처기업"', '벤처기업: 해당 없음'), own4({ venture: '없음' })), parseGrants(certDoc('"중소 · 벤처기업"', '벤처기업: 해당 없음'), TODAY)[0].certs.venture], [[], ''], '벤처기업 - 「해당 없음」이라고 밝히면 조건으로 세지 않는다');
const gp3 = grantPrompt({ ...SAMPLE_COMPANY, inno: '있음', main: '없음', venture: '' }, DEFAULT_GRANT, DEFAULT_HARNESS, TODAY);
ok(gp3.includes('이노비즈 인증: 보유 · 메인비즈 인증: 미보유 · 벤처기업 확인서: 알려 주지 않음'), '인증 세 가지 - 회사 조건이 지시문의 맥락에 들어감');
ok(!mp.includes('메인비즈') && !fp.includes('벤처기업') && !mp.includes('벤처기업') && !fp.includes('메인비즈'), '인증 세 가지 - 지원사업 조사 말고 다른 지시문에는 들어가지 않는다');
for (const v of ['', '있음', '없음'] as Lab[]) eq(failedIds(sampleGrant(TODAY, 14, v, true, { inno: v, main: v, venture: v, web: true }), grantChecks({ today: TODAY, minDays: 14, lab: v, inno: v, main: v, venture: v, web: true, usePrev: false })), [], `인증 세 가지 - 통과 예시는 회사 조건(${v || '알려 주지 않음'})을 따라간다`);
eq(parseGrants(gOk, TODAY).map((r) => needText(r.certs).join()), ['', '', '이노비즈 필수', '메인비즈 우대 · 가점', '', '벤처기업 필수', ''], '인증 세 가지 - 예시 표의 인증 조건(필수 2 · 우대 · 가점 1)');
ok(retryPrompt(runChecks(certDoc('"벤처기업 확인서를 보유한 기업"', '벤처기업: 필수'), own4({ venture: '없음', main: '있음' })), 1, 2).includes('메인비즈 인증은 「보유」, 벤처기업 확인서는 「미보유」'), '인증 세 가지 - 다시 시키는 지시문에 세 인증의 우리 조건이 적힌다');
ok(ITEM_KEYS.includes('company.main') && ITEM_KEYS.includes('company.venture') && brief('company.main', '없음') === '미보유' && brief('company.venture', '') === '알려 주지 않음', '인증 세 가지 - 팀과 합칠 때 따로 보는 항목이다');
eq(activeChecks(grantChecks({ today: TODAY, minDays: 14, lab: '', usePrev: false }), ['g_inno']).some((c) => c.id === 'g_inno'), false, '인증 세 가지 - 3차에 꺼 둔 「이노비즈」 기준(g_inno)은 꺼진 채로 넘어온다');

// ── 답 4. 영업 단계는 최대 10개(확정) ──
eq([STAGE_MIN, STAGE_MAX], [2, 10], '영업 단계 - 2~10단계(요청자 확정, 바꾸지 않음)');

// ── 답 6. 「열어 본 날」은 최근 7일 안 ──
eq(DEFAULT_HARNESS.openDays, 7, '열어 본 날 - 처음 값 7일');
const opened = (d: string, days?: number) => failedIds(gOkWeb.replace(new RegExp(`\\| ${TODAY} \\|\\n`, 'g'), `| ${d} |\n`), grantChecks({ today: TODAY, minDays: 14, lab: '', web: true, openDays: days, usePrev: false }));
eq([opened('2026-12-09'), opened('2026-12-02'), opened('2026-12-01'), opened('2026-11-09'), opened('2026-12-10')], [[], [], ['g_opened'], ['g_opened'], ['g_opened']], '열어 본 날 - 오늘 · 7일 전은 통과, 8일 전 · 한 달 전 · 내일은 떨어진다');
eq([opened('2026-12-06', 3), opened('2026-12-05', 3), opened('2026-11-25', 14), opened('2026-11-24', 14)], [[], ['g_opened'], [], ['g_opened']], '열어 본 날 - 「Harness 설정」에서 고친 날수(3일 · 14일)를 따른다');
eq([openedOk('2026-12-02', TODAY, 7), openedOk('2026-12-01', TODAY, 7), openedOk('2026-12-10', TODAY, 7), openFrom(TODAY, 7), openFrom('2027-01-03', 7)], [true, false, false, '2026-12-02', '2026-12-27'], '열어 본 날 - 범위 계산(해가 바뀌어도)');
const gcW = grantChecks({ today: TODAY, minDays: 14, lab: '', web: true, usePrev: false });
ok(gcW.find((c) => c.id === 'g_opened')?.label.includes('최근 7일 안이다(2026-12-02 ~ 2026-12-09)') && retryPrompt(runChecks(gOkWeb.replace(new RegExp(`\\| ${TODAY} \\|\\n`, 'g'), '| 2026-12-01 |\n'), gcW), 1, 2).includes('2026-12-02보다 전에 열어 본 공고는 지금 다시 열어 보고'), '열어 본 날 - 기준 이름과 다시 시키는 지시문에 받는 범위가 적힌다');
ok(gp.includes('2026-12-02부터 오늘(2026-12-09)까지, 최근 7일 안의 날짜만 받아') && grantPrompt(SAMPLE_COMPANY, DEFAULT_GRANT, { ...DEFAULT_HARNESS, openDays: 3 }, TODAY).includes('2026-12-06부터 오늘(2026-12-09)까지, 최근 3일 안'), '열어 본 날 - 지시문에 받는 범위가 들어가고 설정을 따라간다');
ok(!gpOff.includes('최근 7일') && !grantChecks({ today: TODAY, minDays: 14, lab: '', web: false, usePrev: false }).some((c) => c.id === 'g_opened'), '열어 본 날 - 웹 열람을 끄면 요구하지 않는다');
eq([upgradeHarness({ ...V1_HARNESS }, DEFAULT_HARNESS).openDays, upgradeHarness({ ...V1_HARNESS, openDays: 3 }, DEFAULT_HARNESS).openDays, upgradeHarness({ ...V1_HARNESS, openDays: 0 }, DEFAULT_HARNESS).openDays, upgradeHarness({ ...V1_HARNESS, openDays: 999 }, DEFAULT_HARNESS).openDays, upgradeHarness({ ...V1_HARNESS, openDays: '많이' }, DEFAULT_HARNESS).openDays], [7, 3, OPEN_DAYS_MIN, OPEN_DAYS_MAX, 7], '열어 본 날 - 없는 칸은 7일, 있는 값은 그대로, 범위를 벗어난 값은 가까운 끝으로');
ok(ITEM_KEYS.includes('harness.openDays') && brief('harness.openDays', 7) === '최근 7일', '열어 본 날 - 팀과 합칠 때 따로 보는 항목이다');

// ── 판 올리기 3차 → 4차: 있는 값은 그대로, 없는 칸(메인비즈 · 벤처기업 · 열어 본 날 범위)만 채운다 ──
const V3_COMPANY = { ...V2_COMPANY, inno: '있음' };
const V3_HARNESS = { ...V2_HARNESS, web: false, off: { market: ['m_date'], grant: ['g_inno'], feature: [] } };
const V3_STAMPS = { ...V2_STAMPS, 'company.inno': { at: T2, by: '가' }, 'harness.web': { at: T2, by: '나' } };
const V3 = { ...V2, ver: 3, company: V3_COMPANY, harness: V3_HARNESS, stamps: V3_STAMPS, archive: [{ id: 'z3', agent: 'grant', at: '2026-12-09 09:00', cond: 'c', text: old3, by: '가', human: { urls: 2 } }], grant_check_result: '붙여 둔 3차 결과' };
const up3 = bootUpgrade(V3, DEFAULTS, NOW);
eq(SCHEMA, 4, '3차 → 4차 - 지금 판 번호는 4');
eq(Object.keys(up3).sort(), ['company', 'feature_in', 'grant_in', 'harness', 'market_in', 'ver'], '3차 → 4차 - 다시 쓰는 열쇠는 회사 조건 · 설정 · 조건 · 판 번호뿐(보관함 · 고친 기록 · 내 이름 · 붙여 둔 결과는 손대지 않는다)');
const up3C = up3.company as Company;
eq(Object.fromEntries(Object.keys(V3_COMPANY).map((k) => [k, (up3C as unknown as Record<string, unknown>)[k]])), V3_COMPANY, '3차 → 4차 - 회사 조건의 있던 값은 그대로(연구소 「보유」 · 이노비즈 「보유」 포함)');
eq([up3C.inno, up3C.main, up3C.venture, up3.ver], ['있음', '', '', 4], '3차 → 4차 - 이노비즈 값은 그대로, 없던 칸(메인비즈 · 벤처기업)은 「알려 주지 않음」, 판 번호 4');
eq(up3.harness, { ...V3_HARNESS, openDays: 7 }, '3차 → 4차 - 설정은 그대로(꺼 둔 웹 열람 · 꺼 둔 기준 포함), 없던 칸(열어 본 날 범위)만 7일');
eq([up3.market_in, up3.grant_in, up3.feature_in], [V3.market_in, V3.grant_in, V3.feature_in], '3차 → 4차 - 조사 조건은 그대로');
ok(!('stamps' in up3) && !('archive' in up3) && !('grant_check_result' in up3), '3차 → 4차 - 3차 자료에는 고친 기록을 새로 붙이지 않는다(새 항목이 팀원의 값을 밀어내지 않게)');
eq(bootUpgrade({ ...V3, ...up3 }, DEFAULTS, '2027-01-01T00:00:00.000Z'), {}, '3차 → 4차 - 두 번째는 아무것도 쓰지 않는다');
eq(bootUpgrade({ ver: 3 }, DEFAULTS, NOW), { ver: 4 }, '3차 → 4차 - 저장한 것이 없으면 판 번호만');
const file3 = JSON.stringify({ ...toBundle({ ...base, company: { ...upgradeCompany(V3_COMPANY) }, harness: upgradeHarness(V3_HARNESS, DEFAULT_HARNESS) }, '나', T3), version: 3 }).replace(/"main":"",?|"venture":"",?|,?"openDays":7/g, '');
const pb3 = parseBundle(file3, DEFAULTS);
ok(!file3.includes('"main"') && !file3.includes('openDays') && pb3.ok && pb3.bundle.company.inno === '있음' && pb3.bundle.company.main === '' && pb3.bundle.company.venture === '' && pb3.bundle.harness.web === false && pb3.bundle.harness.openDays === 7, '3차에 받아 둔 팀 공유 파일도 읽는다(없는 칸만 채움)');
ok(!parseBundle(JSON.stringify({ ...toBundle(base, '나', T3), version: 5 }), DEFAULTS).ok, '더 새 판(5)의 팀 공유 파일은 받지 않는다');
const mineMain: State = { ...base, company: { ...SAMPLE_COMPANY, main: '있음' }, stamps: {} };
const theirMain = toBundle({ ...base, company: { ...SAMPLE_COMPANY, main: '없음' }, stamps: { 'company.main': { at: T1, by: '나' } } }, '나', T3);
eq([mergeBundle(mineMain, theirMain).next.company.main, mergeBundle({ ...mineMain, stamps: { 'company.main': { at: T2, by: '가' } } }, theirMain).next.company.main], ['없음', '있음'], '3차 → 4차 - 고친 기록이 없는 새 항목은 팀원이 먼저 고른 값을 밀어내지 않고, 내가 나중에 고르면 내 값이 남는다');
eq(upgradeArchive(V3.archive)[0], V3.archive[0], '3차 → 4차 - 보관함의 3차 결과(인증 조건 칸 없음)는 글자 그대로 남는다');

// ── 답 5. 공유 문서: 표지 뒤에 「요약」과 「조사 기준일」 ──
const DOCS4 = [...DOCS.filter((x) => x.id !== 'm0'), sv('g0', 'grant', '2026-12-03 16:30', gOkWeb.replace(new RegExp(`\\| ${TODAY} \\|\\n`, 'g'), '| 2026-12-03 |\n'), { human: { urls: 6 }, by: '기획 김' })];
const rpt4 = buildReport(DOCS4, { ...SAMPLE_COMPANY, inno: '있음' }, { title: '', today: TODAY, by: '기획 김', web: true, note: '  이번 주에는 실증 지원부터 봅니다.\n담당: <기획 김> & 팀  ' });
eq(rpt4.summary.slice(0, 4), ['담은 결과: 4건 (시장조사 1건 · 정부지원사업 조사 2건 · AI 기능 기획 1건)', '「사람 확인」: 확인하고 보관한 결과 3건 · 기록이 없는 결과 1건', `확인하지 못한 항목: ${rpt4.unsure.length}개`, `출처 주소: ${rpt4.sources.length}개`], '공유 문서 요약 - 건수 · 사람 확인 한 것 / 남은 것 · 확인하지 못한 항목 · 출처 수');
ok(rpt4.summary.includes('정부지원사업 공고: 표에 실린 7건 — 맞음 2건 · 확인 필요 5건 · 안 맞음 0건 · 상시 접수 1건') && rpt4.summary.includes('인증 조건이 걸린 공고: 3건 — 「필수」가 있는 공고 2건 · 「우대 · 가점」이 있는 공고 1건 (가점 점수가 적힌 공고 0건)'), '공유 문서 요약 - 공고 수(같은 공고는 한 번만) · 상시 접수와 인증 조건이 걸린 공고 수');
ok(rpt4.summary.includes(`마감 임박 공고(${TODAY}부터 ${NEAR_DAYS}일 안): 0건`) && rpt4.summary.includes('이번 점검 건수: 신청 가능(「맞음」) 2건 · 확인 필요 5건 · 마감 임박(14일 안) 0건'), '공유 문서 요약 - 21일 남은 공고는 마감 임박이 아니다(14일 안만)');
const rpt5 = buildReport(DOCS4, { ...SAMPLE_COMPANY, inno: '있음' }, { title: '', today: '2026-12-19', by: '기획 김', web: true });
ok(rpt5.summary[4] === '이번 점검 건수: 신청 가능(「맞음」) 2건 · 확인 필요 5건 · 마감 임박(14일 안) 1건' && rpt5.summary.includes('마감 임박 공고(2026-12-19부터 14일 안): 1건 — (가상) AI 솔루션 실증 지원(2026-12-30, 11일 남음)'), '공유 문서 요약(5차) - 이번 점검 건수(신청 가능 · 확인 필요 · 마감 임박)가 공고 줄 앞에, 14일 안 공고를 마감 임박으로 센다');
ok(rpt4.summary.includes('인증 종류 불명 표기가 있는 공고: 1건') && rpt4.unsure.filter((u) => u.text.includes('인증 종류 불명 표기') && u.text.includes('(가상) 혁신 성장 지원')).length === 2 && !rpt4.unsure.some((u) => u.text.includes('신청 여부는 담당자가')), '공유 문서(5차) - 인증 종류 불명 표기가 확인하지 못한 항목에 결과마다 한 번씩, 맨 끝 안내 문장은 섞이지 않는다');
ok(!rpt4.summary.concat(rpt5.summary).some((x) => /결재|담당자/.test(x)), '공유 문서 요약(5차) - 결재란 · 담당자 이름을 넣지 않는다');
ok(buildReport(DOCS4, SAMPLE_COMPANY, { title: '', today: '2027-01-25', by: '', web: true }).summary.some((x) => x === '마감이 지난 공고: 2건') && !rpt4.summary.some((x) => x.startsWith('마감이 지난')), '공유 문서 요약 - 문서를 만든 날에 이미 마감이 지난 공고가 있으면 센다');
eq(rpt4.dates, ['조사한 날(결과를 보관한 날): 2026-12-03 ~ 2026-12-09', '시장조사 에이전트: 2026-12-09', '정부지원사업 조사 에이전트: 2026-12-09', '정부지원사업 조사 에이전트: 2026-12-03', 'AI 기능 기획 에이전트: 2026-12-09', 'AI 가 적은 「열어 본 날」(정부지원사업 조사): 2026-12-03 ~ 2026-12-09', '문서를 만든 날: 2026-12-09 — 가장 오래된 조사에서 6일 지났습니다'], '공유 문서 조사 기준일 - 가장 이른 날 ~ 가장 늦은 날 · 결과별 날짜 · 열어 본 날의 범위 · 문서를 만든 날');
eq(buildReport([DOCS[3]], SAMPLE_COMPANY, { title: '', today: TODAY, by: '', web: true }).dates, ['조사한 날(결과를 보관한 날): 2026-12-09', '시장조사 에이전트: 2026-12-09', '문서를 만든 날: 2026-12-09'], '공유 문서 조사 기준일 - 하루뿐이면 범위로 적지 않는다');
eq(rpt4.note, '이번 주에는 실증 지원부터 봅니다.\n담당: <기획 김> & 팀', '공유 문서 요약 - 사람이 덧붙인 글은 앞뒤 빈칸만 다듬어 그대로 싣는다');
const md4 = reportMarkdown(rpt4), html4 = reportHtml(rpt4);
const at = (t: string, parts: string[]) => parts.map((p) => t.indexOf(p));
const inOrder = (a: number[]) => a.every((v, i) => v >= 0 && (i === 0 || v > a[i - 1]));
ok(inOrder(at(md4, [`# ${DOC_TITLE}`, '- 담은 결과: 4건', '## 요약', `### ${NOTE_HEAD}`, '## 조사 기준일', '## 기준 조건', '## 1. 시장조사 에이전트 결과', '## 출처 목록', '## 「사람 확인」 여부', '## 확인하지 못한 항목'])), '공유 문서 MD - 표지 → 요약 → 조사 기준일 → 기준 조건 → 결과 → 출처 → 사람 확인 → 확인하지 못한 항목(차례는 그대로)');
ok(inOrder(at(html4, ['<h1>', '<h2>요약</h2>', `<h3>${NOTE_HEAD}</h3>`, '<h2>조사 기준일</h2>', '<h2>기준 조건</h2>', '<h2>1. 시장조사', '<h2>출처 목록</h2>', '<h2>「사람 확인」 여부</h2>', '<h2>확인하지 못한 항목</h2>'])), '공유 문서 HTML - 같은 차례');
ok(rpt4.summary.every((x) => md4.includes(`- ${x}`)) && rpt4.dates.every((x) => md4.includes(`- ${x}`)) && md4.includes(SUMMARY_LEAD) && md4.includes('담당: <기획 김> & 팀'), '공유 문서 MD - 요약 · 조사 기준일의 모든 줄이 실린다');
ok(html4.includes('담당: &lt;기획 김&gt; &amp; 팀') && !html4.includes('<기획 김>') && html4.includes('<li>조사한 날(결과를 보관한 날): 2026-12-03 ~ 2026-12-09</li>'), '공유 문서 HTML - 덧붙인 글의 꺾쇠는 글자로만 실리고 조사 기준일이 실린다');
ok(!md.includes(NOTE_HEAD) && md.includes('## 요약') && md.includes('## 조사 기준일') && !reportHtml(rpt).includes(NOTE_HEAD), '공유 문서 - 덧붙인 글이 없으면 그 제목도 없다');
ok(!/undefined|NaN|\[object/.test(md4 + html4) && reportMarkdown(emptyDoc).includes('- 담은 결과: 0건') && emptyDoc.dates[0].includes('날짜를 읽지 못함'), '공유 문서 - 요약 · 조사 기준일에 깨진 값이 없고, 고른 결과가 없어도 깨지지 않는다');
ok(rpt4.basis.some((b) => b.includes('이노비즈 인증 보유 · 메인비즈 인증 알려 주지 않음 · 벤처기업 확인서 알려 주지 않음')), '공유 문서 - 기준 조건에 인증 세 가지가 들어감');
ok(rpt4.summary.every((x) => /^(담은 결과|「사람 확인」|확인하지 못한 항목|출처 주소|이번 점검 건수|정부지원사업 공고|인증 조건이 걸린 공고|마감 임박 공고|인증 종류 불명 표기가 있는 공고|마감이 지난 공고)/.test(x)), '공유 문서 요약 - 앱이 센 줄만 있다(AI 가 쓴 문장이 없다)');

// ══ 5차(2026-12-10, 요청자 4차 답) ══
// ── 답 1. 마감 7일 미만은 빼고, 14일 안은 「마감 임박」, 상시 접수는 따로 ──
const g5 = (minDays = GRANT_MIN_DAYS) => grantChecks({ today: TODAY, minDays, lab: '', usePrev: false });
const dl = (n: number) => shiftDays(TODAY, n);
const minRow = (n: number) => gDoc([`| 마감 과제 | 가 기관 | ${dl(n)} | "업력 7년 이내 중소기업" | 없음 | 확인 필요 | https://example.com/n/11 |`]);
eq([failedIds(minRow(6), g5()).includes('g_min'), failedIds(minRow(7), g5()).includes('g_min'), failedIds(minRow(14), g5()).length], [true, false, 0], '마감(5차) - 처음 값 7일: 6일 남은 공고는 떨어지고 7일 · 14일 남은 공고는 통과');
ok(grantPrompt(SAMPLE_COMPANY, DEFAULT_GRANT, DEFAULT_HARNESS, TODAY).includes('상시 접수 공고는 표의 맨 아래에 모아줘'), '마감(5차) - 지시문이 상시 접수 공고를 맨 아래에 모으게 한다');
const near5 = parseGrants(sampleGrant(TODAY, GRANT_MIN_DAYS, '', true), TODAY);
eq([near5[0].left, near5.filter((r) => r.left != null && r.left >= 0 && r.left <= NEAR_DAYS).length, near5.filter((r) => r.always).length], [14, 1, 1], '마감(5차) - 통과 예시: 첫 공고가 14일 남아 마감 임박 1건, 상시 접수 1건');

// ── 답 2. 시장조사 「확인일」도 최근 7일 안 ──
const mcR = marketChecks({ names, views: V, usePrev: false, today: TODAY, openDays: 7 });
const mDated = (d: string) => mOk.replace(new RegExp(`\\| ${TODAY} \\|`), `| ${d} |`);
eq([failedIds(mOk, mcR), failedIds(mDated(dl(-7)), mcR), failedIds(mDated(dl(-8)), mcR), failedIds(mDated(dl(1)), mcR)], [[], [], ['m_date'], ['m_date']], '확인일(5차) - 7일 전까지 통과, 8일 전 · 오늘보다 뒤는 떨어짐');
ok(failedIds(sampleMarket(names, V, TODAY, false), mcR).includes('m_date') && !failedIds(sampleMarket(names, V, TODAY, false), mc).includes('m_date'), '확인일(5차) - 다시 예시의 열흘 전 확인일은 범위를 줄 때만 떨어진다');
eq(failedIds(mDated(dl(-8)), marketChecks({ names, views: V, usePrev: false, today: TODAY, openDays: 14 })), [], '확인일(5차) - 범위는 「Harness 설정」의 날수를 따른다(14일이면 8일 전도 통과)');
ok(mcR.find((c) => c.id === 'm_date')!.label.includes(`${dl(-7)} ~ ${TODAY}`) && mp.includes(`${dl(-7)}부터 오늘(${TODAY})까지, 최근 7일 안의 날짜만 받아`), '확인일(5차) - 기준 이름과 지시문에 받는 날짜 범위가 적힌다');
ok(marketPrompt(SAMPLE_COMPANY, DEFAULT_MARKET, { ...DEFAULT_HARNESS, web: false, openDays: 3 }, TODAY).includes(`${dl(-3)}부터 오늘(${TODAY})까지, 최근 3일 안`), '확인일(5차) - 웹 열람을 꺼도 확인일 범위는 적힌다');
const rpMDate = retryPrompt(runChecks(mDated(dl(-8)), mcR), 1, 2);
ok(rpMDate.includes('다시 열어 보고 날짜를 새로 적어줘') && rpMDate.includes(dl(-7)), '확인일(5차) - 다시 시키는 지시문에 범위가 적힌다');

// ── 답 3. 인증이 아닌 뜻의 「벤처기업」은 「벤처기업 인증 조건 없음」으로 밝힌다 ──
eq([parseCertCell('벤처기업 인증 조건 없음').named, parseCertCell('벤처기업 인증 조건 없음').ok, parseCertCell('벤처기업: 해당 없음').named], [{ venture: 'na' }, true, { venture: 'na' }], '벤처기업(5차) - 「벤처기업 인증 조건 없음」(4차 표기 「해당 없음」도)을 조건 아님으로 읽는다');
const vDoc = (cert: string) => certDoc('"(가상) 중소 · 벤처기업 대상"', cert, '확인 필요');
eq([failedIds(vDoc('벤처기업 인증 조건 없음'), own4({})), failedIds(vDoc('없음'), own4({}))], [[], ['g_certcol']], '벤처기업(5차) - 밝히면 통과, 「없음」으로만 적으면 떨어진다');
eq(parseGrants(vDoc('벤처기업 인증 조건 없음'), TODAY)[0].na, ['venture'], '벤처기업(5차) - 화면에 「벤처기업 인증 조건 없음」으로 보일 값');
ok(gp.includes('「벤처기업 인증 조건 없음」이라고 밝혀줘') && runChecks(vDoc('없음'), own4({})).find((r) => r.id === 'g_certcol')!.fix.includes('「벤처기업 인증 조건 없음」'), '벤처기업(5차) - 지시문과 다시 시키는 말이 같은 표기를 쓴다');

// ── 답 4. 우대 · 가점은 공고에 적힌 점수만, 없으면 「점수 미기재」 ──
eq([pointsIn(' 우대 · 가점 2점'), pointsIn(' 가산점 0.5점'), pointsIn(' 우대 · 가점(점수 미기재)'), pointsIn(' 우대 · 가점')], ['2점', '0.5점', NO_POINTS, null], '가점(5차) - 점수 · 「점수 미기재」 · 아무것도 없음을 가른다');
eq([parseCertCell('메인비즈: 우대 · 가점 3점, 이노비즈: 필수').points, parseCertCell('메인비즈: 우대 · 가점(점수 미기재)').points], [{ main: '3점' }, { main: NO_POINTS }], '가점(5차) - 점수는 그 인증의 칸 조각에서만 읽는다(필수에는 붙지 않는다)');
const pDoc = (cert: string) => certDoc('"(가상) 중소기업. 메인비즈 인증 기업 우대"', cert, '맞음');
eq([failedIds(pDoc('메인비즈: 우대 · 가점 2점'), own4({})), failedIds(pDoc('메인비즈: 우대 · 가점(점수 미기재)'), own4({})), failedIds(pDoc('메인비즈: 우대 · 가점'), own4({}))], [[], [], ['g_points']], '가점(5차) - 점수나 「점수 미기재」가 없으면 떨어진다');
eq(parseGrants(pDoc('메인비즈: 우대 · 가점'), TODAY)[0].pointsMiss, ['main'], '가점(5차) - 빠진 인증을 화면에 알린다');
ok(gp.includes('「메인비즈: 우대 · 가점 2점」처럼 붙이고') && gp.includes(`「메인비즈: 우대 · 가점(${NO_POINTS})」`) && gp.includes('가점 점수는 짐작하지 말고'), '가점(5차) - 지시문이 점수를 원문 그대로, 없으면 「점수 미기재」로 적게 한다');
ok(HUMAN_CHECKS.grant.some((x) => x.includes('가점 점수가 공고 원문')), '가점(5차) - 점수가 원문과 같은지는 사람 확인 항목');

// ── 답 5. 「혁신형 중소기업」처럼 줄인 표기는 읽지 않고 「인증 종류 불명 표기」 ──
eq([vagueIn('"혁신형 중소기업"'), vagueIn('"기술혁신형 중소기업"'), vagueIn('"경영 혁신형 중소기업"'), vagueIn('"기술 혁신을 추진하는 중소기업"'), vagueIn('"혁신형(인증) 중소기업 또는 기술혁신형 중소기업"')], [['혁신형 중소기업'], [], [], [], ['혁신형(인증) 중소기업']], '줄인 표기(5차) - 「혁신형 중소기업」만 찾고 기술혁신형 · 경영혁신형 · 비슷한 말은 찾지 않는다');
eq([certNeedIn('"혁신형 중소기업"', 'inno'), certNeedIn('"혁신형 중소기업"', 'main')], ['', ''], '줄인 표기(5차) - 앱도 이노비즈 · 메인비즈로 읽지 않는다');
const vgDoc = (cert: string, listed: boolean) => gDoc([gRow('혁신 과제', 'https://example.com/n/12', '"(가상) 혁신형 중소기업"', '확인 필요', cert)], `## 확인 필요\n${listed ? `- ${VAGUE_CERT}: 혁신 과제 — "혁신형 중소기업"` : '- 항목'}\n\n## 확인 불가\n- 없음\n\n신청 여부는 담당자가 정합니다.`);
eq([failedIds(vgDoc('없음', true), own4({})), failedIds(vgDoc('없음', false), own4({})), failedIds(vgDoc('이노비즈: 필수', true), own4({}))], [[], ['g_vague'], ['g_vague']], '줄인 표기(5차) - 목록에 올리면 통과, 안 올리거나 이노비즈로 풀어 읽으면 떨어진다');
eq(parseGrants(vgDoc('이노비즈: 필수', true), TODAY)[0].guessed, ['inno'], '줄인 표기(5차) - 풀어 읽은 인증을 화면에 알린다');
eq(failedIds(gDoc([gRow('일반 과제', 'https://example.com/n/13')]), own4({})), [], '줄인 표기(5차) - 줄인 표기가 없는 공고는 목록이 없어도 통과');
ok(gp.includes(`「${VAGUE_CERT}: (사업명) — "(공고의 표기)"」`) && gp.includes('이노비즈 · 메인비즈로 풀어 읽지 말고'), '줄인 표기(5차) - 지시문');
const r5u = buildReport([sv('g9', 'grant', '2026-12-09 10:00', vgDoc('없음', false))], SAMPLE_COMPANY, { title: '', today: TODAY, by: '', web: false });
ok(r5u.unsure.some((u) => u.text === `${VAGUE_CERT}: 혁신 과제 — "혁신형 중소기업"`), '줄인 표기(5차) - AI 가 목록에 올리지 않아도 공유 문서의 확인하지 못한 항목에 앱이 올린다');

// ── 다시 시키는 지시문도 60점 이상(아래 SCORE 묶음에 넣는다) ──
const rpPoints = retryPrompt(runChecks(pDoc('메인비즈: 우대 · 가점'), own4({})), 1, 2);
const rpVague = retryPrompt(runChecks(vgDoc('이노비즈: 필수', false), own4({})), 1, 2);
ok(rpPoints.includes('점수를 짐작해 적지 말아줘') && rpVague.includes(VAGUE_CERT), '5차 - 다시 시키는 지시문에 고칠 것이 적힌다');

// ── 화면에 내는 지시문은 SCORE 60점 이상 (채점기가 있는 자리에서만 확인) ──
const ENGINE = resolve(process.cwd(), '../01-edu-sites/agent-harness/src/lib/scoreEngine.ts');
if (existsSync(ENGINE)) {
  const { analyzePrompt } = (await import(/* @vite-ignore */ ENGINE)) as { analyzePrompt: (t: string) => { total: number } };
  const gpLab = grantPrompt({ ...SAMPLE_COMPANY, lab: '없음' }, { ...DEFAULT_GRANT, minDays: 45 }, DEFAULT_HARNESS, TODAY);
  const fpPrev = featurePrompt(co1, { ...DEFAULT_FEATURE, usePrev: true }, DEFAULT_HARNESS, fPrev);
  const mpOld = marketPrompt(SAMPLE_COMPANY, DEFAULT_MARKET, { ...DEFAULT_HARNESS, mark: [DEFAULT_HARNESS.mark[0], MARK_V1] }, TODAY);
  const gpInno = grantPrompt(withInno('없음', '있음'), DEFAULT_GRANT, DEFAULT_HARNESS, TODAY);
  const gpOpen3 = grantPrompt({ ...SAMPLE_COMPANY, inno: '있음', main: '없음', venture: '없음' }, DEFAULT_GRANT, { ...DEFAULT_HARNESS, openDays: 3 }, TODAY);
  const rpCert = retryPrompt(runChecks(certDoc('"이노비즈 인증을 받은 중소기업"', '없음', '맞음'), own4({ inno: '없음' })), 1, 2);
  const rpOpened = retryPrompt(runChecks(gOkWeb.replace(new RegExp(`\\| ${TODAY} \\|\\n`, 'g'), '| 2026-12-01 |\n'), gcW), 2, 2);
  const fp10 = featurePrompt({ ...SAMPLE_COMPANY, stages: full }, { ...DEFAULT_FEATURE, stages: full.map((x) => x.id), count: 10 }, DEFAULT_HARNESS);
  const fp2st = featurePrompt({ ...SAMPLE_COMPANY, stages: two }, { ...DEFAULT_FEATURE, stages: ['s1', 's2'], count: 3 }, DEFAULT_HARNESS);
  const fpGone = featurePrompt(co6, { ...in6, usePrev: true }, DEFAULT_HARNESS, fPrev);
  for (const [name, p] of [['시장조사', mp], ['지원사업', gp], ['기능기획', fp], ['시장조사+지난 결과', mpPrev], ['지원사업(연구소 미보유 · 45일)', gpLab], ['기능기획(바꾼 단계 이름 · 지난 결과)', fpPrev], ['기능기획(바꾼 단계 이름)', fp1], ['시장조사(1차 설정 그대로)', mpOld],
    ['시장조사(웹 열람 끔)', mpOff], ['지원사업(웹 열람 끔)', gpOff], ['지원사업(이노비즈 미보유 · 연구소 보유)', gpInno], ['지원사업(인증 세 가지 · 열어 본 날 3일)', gpOpen3], ['지원사업 인증 조건 다시 시키기', rpCert], ['지원사업 열어 본 날 다시 시키기', rpOpened], ['시장조사 확인일 다시 시키기(5차)', rpMDate], ['지원사업 가점 점수 다시 시키기(5차)', rpPoints], ['지원사업 줄인 인증 표기 다시 시키기(5차)', rpVague], ['지원사업(처음 값 7일 · 5차)', grantPrompt(SAMPLE_COMPANY, DEFAULT_GRANT, DEFAULT_HARNESS, TODAY)], ['기능기획(10단계 · 10개)', fp10], ['기능기획(2단계 · 3개)', fp2st], ['기능기획(뺀 단계가 든 지난 결과)', fpGone]] as const) {
    const total = analyzePrompt(p).total;
    console.log(`  SCORE ${name}: ${total}`);
    ok(total >= 60, `SCORE ${name} ${total}점 — 60점 이상이어야 한다`);
  }
  ok(analyzePrompt('경쟁사 조사해줘').total < 60, 'SCORE - 한 줄 지시는 60점 미만(채점기가 실제로 가른다)');
} else {
  console.log('  SCORE 채점기를 찾지 못해 점수 확인은 건너뜁니다:', ENGINE);
}

if (fails.length) { console.error(`실패 ${fails.length} / ${n}`); fails.forEach((f) => console.error(' ✗ ' + f)); process.exit(1); }
console.log(`통과 ${n} / ${n}`);
