import { clean, parseTables, urlsIn } from './mdtable';
import { isNoSource, NO_POINTS, parseGrants, parseMarket, VAGUE_CERT } from './parse';
import { goneStages, liveStages, withCurrentStages } from './stages';
import { diffDays } from './dates';
import { AGENTS, CERTS, LAB_LABEL, NEAR_DAYS, agentName, type AgentId, type Company, type Saved } from './types';

// 공유 문서 — 보관함에서 고른 결과를 한 문서로 묶는다(요청자 답 3차: 「결과를 문서로 만들어 공유하는 방식이면 충분하다」).
// 표지(제목 · 만든 날) → 요약 → 조사 기준일 → 기준 조건 → 결과별 표 → 출처 목록 → 「사람 확인」 여부 → 확인하지 못한 항목.
// 4차(요청자 답): 차례는 그대로 두고 표지 뒤에 「요약」과 「조사 기준일」을 넣었다. 요약은 규칙으로 센 값만 싣는다(AI 가 지어낸 문장이 없다).
// 여기는 글만 만든다(브라우저 · 저장소를 쓰지 않는다). 받기 · 인쇄는 화면(pages/Team.tsx)이 한다.

export const DOC_TITLE = 'CRM 에이전트 조사 결과';

export type Block =
  | { kind: 'h'; text: string }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'list'; items: string[] }
  | { kind: 'p'; text: string };

const isSepLine = (l: string) => l.includes('|') && /^[\s|:-]+$/.test(l) && /-{2,}/.test(l);
const bullet = (l: string) => l.match(/^\s*(?:[-*•·]|\d+[.)])\s+(.+)$/);

/** AI 가 돌려준 글(마크다운)을 문서 조각으로 나눈다 — 제목 · 표 · 목록 · 문단. */
export function toBlocks(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if (l.includes('|') && isSepLine(lines[i + 1] ?? '')) {
      const chunk: string[] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) chunk.push(lines[i++]);
      const t = parseTables(chunk.join('\n'))[0];
      if (t) out.push({ kind: 'table', headers: t.headers, rows: t.rows.map((r) => r.map(clean)) });
      else out.push({ kind: 'p', text: chunk.join(' ') });
      continue;
    }
    const h = l.match(/^\s*#{1,6}\s+(.+)$/);
    if (h) { out.push({ kind: 'h', text: clean(h[1]) }); i++; continue; }
    if (bullet(l)) {
      const items: string[] = [];
      while (i < lines.length && bullet(lines[i])) items.push(clean(bullet(lines[i++])![1]));
      out.push({ kind: 'list', items });
      continue;
    }
    out.push({ kind: 'p', text: clean(l) });
    i++;
  }
  return out;
}

export type Source = { url: string; note: string };
export type Part = {
  id: string; agent: AgentId; name: string;
  at: string; by: string; cond: string;
  checked: boolean;            // 보관할 때 사람 확인 기록이 남아 있다
  human: string;               // 그 기록을 풀어 쓴 글
  text: string;                // 문서에 싣는 글(기능 기획은 옛 단계 이름을 지금 이름으로 이어 읽은 글)
  blocks: Block[];
  note: string;                // 지금은 없는 단계 안내 등
  sources: Source[];
  unsure: string[];
};
export type Report = {
  title: string; date: string; by: string;
  basis: string[];             // 기준 조건 — 문서를 만든 때의 「회사 조건」
  parts: Part[];
  sources: (Source & { no: number; from: string })[];
  unsure: { from: string; text: string }[];
  count: Record<AgentId, number>;
  summary: string[];           // 4차 — 규칙으로 센 요약(건수 · 사람 확인 · 인증 조건 · 마감이 가까운 공고)
  note: string;                // 4차 — 사람이 덧붙인 요약 글(없으면 빈 글)
  dates: string[];             // 4차 — 조사 기준일(결과를 보관한 날의 범위 · 결과별 날짜 · 열어 본 날의 범위 · 문서를 만든 날)
};

/** 「마감 임박」으로 세는 기준 — 문서를 만든 날부터 이 날수 안에 마감하는 공고(4차 30일 → 5차 14일, 요청자 답). 값은 types.ts 한 곳 */
export { NEAR_DAYS };

const or = (s: string, empty = '적지 않음') => (s.trim() ? s.trim() : empty);
const UNSURE_HEAD = /확인\s*불가|확인\s*필요|먼저\s*확인할\s*것/;
const DECIDE_LINE = /^신청 여부[^\n]{0,20}(담당자|사람)/;
const isNone = (s: string) => /^\(?\s*없음\s*\)?\.?$/.test(s.trim());

/** 보관할 때 사람이 확인했는지 — 기록(3차부터)이 있을 때만 「했음」이라고 적는다. */
export function humanText(s: Saved): string {
  if (!s.human) return '기록 없음 — 이 기록을 남기기 전에 보관했거나 다른 곳에서 가져온 결과입니다';
  return s.human.urls > 0 ? `했음 — 출처 ${s.human.urls}개를 사람이 열어 보고 보관` : '했음 — 내용을 사람이 읽고 보관';
}

function sourcesOf(s: Saved, text: string, today: string): Source[] {
  const noted = new Map<string, string>();
  if (s.agent === 'market') for (const r of parseMarket(text)) if (r.url && !noted.has(r.url)) noted.set(r.url, [r.name, r.view].filter(Boolean).join(' · '));
  if (s.agent === 'grant') for (const r of parseGrants(text, today)) if (r.url && !noted.has(r.url)) noted.set(r.url, r.name);
  return urlsIn(text).map((url) => ({ url, note: noted.get(url) ?? '' }));
}

function unsureOf(s: Saved, text: string, blocks: Block[], today: string): string[] {
  const out: string[] = [];
  if (s.agent === 'market') for (const r of parseMarket(text)) if (!r.url) out.push(`${[r.name, r.view].filter(Boolean).join(' · ')}: 근거 주소 없음(「확인 불가」)`);
  if (s.agent === 'grant') {
    for (const r of parseGrants(text, today)) {
      if (!r.url) out.push(`${r.name}: 공고 원문 주소 없음`);
      if (isNoSource(r.quote) && !/["“”「『']/.test(r.quote)) out.push(`${r.name}: 지원 자격 문장을 찾지 못함`);
      if (r.fit.replace(/\s/g, '') === '확인필요') out.push(`${r.name}: 우리 조건과 맞는지 「확인 필요」`);
    }
  }
  // 5차(요청자 답): 줄여 적은 인증 표기 — AI 가 「확인 필요」 목록에 올리지 않았어도 앱이 자격 문장에서 찾아 올린다(올렸으면 겹치지 않게 건너뛴다)
  if (s.agent === 'grant') {
    const listed = text.split('\n').filter((l) => !l.includes('|') && l.includes(VAGUE_CERT)).map((l) => l.replace(/\s/g, ''));
    for (const r of parseGrants(text, today)) {
      if (!r.vague.length || listed.some((l) => l.includes(r.name.replace(/\s/g, '')))) continue;
      out.push(`${VAGUE_CERT}: ${r.name} — ${r.vague.map((v) => `"${v}"`).join(', ')}`);
    }
  }
  // 「확인 불가」 · 「확인 필요」 · 「먼저 확인할 것」 제목 아래의 목록
  let head = '';
  for (const b of blocks) {
    if (b.kind === 'h') { head = UNSURE_HEAD.test(b.text) ? b.text : ''; continue; }
    if (!head) continue;
    const items = b.kind === 'list' ? b.items : b.kind === 'p' ? [b.text] : [];
    // 맨 끝 안내 「신청 여부는 담당자가 정합니다」는 확인하지 못한 항목이 아니다(4차까지 「확인 불가」 제목 아래 문단으로 섞여 들어갔다 — 5차에 고침)
    for (const it of items) if (it.trim() && !isNone(it) && !DECIDE_LINE.test(it)) out.push(`[${head}] ${it}`);
  }
  return out;
}

const ORDER: AgentId[] = AGENTS.map((a) => a.id);

/** 처음에 골라 둘 결과 — 에이전트마다 가장 최근 것 하나씩 */
export function defaultPick(archive: Saved[]): string[] {
  return ORDER.map((a) => [...archive].filter((s) => s.agent === a).sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0))[0]?.id).filter((x): x is string => !!x);
}

const range = (days: string[]) => { const d = [...days].sort(); return d.length === 0 ? '' : d[0] === d[d.length - 1] ? d[0] : `${d[0]} ~ ${d[d.length - 1]}`; };

/** 요약 — 고른 결과에서 셀 수 있는 것만. 문장을 지어내지 않는다. */
function summaryOf(parts: Part[], sources: number, unsure: number, count: Record<AgentId, number>, today: string): string[] {
  const done = parts.filter((p) => p.checked).length;
  const out = [
    `담은 결과: ${parts.length}건 (${AGENTS.map((a) => `${a.short} ${count[a.id]}건`).join(' · ')})`,
    `「사람 확인」: 확인하고 보관한 결과 ${done}건 · 기록이 없는 결과 ${parts.length - done}건`,
    `확인하지 못한 항목: ${unsure}개`,
    `출처 주소: ${sources}개`,
  ];
  const seen = new Set<string>();
  const grants = parts.filter((p) => p.agent === 'grant').flatMap((p) => parseGrants(p.text, today)).filter((r) => { const k = `${r.name}|${r.deadlineRaw}`; if (seen.has(k)) return false; seen.add(k); return true; });
  if (grants.length) {
    const must = grants.filter((r) => CERTS.some((c) => r.certs[c.id] === '필수')).length;
    const soft = grants.filter((r) => CERTS.some((c) => r.certs[c.id] === '우대')).length;
    const any = grants.filter((r) => CERTS.some((c) => r.certs[c.id] !== '')).length;
    const near = grants.filter((r) => r.left != null && r.left >= 0 && r.left <= NEAR_DAYS).sort((a, b) => (a.left ?? 0) - (b.left ?? 0));
    const late = grants.filter((r) => r.left != null && r.left < 0).length;
    const always = grants.filter((r) => r.always).length;
    const fit = (v: string) => grants.filter((r) => r.fit === v).length;
    // 5차(요청자 답): 이번 점검 건수 — 신청 가능(「맞음」) · 확인 필요 · 마감 임박. 결재란 · 담당자 이름은 넣지 않는다.
    out.push(`이번 점검 건수: 신청 가능(「맞음」) ${fit('맞음')}건 · 확인 필요 ${fit('확인 필요')}건 · 마감 임박(${NEAR_DAYS}일 안) ${near.length}건`);
    out.push(`정부지원사업 공고: 표에 실린 ${grants.length}건 — 맞음 ${fit('맞음')}건 · 확인 필요 ${fit('확인 필요')}건 · 안 맞음 ${fit('안 맞음')}건 · 상시 접수 ${always}건`);
    out.push(`인증 조건이 걸린 공고: ${any}건 — 「필수」가 있는 공고 ${must}건 · 「우대 · 가점」이 있는 공고 ${soft}건${soft ? ` (가점 점수가 적힌 공고 ${grants.filter((r) => CERTS.some((c) => r.certs[c.id] === '우대' && r.points[c.id] && r.points[c.id] !== NO_POINTS)).length}건)` : ''}`);
    out.push(`마감 임박 공고(${today}부터 ${NEAR_DAYS}일 안): ${near.length}건${near.length ? ` — ${near.map((r) => `${r.name}(${r.deadline}, ${r.left}일 남음)`).join(', ')}` : ''}`);
    const vague = grants.filter((r) => r.vague.length).length;
    if (vague) out.push(`${VAGUE_CERT}가 있는 공고: ${vague}건`);
    if (late) out.push(`마감이 지난 공고: ${late}건`);
  }
  return out;
}

/** 조사 기준일 — 결과를 보관한 날(조사한 날)의 범위와 결과별 날짜, AI 가 적은 「열어 본 날」의 범위, 문서를 만든 날. */
function datesOf(parts: Part[], today: string): string[] {
  const days = parts.map((p) => p.at.slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  const opened = parts.filter((p) => p.agent === 'grant').flatMap((p) => parseGrants(p.text, today)).map((r) => r.opened).filter((d): d is string => !!d);
  const old = days.length ? Math.max(...days.map((d) => diffDays(d, today))) : 0;
  return [
    `조사한 날(결과를 보관한 날): ${range(days) || '날짜를 읽지 못함'}`,
    ...parts.map((p) => `${p.name}: ${p.at.slice(0, 10)}`),
    ...(opened.length ? [`AI 가 적은 「열어 본 날」(정부지원사업 조사): ${range(opened)}`] : []),
    `문서를 만든 날: ${today}${old > 0 ? ` — 가장 오래된 조사에서 ${old}일 지났습니다` : ''}`,
  ];
}

export function buildReport(picked: Saved[], company: Company, opt: { title: string; today: string; by: string; web: boolean; note?: string }): Report {
  const sorted = [...picked].map((s, i) => ({ s, i })).sort((x, y) => ORDER.indexOf(x.s.agent) - ORDER.indexOf(y.s.agent) || (x.s.at < y.s.at ? 1 : x.s.at > y.s.at ? -1 : x.i - y.i)).map((x) => x.s);
  const parts: Part[] = sorted.map((s) => {
    const conv = s.agent === 'feature' ? withCurrentStages(s.text, company.stages) : { text: s.text, changed: [], gone: [] as string[] };
    const blocks = toBlocks(conv.text);
    const note = [
      conv.changed.length ? `옛 영업 단계 이름을 지금 이름으로 바꿔 실었습니다: ${conv.changed.map((c) => `「${c.from}」 → 「${c.to}」`).join(', ')}.` : '',
      conv.gone.length ? `지금은 없는 단계로 적힌 줄이 있습니다: ${conv.gone.map((g) => `「${g}」`).join(', ')}.` : '',
    ].filter(Boolean).join(' ');
    return {
      id: s.id, agent: s.agent, name: agentName(s.agent), at: s.at, by: s.by ?? '', cond: s.cond,
      checked: !!s.human, human: humanText(s),
      text: conv.text.trim(), blocks, note,
      sources: sourcesOf(s, conv.text, opt.today),
      unsure: unsureOf(s, conv.text, blocks, opt.today),
    };
  });
  const from = (p: Part) => `${AGENTS.find((a) => a.id === p.agent)?.short ?? p.agent} ${p.at.slice(0, 10)}`;
  const seen = new Set<string>();
  const sources: Report['sources'] = [];
  for (const p of parts) for (const src of p.sources) {
    if (seen.has(src.url)) continue;
    seen.add(src.url);
    sources.push({ ...src, no: sources.length + 1, from: from(p) });
  }
  const live = liveStages(company.stages), gone = goneStages(company.stages);
  const comp = company.competitors.filter((c) => c.name.trim());
  const basis = [
    `우리 회사: ${or(company.intro)}`,
    `주요 고객 산업군: ${company.industries.length ? company.industries.join(', ') : '적지 않음'}`,
    `경쟁사 목록: ${comp.length ? `${comp.length}곳 — ${comp.map((c) => c.name.trim()).join(', ')}` : '적지 않음'}`,
    `지원사업 자격을 볼 때 쓴 값: 직원 수 ${or(company.headcount, '알려 주지 않음')} · 업력 ${or(company.years, '알려 주지 않음')} · 소재지 ${or(company.region, '알려 주지 않음')} · 매출 구간 ${or(company.revenue, '알려 주지 않음')} · 기업부설연구소 ${LAB_LABEL[company.lab] ?? LAB_LABEL['']} · ${CERTS.map((c) => `${c.name} ${LAB_LABEL[company[c.id]] ?? LAB_LABEL['']}`).join(' · ')}`,
    `영업 단계: ${live.length}단계 — ${live.map((s) => s.name).join(' → ')}${gone.length ? ` (뺀 단계: ${gone.map((s) => s.name).join(', ')})` : ''}`,
    `조사 방식: ${opt.web ? 'AI 가 웹을 직접 열어 보고, 줄마다 열어 본 페이지의 주소와 날짜를 적게 함' : 'AI 가 웹을 볼 수 없으면 먼저 알리게 함'}`,
  ];
  const unsure = parts.flatMap((p) => p.unsure.map((text) => ({ from: from(p), text })));
  const count = Object.fromEntries(ORDER.map((a) => [a, parts.filter((p) => p.agent === a).length])) as Record<AgentId, number>;
  return {
    title: opt.title.trim() || DOC_TITLE, date: opt.today, by: opt.by.trim(),
    basis, parts, sources, unsure, count,
    summary: summaryOf(parts, sources.length, unsure.length, count, opt.today),
    note: (opt.note ?? '').trim(),
    dates: datesOf(parts, opt.today),
  };
}

export const SUMMARY_LEAD = '고른 결과에서 앱이 규칙으로 센 값입니다. AI 가 쓴 요약 문장은 싣지 않았습니다.';
export const NOTE_HEAD = '덧붙인 요약(사람이 적음)';
export const DATES_LEAD = '결과마다 조사한 날이 다를 수 있습니다. 날짜가 오래된 결과는 다시 조사한 뒤 써 주세요.';
export const DOC_FOOT = '이 문서는 AI 가 정리한 결과를 묶은 것입니다. 사실로 쓰기 전에 출처 목록의 주소를 열어 다시 확인해 주세요. 지원사업 신청 여부와 개발 우선순위는 담당자가 정합니다.';
const countLine = (r: Report) => `${r.parts.length}건 (${AGENTS.map((a) => `${a.short} ${r.count[a.id]}`).join(' · ')})`;

/** 결과 글의 제목 줄을 한 단계 내린다(문서의 큰 제목과 겹치지 않게). */
const demote = (text: string) => text.split('\n').map((l) => (/^\s*#{1,5}\s/.test(l) ? '#' + l.trimStart() : l)).join('\n');
const mdCell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function reportMarkdown(r: Report): string {
  return [
    `# ${r.title}`,
    '',
    `- 만든 날: ${r.date}`,
    ...(r.by ? [`- 만든 사람: ${r.by}`] : []),
    `- 담은 결과: ${countLine(r)}`,
    '',
    '## 요약',
    SUMMARY_LEAD,
    '',
    ...r.summary.map((x) => `- ${x}`),
    ...(r.note ? ['', `### ${NOTE_HEAD}`, '', r.note] : []),
    '',
    '## 조사 기준일',
    DATES_LEAD,
    '',
    ...r.dates.map((x) => `- ${x}`),
    '',
    '## 기준 조건',
    '문서를 만든 때의 「회사 조건」입니다. 결과마다 조사할 때 쓴 조건은 그 결과 아래에 따로 적었습니다.',
    '',
    ...r.basis.map((b) => `- ${b}`),
    '',
    ...r.parts.flatMap((p, i) => [
      `## ${i + 1}. ${p.name} 결과 — ${p.at}`,
      '',
      `- 조사 조건: ${p.cond || '적지 않음'}`,
      ...(p.by ? [`- 보관한 사람: ${p.by}`] : []),
      `- 사람 확인: ${p.human}`,
      ...(p.note ? [`- 알림: ${p.note}`] : []),
      '',
      demote(p.text),
      '',
    ]),
    '## 출처 목록',
    '',
    ...(r.sources.length ? r.sources.map((s) => `${s.no}. ${s.url} — ${s.from}${s.note ? ` · ${s.note}` : ''}`) : ['- 출처 주소가 적힌 결과가 없습니다.']),
    '',
    '## 「사람 확인」 여부',
    '',
    '| 결과 | 보관한 때 | 보관한 사람 | 사람 확인 |',
    '| --- | --- | --- | --- |',
    ...(r.parts.length ? r.parts.map((p) => `| ${mdCell(p.name)} | ${p.at} | ${mdCell(p.by || '—')} | ${mdCell(p.human)} |`) : ['| (고른 결과 없음) | — | — | — |']),
    '',
    '## 확인하지 못한 항목',
    '',
    ...(r.unsure.length ? r.unsure.map((u) => `- (${u.from}) ${u.text}`) : ['- 없음']),
    '',
    '---',
    DOC_FOOT,
    '',
  ].join('\n');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** 글 속의 주소(https://…)만 링크로 바꾸고 나머지는 글자 그대로 낸다. */
const linked = (s: string) => s.split(/(https?:\/\/[^\s)\]>|]+)/g).map((x, i) => (i % 2 ? `<a href="${esc(x)}">${esc(x)}</a>` : esc(x))).join('');

function blocksHtml(blocks: Block[]): string {
  return blocks.map((b) => {
    if (b.kind === 'h') return `<h3>${esc(b.text)}</h3>`;
    if (b.kind === 'list') return `<ul>${b.items.map((x) => `<li>${linked(x)}</li>`).join('')}</ul>`;
    if (b.kind === 'p') return `<p>${linked(b.text)}</p>`;
    return `<div class="tw"><table><thead><tr>${b.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((row) => `<tr>${b.headers.map((_, k) => `<td>${linked(row[k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }).join('\n');
}

const DOC_CSS = [
  'body{font-family:"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;font-size:15px;line-height:1.6;color:#1f2937;margin:0;background:#fff;word-break:keep-all;overflow-wrap:break-word}',
  'main{max-width:1000px;margin:0 auto;padding:32px 24px 48px}',
  'h1{font-size:26px;margin:0 0 8px;color:#0f172a}h2{font-size:19px;margin:32px 0 10px;padding-top:14px;border-top:2px solid #14233b;color:#0f172a}h3{font-size:16px;margin:18px 0 6px;color:#0f172a}',
  'p{margin:6px 0}ul,ol{margin:6px 0;padding-left:1.3em}li{margin:2px 0}',
  '.meta{list-style:none;padding:0;color:#475569}.note{color:#475569;font-size:14px}.pre{white-space:pre-wrap}',
  '.tw{overflow-x:auto;margin:10px 0}table{border-collapse:collapse;width:100%;font-size:14px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f1f5f9}',
  'a{color:#1d4ed8;overflow-wrap:anywhere;word-break:break-all}',
  '.foot{margin-top:32px;padding-top:12px;border-top:1px solid #cbd5e1;color:#475569;font-size:13px}',
  '@media print{main{max-width:none;padding:0}.tw{overflow:visible}h2{break-after:avoid}tr{break-inside:avoid}a{color:#000}}',
].join('');

/** 혼자 열리는 HTML 문서 한 장(바깥 파일 · 스크립트를 부르지 않는다). */
export function reportHtml(r: Report): string {
  return [
    '<!doctype html>',
    '<html lang="ko">',
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(r.title)}</title><style>${DOC_CSS}</style></head>`,
    '<body><main>',
    `<h1>${esc(r.title)}</h1>`,
    `<ul class="meta"><li>만든 날: ${esc(r.date)}</li>${r.by ? `<li>만든 사람: ${esc(r.by)}</li>` : ''}<li>담은 결과: ${esc(countLine(r))}</li></ul>`,
    '<h2>요약</h2>',
    `<p class="note">${esc(SUMMARY_LEAD)}</p>`,
    `<ul>${r.summary.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`,
    ...(r.note ? [`<h3>${esc(NOTE_HEAD)}</h3>`, `<p class="pre">${esc(r.note)}</p>`] : []),
    '<h2>조사 기준일</h2>',
    `<p class="note">${esc(DATES_LEAD)}</p>`,
    `<ul>${r.dates.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`,
    '<h2>기준 조건</h2>',
    '<p class="note">문서를 만든 때의 「회사 조건」입니다. 결과마다 조사할 때 쓴 조건은 그 결과 아래에 따로 적었습니다.</p>',
    `<ul>${r.basis.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`,
    ...r.parts.map((p, i) => [
      `<h2>${i + 1}. ${esc(p.name)} 결과 — ${esc(p.at)}</h2>`,
      `<ul class="meta"><li>조사 조건: ${esc(p.cond || '적지 않음')}</li>${p.by ? `<li>보관한 사람: ${esc(p.by)}</li>` : ''}<li>사람 확인: ${esc(p.human)}</li>${p.note ? `<li>알림: ${esc(p.note)}</li>` : ''}</ul>`,
      blocksHtml(p.blocks),
    ].join('\n')),
    '<h2>출처 목록</h2>',
    r.sources.length ? `<ol>${r.sources.map((s) => `<li><a href="${esc(s.url)}">${esc(s.url)}</a> — ${esc(s.from)}${s.note ? ` · ${esc(s.note)}` : ''}</li>`).join('')}</ol>` : '<p>출처 주소가 적힌 결과가 없습니다.</p>',
    '<h2>「사람 확인」 여부</h2>',
    `<div class="tw"><table><thead><tr><th>결과</th><th>보관한 때</th><th>보관한 사람</th><th>사람 확인</th></tr></thead><tbody>${r.parts.map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.at)}</td><td>${esc(p.by || '—')}</td><td>${esc(p.human)}</td></tr>`).join('') || '<tr><td colspan="4">고른 결과 없음</td></tr>'}</tbody></table></div>`,
    '<h2>확인하지 못한 항목</h2>',
    r.unsure.length ? `<ul>${r.unsure.map((u) => `<li>(${esc(u.from)}) ${linked(u.text)}</li>`).join('')}</ul>` : '<p>없음</p>',
    `<p class="foot">${esc(DOC_FOOT)}</p>`,
    '</main></body></html>',
    '',
  ].join('\n');
}
