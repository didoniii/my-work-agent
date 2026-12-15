// 화면 확인 — 먼저 `npx vite preview --port 4304 --strictPort` 를 띄운 뒤 `node scripts/verify-dom.mjs` (화면 그림은 SHOT_DIR, 기본 /tmp).
// 모든 탭 × 360 · 1280 폭의 넘침 · 콘솔 오류와, 조건 → 지시문 → 결과 붙여넣기 → 검증 → 사람 확인 → 보관 → 주간 점검 → 단계 이름 →
// 단계 더하기 · 빼기 · 순서 → 웹 열람 켬/끔 → 공유 문서 만들기(MD · HTML · 인쇄) → 팀 공유 파일 → 팀 공유 저장(흉내 낸 서버) →
// 1차 · 2차 · 3차 자료 판 올리기 흐름을 실제로 누른다.
// 5차(2026-12-10): 마감 7일 · 마감 임박 14일 · 상시 접수 따로 · 시장조사 확인일 최근 7일 · 벤처기업 인증 조건 없음 · 가점 점수 / 점수 미기재 ·
// 인증 종류 불명 표기 · 요약의 이번 점검 건수를 더했다.
// 4차(2026-12-10): 인증 세 가지(필수 / 우대 · 가점) · 「열어 본 날」 최근 7일 · 공유 문서의 요약과 조사 기준일 ·
// 같은 줄에 놓인 입력 칸의 줄 맞춤(모든 탭 × 360 · 1280, 어긋난 곳 0)을 더했다.
// 팀 공유 저장은 실제 Supabase 에 붙지 않는다 — 요청을 가로채 흉내 낸 응답을 준다(주소는 .invalid, 밖으로 나가는 요청 없음).
// Playwright 는 이 리포에 설치하지 않는다. 깔린 node_modules 폴더를 PW_NODE_MODULES 로 알려 준다
// (없으면 옆 폴더 ../01-edu-sites/bootcamp/node_modules). 브라우저 실행 파일은 PW_CHROMIUM(없으면 Playwright 캐시의 headless shell, 그것도 없으면 Playwright 기본).
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
const require = createRequire(process.env.PW_NODE_MODULES ?? resolve(process.cwd(), '../01-edu-sites/bootcamp/node_modules') + '/');
const { chromium } = require('playwright');
const BASE = 'http://localhost:4304';
const OUT = process.env.SHOT_DIR || '/tmp';
const SHELL = homedir() + '/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-x64/chrome-headless-shell';
const exe = process.env.PW_CHROMIUM ?? (existsSync(SHELL) ? SHELL : undefined);
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const errors = []; let n = 0; const fails = [];
const ok = (c, name) => { n++; if (!c) fails.push(name); };
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
let page = await ctx.newPage();
const requests = [];
const watch = (p) => {
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('request', (r) => requests.push(r.url()));
};
watch(page);
// 「팀 공유」의 맨 아래 「선택 — 팀이 함께 쓰는 저장」은 접혀 있다 — 그 안을 누르는 확인은 펼친 뒤에 한다(store = false 면 접힌 채로 둔다).
const go = async (id, store = true) => {
  await page.goto(`${BASE}/#/${id}`); await page.waitForSelector('.phead h2');
  if (id === 'team' && store) await page.evaluate(() => { const d = document.querySelector('#teamstore'); if (d && !d.open) d.querySelector('summary').click(); });
  if (id === 'team' && store) await page.waitForSelector('#cloud');
};
const overflow = () => page.evaluate(() => {
  const W = document.documentElement.clientWidth; const bad = [];
  const scrolled = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return true; } return false; };
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (el.closest('.filebtn') && el.tagName === 'INPUT') continue;      // 단추 안에 숨긴 파일 고르기 칸
    if (r.right > W + 1 && !scrolled(el)) bad.push(`${el.tagName}.${String(el.className).slice(0, 40)} right=${Math.round(r.right)} W=${W}`);
  }
  return bad.slice(0, 5);
});
// 같은 줄에 나란히 놓인 입력 칸 · 고르는 칸 · 단추의 선이 맞는가 — 설명글이 있는 칸과 없는 칸이 한 줄에 놓이면 어긋나기 쉽다.
// 격자 · 가로 줄(grid · flex)의 자식을 눈에 보이는 줄로 묶고, 입력 칸끼리는 윗선 · 아랫선을, 입력 칸과 단추 묶음은 가운데선을 비교한다(1.5~2px 넘으면 어긋남).
const misaligned = () => page.evaluate(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const isBox = (el) => (el.tagName === 'INPUT' && !['checkbox', 'radio', 'file', 'hidden'].includes(el.type)) || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA';
  const out = [];
  for (const par of document.querySelectorAll('body *')) {
    if (!/grid|flex/.test(getComputedStyle(par).display)) continue;
    const cells = [...par.children].filter(vis).map((cell) => {
      const ctl = cell.matches('input,select,textarea,button,a.btn') ? cell : cell.querySelector('input:not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea,.seg,button,a.btn');
      if (!ctl || !vis(ctl)) return null;
      if (ctl.tagName === 'INPUT' && ['checkbox', 'radio', 'file'].includes(ctl.type)) return null;
      const r = ctl.getBoundingClientRect(), c = cell.getBoundingClientRect();
      return { cell, ctl, top: r.top, bottom: r.bottom, left: c.left, ctop: c.top, cbottom: c.bottom, box: isBox(ctl), hint: !!cell.querySelector('.field__hint, .hint') };
    }).filter(Boolean);
    if (cells.length < 2) continue;
    const rows = [];
    for (const c of cells.sort((a, b) => a.ctop - b.ctop)) {
      const row = rows.find((r) => c.ctop < r.bottom - 2 && c.cbottom > r.top + 2 && Math.abs(c.left - r.cells[0].left) > 4);
      if (row) { row.cells.push(c); row.top = Math.min(row.top, c.ctop); row.bottom = Math.max(row.bottom, c.cbottom); }
      else rows.push({ top: c.ctop, bottom: c.cbottom, cells: [c] });
    }
    for (const row of rows) {
      if (row.cells.length < 2) continue;
      const boxes = row.cells.filter((c) => c.box);
      let bad = '';
      if (boxes.length >= 2) {
        const tops = boxes.map((c) => c.top), bots = boxes.map((c) => c.bottom);
        const dt = Math.max(...tops) - Math.min(...tops), db = Math.max(...bots) - Math.min(...bots);
        const sameH = boxes.every((c) => Math.abs((c.bottom - c.top) - (boxes[0].bottom - boxes[0].top)) < 1.5);
        if (dt > 1.5 && (sameH || db > 1.5)) bad = `입력 칸 윗선 ${dt.toFixed(1)}px · 아랫선 ${db.toFixed(1)}px 어긋남`;
      }
      if (!bad && boxes.length >= 1) {
        const mids = row.cells.map((c) => (c.top + c.bottom) / 2);
        const dm = Math.max(...mids) - Math.min(...mids);
        if (dm > 2 && !row.cells.some((c) => c.bottom - c.top > 60)) bad = `칸 · 단추 가운데선 ${dm.toFixed(1)}px 어긋남`;
      }
      if (bad) {
        const head = par.closest('section, details, .card')?.querySelector('h3, h4, .optional__title')?.textContent?.trim().slice(0, 24) ?? '';
        out.push(`[${head}] ${par.tagName.toLowerCase()}.${String(par.className).split(' ')[0]} — ${bad} — ${row.cells.map((c) => (c.cell.querySelector('.field__label')?.textContent ?? c.ctl.getAttribute('aria-label') ?? c.ctl.textContent ?? '').trim().slice(0, 14) + (c.hint ? '(설명)' : '')).join(' | ')}`);
      }
    }
  }
  return [...new Set(out)];
});
const count = (sel) => page.locator(sel).count();
const fail = () => count('.checks li.is-fail');
const pass = () => count('.checks li.is-pass');
const verify = () => page.click('button:has-text("검증하기")');
const promptText = () => page.locator('.prompt__text').inputValue();
const tickAll = async () => { for (const b of await page.locator('.urls input[type=checkbox]').all()) await b.check(); };
const TABS = ['company', 'market', 'grant', 'feature', 'archive', 'team', 'harness', 'guide'];
// 오늘 날짜(이 컴퓨터의 시간대) — 팀원이 「오늘 늦게」 보관한 결과를 만들 때 쓴다(날짜를 박아 두면 다음 날부터 차례가 바뀐다)
const DAY = ((d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date());
const shift = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

await page.goto(BASE + '/'); await page.waitForSelector('.phead h2');
ok(await count('#boot-shell') === 0, '첫 화면 틀이 지워짐');
ok((await page.locator('.phead h2').innerText()) === '회사 조건', '첫 탭 = 회사 조건');
ok(await count('.band__tab') === 8 && await count('.band__tab:has-text("팀 공유")') === 1, '탭 8개(팀 공유 포함)');
ok(await count('.comprow') === 6, '예시 경쟁사 6곳');
ok(await count('.cloudchip') === 0, '연결하지 않으면 팀 공유 저장 표시가 없다');

// ── 회사 조건 → 시장조사 지시문 ──
await page.fill('input[aria-label="경쟁사 1 사이트 주소"]', 'https://example.com/b');
await go('market');
const prompt1 = await promptText();
ok(prompt1.includes('가상 B사 (https://example.com/b)') && prompt1.includes('[권한]'), '회사 조건이 지시문에 들어감');
ok(prompt1.includes('「확인 불가」') && prompt1.includes('연동 대상') && prompt1.includes('고객 사례') && prompt1.includes('매주 1회'), '지시문에 출처 규칙 · 관점 여섯 가지 · 주 1회');
ok(await count('.chips[aria-label="관점"] .chip.is-on') === 6 && await count('.chips[aria-label="조사할 경쟁사"] .chip.is-on') === 6, '관점 6가지 · 경쟁사 6곳이 골라져 있음');
const prevBox = page.locator('.checkline:has-text("지난 결과를 맥락으로 넣기") input');
ok(await prevBox.isDisabled(), '보관 전에는 「지난 결과」를 고를 수 없음');
ok(await count('#weekly .badge:has-text("이번 주 점검 전")') === 1 && (await page.locator('#weekly').innerText()).includes('두 번 이상'), '주간 점검: 점검 전 · 비교는 두 번 쌓인 뒤');
ok((await page.locator('.prompt .hint').innerText()).includes('웹 검색이 되는 AI') && await count('.prompt a:has-text("AI 챗봇 열기")') === 1, '지시문 안내: 웹 검색이 되는 AI · 「AI 챗봇 열기」 단추는 그대로');

// 다시 예시 → 검증 → 떨어짐
await page.click('text=예시 결과 넣기(다시)');
await verify();
ok(await fail() === 5, '시장조사 다시 예시: 5개 기준에서 떨어짐 (받은 값 ' + await fail() + ')');
const failed1 = await page.locator('.checks li.is-fail').allInnerTexts();
ok(failed1.some((t) => t.includes('돌려 쓰지')) && failed1.some((t) => t.includes('첫 화면')) && failed1.some((t) => t.includes('모든 줄에 근거')), '떨어진 기준: 빈 출처 · 돌려 쓴 주소 · 첫 화면 주소');
ok((await page.locator('.retry .pre').innerText()).includes('5가지'), '다시 시키는 지시문이 나옴');
ok(failed1.some((t) => t.includes(`확인일이 최근 7일 안이다(${shift(DAY, -7)} ~ ${DAY})`)) && (await page.locator('[data-market-stale]').innerText()).includes('벗어난 줄이 1개') && await count('.tbl td .badge--bad:has-text("' + shift(DAY, -10) + '")') === 1, '5차: 시장조사 확인일이 열흘 전이면 「최근 7일 안」 기준에서 떨어지고 표에 표시');
ok(await count('.humancheck') === 0, '떨어지면 사람 확인 · 보관 칸이 없음');
await page.click('button:has-text("다시 시켰습니다")');
ok((await page.locator('text=다시 시킨 횟수').innerText()).includes('1 / 2'), '다시 시킨 횟수 1 / 2');

// 통과 예시의 글을 손으로 붙여 넣는 길
await page.click('text=예시 결과 넣기(통과)');
const okText = await page.locator('textarea.area').inputValue();
await page.click('button:has-text("비우기")');
ok(await count('h3:has-text("읽은 내용")') === 0, '비우면 읽은 내용이 사라짐');
await page.fill('textarea.area', okText);
ok(await count('h3:has-text("읽은 내용")') === 1, '붙여 넣으면 읽은 내용이 나옴');
await verify();
ok(await fail() === 0 && await pass() === 11, '통과 예시: 11개 모두 통과 (받은 값 ' + await pass() + ')');

// 사람 확인 — 출처 열어 보기 (자동 검증과 따로)
ok(await count('.humancheck h3:has-text("사람 확인 — 출처 열어 보기")') === 1 && await count('.humancheck .badge:has-text("사람 확인 남음")') === 1, '통과 뒤 「사람 확인 — 출처 열어 보기」가 「남음」으로 나옴');
ok((await page.locator('.humancheck .notice--warn').innerText()).includes('이 앱이 확인하지 못했습니다'), '자동 검증이 주소가 열리는지는 보지 못했다고 적혀 있음');
ok(await count('.humanlist li') === 3 && (await page.locator('.humanlist').innerText()).includes('실제로 열리고'), '사람이 확인할 일 3가지');
ok(await count('.urls a') === 5, '출처 주소 5개 목록');
ok((await page.locator('.humancheck .notice--info').innerText()).includes('1개'), '「확인 불가」로 적힌 줄 1개를 따로 알림');
const saveBtn = page.locator('button:has-text("보관함에 저장")');
const confirmBox = page.locator('.checkline:has-text("출처를 열어") input');
ok(await saveBtn.isDisabled() && await confirmBox.isDisabled(), '출처를 열어 보기 전에는 확인 표시도 저장도 할 수 없음');
const boxes = await page.locator('.urls input[type=checkbox]').all();
for (const b of boxes.slice(0, 4)) await b.check();
ok(await confirmBox.isDisabled() && (await page.locator('[data-seen]').innerText()).includes('4 / 5'), '4 / 5 — 하나라도 남으면 확인 표시를 할 수 없음');
// 주소를 누르면 열어 본 것으로 표시된다(새 창은 띄우지 않고 누르기만 한다)
await page.evaluate(() => { const a = document.querySelectorAll('.urls a')[4]; a.addEventListener('click', (e) => e.preventDefault()); a.click(); });
ok((await page.locator('[data-seen]').innerText()).includes('5 / 5') && await confirmBox.isEnabled(), '주소를 누르면 열어 본 것으로 표시됨');
ok(await saveBtn.isDisabled(), '확인 표시 전에는 저장할 수 없음');
await confirmBox.check();
ok(await saveBtn.isEnabled() && await count('.humancheck .badge:has-text("사람 확인 끝")') === 1, '모두 열어 보고 확인 표시를 하면 저장할 수 있음');
// 글을 고치면 통과 표시가 사라진다
await page.fill('textarea.area', okText + '\n덧붙임');
ok(await count('.humancheck') === 0, '글을 고치면 다시 검증해야 함');
await page.fill('textarea.area', okText);
await verify(); await tickAll(); await confirmBox.check();
await page.screenshot({ path: OUT + '/01-market-human-check-1280.png', fullPage: true });
await saveBtn.click();
ok(await count('text=보관함에 저장했습니다') === 1, '저장 알림');
ok(await count('#weekly .badge:has-text("이번 주 점검함")') === 1 && (await page.locator('#weekly .stats').innerText()).includes('1회'), '보관하면 주간 점검이 「이번 주 점검함」 · 1회');

// ── 주간 점검: 두 번째 결과를 보관하면 달라진 점이 나란히 ──
const text2 = okText.replace('(가상 예시) 기능 쪽에서 바뀐 내용 1문장', '(가상 예시) 보고서 화면이 새로 생김').replace('| 가상 C사 | 가격 |', '| 가상 C사 | 연동 대상 |');
ok(text2 !== okText && text2.includes('보고서 화면'), '시험 준비 - 두 번째 결과가 첫 결과와 다름');
await page.fill('textarea.area', text2);
await verify(); ok(await fail() === 0, '두 번째 결과도 통과');
await tickAll(); await confirmBox.check(); await saveBtn.click();
ok(await count('.tbl.weekly tbody tr') === 3, '주간 점검 표: 달라진 줄 3개 (받은 값 ' + await count('.tbl.weekly tbody tr') + ')');
const wk = await page.locator('[data-weekly-count]').innerText();
ok(wk.includes('새로 생김 1') && wk.includes('바뀜 1') && wk.includes('사라짐 1') && wk.includes('같음 3'), '주간 점검: 새로 생김 1 · 바뀜 1 · 사라짐 1 · 같음 3 — ' + wk.replace(/\n/g, ' '));
ok((await page.locator('.tbl.weekly').innerText()).includes('보고서 화면이 새로 생김') && (await page.locator('.tbl.weekly').innerText()).includes('기능 쪽에서 바뀐 내용'), '앞 · 뒤 점검의 글이 나란히 보임');
await page.check('.checkline:has-text("같은 줄도 보기") input');
ok(await count('.tbl.weekly tbody tr') === 6, '같은 줄도 보면 6줄');
await page.locator('#weekly').screenshot({ path: OUT + '/02-market-weekly-1280.png' });

// 경쟁사 수 안내(5~8곳)
await page.click('.chips[aria-label="조사할 경쟁사"] .chip:has-text("가상 F사")');
await page.click('.chips[aria-label="조사할 경쟁사"] .chip:has-text("가상 G사")');
ok(await count('.notice--warn:has-text("지금 4곳을 골랐습니다")') === 1, '4곳만 고르면 5~8곳 기준 안내');
ok((await promptText()).includes('경쟁사 4곳'), '고른 수가 지시문에 반영');
await page.click('.chips[aria-label="조사할 경쟁사"] .chip:has-text("가상 F사")');
await page.click('.chips[aria-label="조사할 경쟁사"] .chip:has-text("가상 G사")');
ok(await count('.notice--warn:has-text("곳을 골랐습니다")') === 0, '다시 6곳이면 안내가 사라짐');

// ── 보관함 ──
await go('archive');
ok(await count('.card .badge:has-text("시장조사 에이전트")') === 2, '보관함에 2건');
await page.click('button:has-text("열어 보기") >> nth=0');
ok((await page.locator('.savedtext').innerText()).includes('가상 B사'), '보관한 글 열어 보기');

// ── 다음 지시문에 지난 결과 ──
await go('market');
ok(await prevBox.isEnabled(), '보관 뒤에는 「지난 결과」를 고를 수 있음');
await prevBox.check();
const prompt2 = await promptText();
ok(prompt2.includes('[지난 결과]') && prompt2.includes('가상 B사 | 기능'), '지시문에 지난 결과가 들어감');
await verify();
ok(await count('.checks li') === 12 && await fail() === 1, '지난 결과를 넣으면 「달라진 것」 기준이 생기고 같은 글은 떨어짐');
await prevBox.uncheck();

// ── 지원사업: 연구소 · 최소 일수 ──
await go('grant');
ok((await page.locator('[data-lab]').innerText()).includes('기업부설연구소 알려 주지 않음') && (await page.locator('[data-unset]').innerText()).includes('기업부설연구소'), '지원사업: 연구소를 고르지 않았다는 안내');
ok((await page.locator('[data-lab]').innerText()).includes('이노비즈 인증 알려 주지 않음 · 메인비즈 인증 알려 주지 않음 · 벤처기업 확인서 알려 주지 않음') && (await page.locator('[data-unset]').innerText()).includes('기업부설연구소 · 이노비즈 인증 · 메인비즈 인증 · 벤처기업 확인서') && await count('[data-unset]') === 1, '지원사업: 인증 세 가지를 고르지 않았다는 안내(안내 상자는 하나)');
ok(await page.locator('input[type=number]').inputValue() === '7', '마감까지 최소 일수 처음 값 7(5차)');
const gp1 = await promptText();
ok(gp1.includes('7일 이상') && gp1.includes('마감까지 14일 안 남은 공고도 빼지 말아줘') && gp1.includes('기업부설연구소: 알려 주지 않음') && gp1.includes('「확인 불가」'), '지원사업 지시문: 7일 · 14일 안 공고도 넣기 · 연구소 · 출처 규칙');
ok(gp1.includes('상시 접수 공고는 표의 맨 아래에 모아줘') && gp1.includes('「메인비즈: 우대 · 가점(점수 미기재)」') && gp1.includes('「벤처기업 인증 조건 없음」이라고 밝혀줘') && gp1.includes('「인증 종류 불명 표기: (사업명)'), '지원사업 지시문(5차): 상시는 맨 아래 · 가점 점수 / 점수 미기재 · 벤처기업 인증 조건 없음 · 인증 종류 불명 표기');
ok(gp1.includes('이노비즈 인증: 알려 주지 않음 · 메인비즈 인증: 알려 주지 않음 · 벤처기업 확인서: 알려 주지 않음') && gp1.includes('자격에 이노비즈 · 메인비즈 인증이나 벤처기업 확인이 「필수」로 걸려 있으면'), '지원사업 지시문: 인증 세 가지의 보유 여부와 판단 규칙');
ok(gp1.includes('지원 자격 | 인증 조건 | 우리 조건과 맞는지') && gp1.includes('「기술혁신형 중소기업」이라고 적힌 것은 이노비즈로') && gp1.includes('「우대 · 가점」(없어도 신청할 수 있음)') && gp1.includes('최근 7일 안의 날짜만 받아'), '지원사업 지시문(4차): 「인증 조건」 칸 · 기술혁신형 = 이노비즈 · 필수 / 우대 · 가점 · 열어 본 날 최근 7일');
ok(gp1.includes('공고 원문 주소 | 열어 본 날」') && gp1.includes('직접 열어 본 페이지의 주소와 열어 본 날짜'), '지원사업 지시문: (웹 열람 켬) 줄마다 직접 열어 본 주소와 열어 본 날');
ok((await page.locator('.prompt .hint').innerText()).includes('「AI 가 웹을 직접 열어 봅니다」가 켜져 있어'), '지시문 안내: 웹 열람이 켜져 있다고 알려 줌');
await page.fill('input[type=number]', '45');
ok((await promptText()).includes('45일 이상') && !(await promptText()).includes('14일 안 남은 공고도') && await count('button:has-text("7일로 맞추기")') === 1, '최소 일수를 바꾸면 지시문에 반영되고 되돌리는 단추가 나옴');
await page.click('button:has-text("7일로 맞추기")');
ok(await page.locator('input[type=number]').inputValue() === '7' && await count('button:has-text("7일로 맞추기")') === 0, '7일로 되돌림');
await page.click('text=예시 결과 넣기(다시)');
ok(await count('.notice--bad:has-text("이미 지난 공고가 1건")') === 1, '지난 공고 경고');
ok(await count('.notice--bad:has-text("기업부설연구소 보유가 걸린 공고인데")') === 1 && await count('.badge:has-text("연구소 조건")') === 1, '연구소 조건이 걸린 공고를 「맞음」으로 적은 줄 경고');
ok((await page.locator('[data-cert-bad]').innerText()).includes('「필수」로 걸린 공고인데 「맞음」으로 나온 줄이 3건') && (await page.locator('[data-cert-rows]').innerText()).includes('「필수」 4건 · 「우대 · 가점」 1건'), '인증이 필수로 걸린 공고를 「맞음」으로 적은 줄 경고(이노비즈 1 · 벤처기업 2 — 「중소 · 벤처기업」을 칸에 밝히지 않으면 자격 문장대로 필수로 읽는다) · 필수(줄인 표기를 풀어 읽은 줄 포함 4건) / 우대 · 가점 건수');
ok(await count('.tbl th:has-text("인증 조건")') === 1 && await count('[data-cert-cell] .badge--bad:has-text("이노비즈 필수")') === 1 && await count('[data-cert-cell] .badge--bad:has-text("벤처기업 필수")') === 2 && await count('[data-cert-cell] .badge--mute:has-text("메인비즈 우대 · 가점")') === 1 && await count('[data-cert-cell] .badge--bad:has-text("칸에 빠짐: 메인비즈")') === 1 && await count('[data-cert-cell] .badge--bad:has-text("칸에 빠짐: 벤처기업")') === 1, '읽은 내용 표에 「인증 조건」 칸 — 필수와 우대 · 가점을 다른 표시로, 칸에 빠진 인증도 표시');
ok(await count('.tbl th:has-text("열어 본 날")') === 1 && await count('.tbl td .badge:has-text("적지 않음")') === 1, '읽은 내용 표에 「열어 본 날」 칸 — 빈 줄은 「적지 않음」');
ok(await count('.badge:has-text("3일 지남")') === 1, '지난 날 수 표시');
ok(await count('[data-near]') === 1 && await count('[data-near] .badge:has-text("마감 임박 D-14")') === 1 && await count('.badge:has-text("상시 접수")') === 1, '5차: 14일 남은 공고는 「마감 임박」, 상시 접수는 따로 표시');
ok(await count('[data-cert-cell] .badge--bad:has-text("줄인 표기를 이노비즈로 읽음")') === 1 && (await page.locator('[data-vague]').innerText()).includes('(가상) 혁신 성장 지원'), '5차 다시 예시: 「혁신형 중소기업」을 이노비즈로 풀어 읽은 줄을 표시');
await verify();
ok(await fail() === 13, '지원사업 다시 예시: 13개 기준에서 떨어짐 (받은 값 ' + await fail() + ')');
const gFails = await page.locator('.checks li.is-fail').allInnerTexts();
ok(gFails.some((t) => t.includes('인증이 「필수」로 걸린 공고')) && gFails.some((t) => t.includes('열어 본 날이 최근 7일 안이다')) && gFails.some((t) => t.includes('「인증 조건」 칸이')), '떨어진 기준에 인증 조건(필수) · 「인증 조건」 칸 · 열어 본 날이 있음');
await page.click('text=예시 결과 넣기(통과)');
await verify();
ok(await fail() === 0 && await pass() === 17, '지원사업 통과 예시: 17개 통과 (받은 값 ' + await pass() + ')');
ok((await page.locator('[data-run-count]').innerText()).includes('신청 가능(「맞음」) 2건 · 확인 필요 5건 · 마감 임박(14일 안) 1건 · 상시 접수 1건'), '5차: 이번 점검 건수(신청 가능 · 확인 필요 · 마감 임박 · 상시 접수) — ' + await page.locator('[data-run-count]').innerText());
ok(await count('[data-cert-cell] .badge--mute:has-text("메인비즈 우대 · 가점 (점수 미기재)")') === 1 && (await page.locator('[data-cert-na]').innerText()) === '벤처기업 인증 조건 없음' && await count('[data-cert-cell] .badge--warn:has-text("인증 종류 불명 표기")') === 1, '5차 통과 예시: 가점은 「점수 미기재」, 「중소 · 벤처기업」은 「벤처기업 인증 조건 없음」, 줄인 표기는 「인증 종류 불명 표기」');
ok(await count('[data-cert-cell]') === 7 && await count('[data-cert-cell] .badge--blue:has-text("이노비즈 필수")') === 1 && (await page.locator('[data-cert-cell] .certcell__note:not([data-cert-na])').innerText()).includes('메인비즈 보유 여부를 알려 주지 않아 가점을 알 수 없음') && await count('[data-cert-bad]') === 0, '통과 예시: 필수 2건은 「확인 필요」라 경고가 없고, 우대 · 가점 줄은 보유 여부를 모른다고 표시');
ok(await count('.sites a') === 5, '공식 사이트 5곳');
ok(await count('.urls a') === 7 && await count('.humancheck .badge:has-text("사람 확인 남음")') === 1 && (await page.locator('.humancheck').innerText()).includes('「필수」 · 「우대 · 가점」 구분이 공고 원문과 같은지') && (await page.locator('.humancheck').innerText()).includes('가점 점수가 공고 원문에 적힌 값과 같은지'), '지원사업 사람 확인: (AI 가 열어 봤다고 적어도) 사람이 열어 볼 공고 원문 7개 · 필수 / 우대 구분 · 가점 점수 확인 항목');
await tickAll(); await confirmBox.check();
await page.screenshot({ path: OUT + '/03-grant-1280.png', fullPage: true });
await saveBtn.click();

// 회사 조건에서 연구소 「미보유」 → 지시문 · 검증 · 예시가 따라간다
await go('company');
await page.click('.seg[aria-label="기업부설연구소 보유 여부"] button:has-text("미보유")');
await go('grant');
ok((await promptText()).includes('기업부설연구소: 미보유') && !(await page.locator('[data-unset]').innerText()).includes('기업부설연구소'), '연구소 「미보유」가 지시문에 반영');
ok(await fail() === 0 || await count('.checks li') === 0, '조건이 바뀌면 검증 표시가 지워짐');
await verify();
const labFails = await page.locator('.checks li.is-fail').allInnerTexts();
ok(labFails.length === 0, '「확인 필요」로 적힌 연구소 공고는 미보유여도 통과 — ' + labFails.join('/'));
await page.fill('textarea.area', (await page.locator('textarea.area').inputValue()).replace('| 확인 필요 | https://example.com/notice/103 |', '| 맞음 | https://example.com/notice/103 |'));
await verify();
const labFails2 = await page.locator('.checks li.is-fail').allInnerTexts();
ok(labFails2.length === 1 && labFails2[0].includes('미보유'), '연구소 공고를 「맞음」으로 고치면 그 기준에서만 떨어짐 — ' + labFails2.join('/'));
ok((await page.locator('.retry .pre').innerText()).includes('「미보유」'), '다시 시키는 지시문에 우리 조건(미보유)이 적힘');

// 회사 조건에서 이노비즈 인증 「미보유」 → 지시문 · 검증 · 예시가 따라간다
await go('company');
ok(await count('#certs .certrow') === 4 && await count('#certs .seg button[aria-pressed="true"]:has-text("알려 주지 않음")') === 3 && await count('.seg[aria-label="메인비즈 인증 보유 여부"] button') === 3 && await count('.seg[aria-label="벤처기업 확인서 보유 여부"] button') === 3, '회사 조건(4차): 연구소 · 이노비즈 · 메인비즈 · 벤처기업 확인서 네 줄, 새 두 가지의 처음 값은 알려 주지 않음');
ok(await count('.seg[aria-label="이노비즈 인증 보유 여부"] button') === 3 && await page.locator('.seg[aria-label="이노비즈 인증 보유 여부"] button[aria-pressed="true"]').innerText() === '알려 주지 않음', '회사 조건: 이노비즈 인증 보유 여부(보유 / 미보유 / 알려 주지 않음), 처음 값은 알려 주지 않음');
ok(!/혜택|요건은|유효기간은 \d/.test(await page.locator('main').innerText()), '회사 조건: 인증의 요건 · 혜택 같은 제도 내용은 적지 않음');
await page.click('.seg[aria-label="이노비즈 인증 보유 여부"] button:has-text("미보유")');
await page.screenshot({ path: OUT + '/03b-company-inno-1280.png', fullPage: true });
await go('grant');
ok((await promptText()).includes('이노비즈 인증: 미보유') && !(await page.locator('[data-unset]').innerText()).includes('이노비즈') && (await page.locator('[data-lab]').innerText()).includes('이노비즈 인증 미보유'), '이노비즈 「미보유」가 지시문 · 조건 줄에 반영');
await page.click('text=예시 결과 넣기(통과)');
await verify();
ok(await fail() === 0 && (await page.locator('textarea.area').inputValue()).includes('| 안 맞음 | https://example.com/notice/104 |'), '통과 예시가 회사 조건(미보유)을 따라 이노비즈 공고를 「안 맞음」으로 적음');
await page.fill('textarea.area', (await page.locator('textarea.area').inputValue()).replace('| 안 맞음 | https://example.com/notice/104 |', '| 맞음 | https://example.com/notice/104 |'));
await verify();
const innoFails = await page.locator('.checks li.is-fail').allInnerTexts();
ok(innoFails.length === 1 && innoFails[0].includes('이노비즈 미보유') && innoFails[0].includes('인증이 「필수」로 걸린 공고'), '이노비즈(「기술혁신형 중소기업」으로 적힌) 공고를 「맞음」으로 고치면 그 기준에서만 떨어짐 — ' + innoFails.join('/'));
ok((await page.locator('.retry .pre').innerText()).includes('이노비즈 인증은 「미보유」'), '다시 시키는 지시문에 이노비즈 조건(미보유)이 적힘');
await page.screenshot({ path: OUT + '/03c-grant-inno-1280.png', fullPage: true });

// ── 4차: 메인비즈 · 벤처기업 확인서 「미보유」 → 필수는 걸리고, 우대 · 가점은 걸리지 않고 「가점 없음」만 표시 ──
await go('company');
await page.click('.seg[aria-label="메인비즈 인증 보유 여부"] button:has-text("미보유")');
await page.click('.seg[aria-label="벤처기업 확인서 보유 여부"] button:has-text("미보유")');
ok(await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('ahp04_company')); return c.main === '없음' && c.venture === '없음' && c.inno === '없음' && c.lab === '없음'; }), '회사 조건: 메인비즈 · 벤처기업 확인서 「미보유」가 저장되고 앞서 고른 연구소 · 이노비즈 값은 그대로');
ok(!/혜택|요건은|유효기간은 \d|주관 기관은|인증 기관/.test(await page.locator('#certs').innerText()), '회사 조건: 인증 세 가지의 요건 · 혜택 · 기관 같은 제도 내용은 적지 않음');
await page.locator('#certs').screenshot({ path: OUT + '/18-company-certs-1280.png' });
await go('grant');
ok((await promptText()).includes('이노비즈 인증: 미보유 · 메인비즈 인증: 미보유 · 벤처기업 확인서: 미보유') && await count('[data-unset]') === 0, '인증 세 가지 「미보유」가 지시문에 반영되고 「고르지 않은 것」 안내가 사라짐');
await page.click('text=예시 결과 넣기(통과)');
await verify();
const g4Text = await page.locator('textarea.area').inputValue();
ok(await fail() === 0 && g4Text.includes('| 벤처기업: 필수 | 안 맞음 | https://example.com/notice/106 |') && g4Text.includes('| 메인비즈: 우대 · 가점(점수 미기재) | 맞음 | https://example.com/notice/105 |'), '통과 예시: 벤처기업 필수 공고는 「안 맞음」, 메인비즈 우대 · 가점 공고는 미보유여도 「맞음」으로 통과');
ok((await page.locator('[data-cert-cell] .certcell__note:not([data-cert-na])').innerText()).includes('메인비즈 미보유 — 가점 없음') && await count('[data-cert-bad]') === 0, '우대 · 가점 공고: 검증에서 걸리지 않고 「가점 없음」만 표시');
await page.screenshot({ path: OUT + '/19-grant-certs-1280.png', fullPage: true });
await page.fill('textarea.area', g4Text.replace('| 안 맞음 | https://example.com/notice/106 |', '| 맞음 | https://example.com/notice/106 |'));
await verify();
const venFails = await page.locator('.checks li.is-fail').allInnerTexts();
ok(venFails.length === 1 && venFails[0].includes('벤처기업 미보유') && (await page.locator('.retry .pre').innerText()).includes('벤처기업 확인서는 「미보유」') && await count('[data-cert-cell] .badge--bad:has-text("벤처기업 필수")') === 1, '벤처기업 필수 공고를 「맞음」으로 고치면 그 기준에서만 떨어지고 다시 시키는 지시문에 우리 조건이 적힘 — ' + venFails.join('/'));
await page.fill('textarea.area', g4Text.replace('| 메인비즈: 우대 · 가점(점수 미기재) |', '| 없음 |'));
await verify();
const colFails = await page.locator('.checks li.is-fail').allInnerTexts();
ok(colFails.length === 1 && colFails[0].includes('「인증 조건」 칸이') && await count('[data-cert-cell] .badge--bad:has-text("칸에 빠짐: 메인비즈")') === 1, '자격 문장에 인증이 보이는데 「인증 조건」 칸이 「없음」이면 그 기준에서만 떨어짐 — ' + colFails.join('/'));

// ── 4차: 「열어 본 날」은 최근 7일 안 — 8일 전은 떨어지고 7일 전은 통과, 날수는 「Harness 설정」에서 고친다 ──
const openedAs = (d) => g4Text.split('\n').map((l) => (l.startsWith('| (가상)') ? l.replace(new RegExp(`\\| ${DAY} \\|$`), `| ${d} |`) : l)).join('\n');
ok(g4Text.split('\n').filter((l) => l.endsWith(`| ${DAY} |`)).length === 7, '통과 예시의 「열어 본 날」은 오늘(7줄)');
await page.fill('textarea.area', openedAs(shift(DAY, -8)));
await verify();
const openFails = await page.locator('.checks li.is-fail').allInnerTexts();
ok(openFails.length === 1 && openFails[0].includes('최근 7일 안이다') && openFails[0].includes(`${shift(DAY, -7)} ~ ${DAY}`) && (await page.locator('[data-stale]').innerText()).includes('벗어난 공고가 7건'), '열어 본 날이 8일 전이면 그 기준에서만 떨어지고 받는 범위가 적힘 — ' + openFails.join('/'));
ok((await page.locator('.retry .pre').innerText()).includes(`${shift(DAY, -7)}보다 전에 열어 본 공고는 지금 다시 열어 보고`), '다시 시키는 지시문에 받는 범위와 「다시 열어 보라」가 적힘');
await page.screenshot({ path: OUT + '/20-grant-opened-old-1280.png', fullPage: true });
await page.fill('textarea.area', openedAs(shift(DAY, -7)));
await verify();
ok(await fail() === 0 && await count('[data-stale]') === 0, '열어 본 날이 7일 전이면 통과');
await page.fill('textarea.area', openedAs(shift(DAY, 1)));
await verify();
ok(await fail() === 1, '열어 본 날이 내일이면 떨어짐');
await go('harness');
ok(await page.locator('[data-open-days]').inputValue() === '7' && (await page.locator('#opendays').innerText()).includes(`${shift(DAY, -7)} ~ ${DAY}`), 'Harness 설정: 「열어 본 날」을 받는 범위 처음 값 7일 · 오늘 기준 범위를 보여 줌');
await page.fill('[data-open-days]', '14');
ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_harness')).openDays) === 14, '날수를 고치면 저장됨');
await page.locator('#webmode').screenshot({ path: OUT + '/21-harness-opendays-1280.png' });
await go('grant');
ok((await promptText()).includes('최근 14일 안의 날짜만 받아') && (await page.locator('.prompt .hint').innerText()).includes('최근 14일 안'), '고친 날수(14일)가 지시문과 안내에 반영');
await page.fill('textarea.area', openedAs(shift(DAY, -8)));
await verify();
ok(await fail() === 0, '14일로 넓히면 8일 전에 열어 본 결과가 통과');
await go('harness');
await page.fill('[data-open-days]', '7');
ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_harness')).openDays) === 7, '다시 7일로 — 뒤 확인은 이 상태로 이어 간다');

// ── 기능 기획 ──
await go('feature');
await page.click('text=예시 결과 넣기(다시)');
ok(await count('.notice--warn:has-text("다른 줄이")') === 1, '점수가 다른 줄 경고');
await verify();
ok(await fail() === 3 && (await page.locator('.checks li.is-fail').allInnerTexts()).some((t) => t.includes('「단계별 어려움」에 고른 5단계')), '기능기획 다시 예시: 3개 기준에서 떨어짐(단계 수 포함) — ' + await fail());
ok((await page.locator('[data-steps]').innerText()).includes('읽은 단계 4개') && (await page.locator('[data-steps]').innerText()).includes('지금 고른 단계 5개'), '읽은 내용: 「단계별 어려움」에서 읽은 단계 수와 고른 단계 수를 나란히');
await page.click('text=예시 결과 넣기(통과)');
const fOld = await page.locator('textarea.area').inputValue();
await verify();
ok(await fail() === 0 && (await promptText()).includes('「단계별 어려움」 제목을 달고') && (await promptText()).includes('의 5단계'), '기능기획 통과 예시 통과 · 지시문이 단계 수만큼 「단계별 어려움」을 적게 함');
ok(await count('.humancheck h3:has-text("사람 확인 — 내용 읽어 보기")') === 1 && await count('.urls a') === 0, '기능기획 사람 확인: 주소 없이 내용 읽어 보기');
await page.check('.checkline:has-text("내용을 직접 읽고") input');
await saveBtn.click();
await page.screenshot({ path: OUT + '/04-feature-1280.png', fullPage: true });

// ── 영업 단계 이름 바꾸기 → 지시문 · 검증 · 표 · 보관함이 따라간다 ──
await go('company');
await page.fill('input[aria-label="2단계 이름"]', '리드');
await page.click('button[aria-label="2단계 이름 바꾸기"]');
ok(await count('#stages .notice--bad:has-text("다른 단계가 쓰고 있거나")') === 1 && await page.locator('input[aria-label="2단계 이름"]').inputValue() === '리드', '다른 단계가 쓰는 이름은 받지 않음');
await page.fill('input[aria-label="2단계 이름"]', '상담');
await page.fill('input[aria-label="1단계 이름"]', '잠재 고객');
await page.click('button[aria-label="1단계 이름 바꾸기"]');
ok((await page.locator('#stages').innerText()).includes('옛 이름: 리드') && await count('#stages .notice--bad') === 0, '1단계 「리드」 → 「잠재 고객」, 옛 이름이 남음');
await page.locator('#stages').screenshot({ path: OUT + '/05-company-stages-1280.png' });
await go('feature');
ok(await count('.chips[aria-label="영업 단계"] .chip.is-on') === 5 && await count('.chips[aria-label="영업 단계"] .chip:has-text("잠재 고객")') === 1, '고른 단계는 그대로이고 이름만 바뀜');
const fp2 = await promptText();
ok(fp2.includes('잠재 고객 → 상담') && !fp2.includes('리드 → 상담'), '지시문이 새 단계 이름을 씀');
ok((await page.locator('textarea.area').inputValue()) === fOld, '붙여 둔 옛 결과가 남아 있음');
ok(await count('.notice--info:has-text("옛 이름으로 적힌 줄")') === 1 && await count('.badge:has-text("옛 이름 리드")') >= 1, '읽은 내용: 옛 이름으로 적힌 줄을 지금 이름으로 이어서 보여 줌');
await verify();
const stFails = await page.locator('.checks li.is-fail').allInnerTexts();
ok(stFails.length === 2 && stFails[0].includes('잠재 고객') && stFails[1].includes('단계별 어려움'), '옛 이름으로 적힌 새 결과는 단계 기준 두 가지에서만 떨어짐 — ' + stFails.join('/'));
await page.click('text=예시 결과 넣기(통과)');
await verify();
ok(await fail() === 0 && (await page.locator('textarea.area').inputValue()).includes('| 잠재 고객 |'), '새 이름으로 적힌 결과는 통과');
const fPrevBox = page.locator('.checkline:has-text("지난 결과를 맥락으로 넣기") input');
await fPrevBox.check();
const fp3 = await promptText();
ok(fp3.includes('[지난 결과]') && fp3.includes('「리드」 → 「잠재 고객」') && fp3.split('[지난 결과]')[1].includes('| 잠재 고객 |') && !fp3.split('[지난 결과]')[1].includes('| 리드 |'), '지난 결과의 옛 단계 이름을 지금 이름으로 넣고 대응을 알려 줌');
await fPrevBox.uncheck();
await go('archive');
await page.click('.seg button:has-text("AI 기능 기획")');
ok(await count('.notice--info:has-text("「리드」 → 「잠재 고객」")') === 1, '보관함: 옛 단계 이름 대응 안내');
await page.click('button:has-text("열어 보기")');
ok((await page.locator('.savedtext').innerText()).includes('| 잠재 고객 |') && !(await page.locator('.savedtext').innerText()).includes('| 리드 |'), '보관함: 지금 이름으로 보여 줌');
ok((await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_archive')).find((s) => s.agent === 'feature').text)).includes('| 리드 |'), '저장된 원문은 그대로(옛 이름)');

// ── 3차: 영업 단계 더하기 · 빼기 · 순서 → 지시문 · 검증 · 표 · 보관함이 따라간다 ──
const stageNames = () => page.locator('#stages .stagerow input').evaluateAll((els) => els.map((e) => e.value));
await go('company');
ok(await count('#stages .stagerow') === 5 && (await page.locator('#stages .card__head').innerText()).includes('지금 5단계') && await count('#gonestages') === 0, '영업 단계: 다섯 단계 · 뺀 단계 없음');
await page.fill('input[aria-label="더할 단계 이름"]', '상담');
await page.click('button:has-text("단계 더하기")');
ok(await count('#stages .notice--bad:has-text("다른 단계가 쓰고 있거나")') === 1 && await count('#stages .stagerow') === 5, '단계 더하기: 쓰고 있는 이름은 받지 않음');
await page.fill('input[aria-label="더할 단계 이름"]', '시연');
await page.click('button:has-text("단계 더하기")');
ok(JSON.stringify(await stageNames()) === JSON.stringify(['잠재 고객', '상담', '견적', '계약', '유지', '시연']) && await count('#stages .notice--bad') === 0 && await page.locator('input[aria-label="더할 단계 이름"]').inputValue() === '', '단계 더하기: 「시연」이 맨 뒤에 붙음 — ' + (await stageNames()).join(','));
ok(await page.locator('button[aria-label="1단계 앞으로"]').isDisabled() && await page.locator('button[aria-label="6단계 뒤로"]').isDisabled(), '순서: 맨 앞은 앞으로, 맨 뒤는 뒤로 갈 수 없음');
await page.click('button[aria-label="6단계 앞으로"]');
ok(JSON.stringify(await stageNames()) === JSON.stringify(['잠재 고객', '상담', '견적', '계약', '시연', '유지']), '순서 바꾸기: 「시연」을 한 칸 앞으로 — ' + (await stageNames()).join(','));
await page.click('button[aria-label="6단계 빼기"]');
ok(JSON.stringify(await stageNames()) === JSON.stringify(['잠재 고객', '상담', '견적', '계약', '시연']) && (await page.locator('#gonestages').innerText()).includes('유지') && await count('#gonestages .badge:has-text("지금은 없는 단계")') === 1, '단계 빼기: 「유지」가 쓰는 목록에서 빠지고 「뺀 단계」에 남음');
await page.fill('input[aria-label="더할 단계 이름"]', '유지');
await page.click('button:has-text("단계 더하기")');
ok(await count('#stages .notice--bad:has-text("뺀 단계가 쓰던 이름")') === 1 && await count('#stages .stagerow') === 5, '뺀 단계의 이름으로 새로 만들지 않고 되살리기를 알려 줌');
await page.fill('input[aria-label="더할 단계 이름"]', '');
await page.locator('#stages').screenshot({ path: OUT + '/05b-company-stages-edit-1280.png' });
const stStore = await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_company')).stages);
ok(stStore.length === 6 && stStore.find((x) => x.name === '유지').gone === true && stStore.find((x) => x.name === '유지').id === 's5' && stStore.find((x) => x.name === '시연').id === 's6', '저장: 뺀 단계는 지우지 않고 표시만(id 그대로), 새 단계는 새 id');
await go('feature');
ok(await count('.chips[aria-label="영업 단계"] .chip') === 5 && await count('.chips[aria-label="영업 단계"] .chip.is-on') === 5 && await count('.chips[aria-label="영업 단계"] .chip:has-text("유지")') === 0 && await count('.chips[aria-label="영업 단계"] .chip.is-on:has-text("시연")') === 1, 'AI 기능 기획: 더한 단계는 바로 골라져 있고 뺀 단계는 고를 수 없음');
ok((await page.locator('[data-stagecount]').innerText()).includes('영업 단계 5개 가운데 5개') && (await page.locator('[data-stagecount]').innerText()).includes('뺀 단계 1개'), '단계 수 안내');
const fp4 = await promptText();
ok(fp4.includes('잠재 고객 → 상담 → 견적 → 계약 → 시연 의 5단계') && !fp4.includes('유지') && fp4.includes('- 시연: (이 단계에서 겪는 어려움 1문장)'), '지시문이 더하고 뺀 단계 목록을 따라감');
ok(await count('.notice--info:has-text("지금은 없는 단계로 적힌 줄")') === 1 && await count('.tbl .badge:has-text("지금은 없는 단계")') >= 1, '읽은 내용: 뺀 단계로 적힌 줄을 지우지 않고 「지금은 없는 단계」로 표시');
await verify();
const goneFails = await page.locator('.checks li.is-fail').allInnerTexts();
ok(goneFails.length === 2 && goneFails.some((t) => t.includes('「단계별 어려움」에 고른 5단계')) && goneFails.some((t) => t.includes('시연')), '뺀 단계로 적힌 새 결과는 단계 기준 두 가지에서 떨어짐 — ' + goneFails.join('/'));
ok((await page.locator('.retry .pre').innerText()).includes('「잠재 고객」 → 「상담」 → 「견적」 → 「계약」 → 「시연」 순서로 5줄'), '다시 시키는 지시문이 지금 단계 목록을 알려 줌');
await page.click('text=예시 결과 넣기(통과)');
await verify();
ok(await fail() === 0 && (await page.locator('textarea.area').inputValue()).includes('- 시연: ') && (await page.locator('[data-steps]').innerText()).includes('읽은 단계 5개'), '새 단계 목록으로 적힌 결과는 통과');
await page.screenshot({ path: OUT + '/04b-feature-stages-1280.png', fullPage: true });
await fPrevBox.check();
ok((await promptText()).includes('「유지」 단계는 지금은 쓰지 않는 단계야'), '지난 결과에 뺀 단계가 있으면 새 표에 쓰지 않게 알려 줌');
await fPrevBox.uncheck();
await go('archive');
await page.click('.seg button:has-text("AI 기능 기획")');
ok(await count('main .card') === 1 && await count('.notice--info:has-text("지금은 없는 단계로 적힌 줄이 있습니다: 「유지」")') === 1, '보관함: 단계를 빼도 결과는 남고 「지금은 없는 단계」 안내가 붙음');
ok((await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_archive')).find((s) => s.agent === 'feature').text)).includes('| 유지 |'), '저장된 원문에는 뺀 단계의 줄이 그대로 있음');
await go('company');
await page.click('button[aria-label="유지 되살리기"]');
ok(JSON.stringify(await stageNames()) === JSON.stringify(['잠재 고객', '상담', '견적', '계약', '시연', '유지']) && await count('#gonestages') === 0, '되살리기: 「유지」가 맨 뒤로 돌아옴');
await page.click('button[aria-label="5단계 빼기"]');
ok(JSON.stringify(await stageNames()) === JSON.stringify(['잠재 고객', '상담', '견적', '계약', '유지']) && (await page.locator('#gonestages').innerText()).includes('시연'), '다시 다섯 단계(「시연」을 뺌) — 뒤 확인은 이 상태로 이어 간다');
await go('feature');
ok(await count('.chips[aria-label="영업 단계"] .chip.is-on') === 5 && (await promptText()).includes('잠재 고객 → 상담 → 견적 → 계약 → 유지 의 5단계'), '되살린 단계는 다시 골라져 있음');

// ── Harness 설정이 반영되는가 ──
await go('harness');
await page.fill('textarea[aria-label="금지 규칙"]', '시험용 금지 문장이야.');
await page.locator('textarea[aria-label="금지 규칙"]').blur();
await page.fill('.field:has-text("다시 쓰기 횟수") input[type=number]', '1');
await page.uncheck('.checkline:has-text("「시사점」이 있다") input');
ok(await count('.notice--warn:has-text("꺼 둔 검증 기준이 1개")') === 1, '꺼 둔 기준 알림');
ok(await count('.checkline:has-text("조사한 경쟁사가 5~8곳이다")') === 1 && await count('.checkline:has-text("기업부설연구소가 걸린 공고")') === 1 && await count('.checkline:has-text("돌려 쓰지 않았다")') === 1, '새 검증 기준을 켜고 끌 수 있음');
ok(await count('.notice:has-text("예전 문장이 남아 있습니다")') === 0, '새로 쓰는 사람에게는 예전 문장 안내가 없음');
await page.screenshot({ path: OUT + '/06-harness-1280.png', fullPage: true });
await go('market');
ok((await promptText()).includes('시험용 금지 문장이야.'), '바꾼 규칙이 지시문에 반영');
ok((await page.locator('text=다시 시킨 횟수').innerText()).includes('/ 1'), '다시 쓰기 횟수 반영');
await verify();
ok(await count('.checks li') === 10, '끈 기준은 목록에서 빠짐');

// ── 3차: 「AI 가 웹을 직접 열어 봅니다」 켬(처음 값) ↔ 끔 ──
await go('harness');
const webBox = page.locator('#webmode input[type=checkbox]');
ok(await webBox.isChecked() && (await page.locator('#webmode').innerText()).includes('AI 가 웹을 직접 열어 봅니다') && await count('#webmode .badge:has-text("켬")') === 1, 'Harness 설정: 「AI 가 웹을 직접 열어 봅니다」 처음 값 켬');
ok((await page.locator('#webmode').innerText()).includes('사람이 출처를 열어 보는 확인은 그대로'), '켜 두어도 사람 확인은 그대로라고 적혀 있음');
ok(await count('.checkline:has-text("인증(이노비즈 · 메인비즈 · 벤처기업)이 「필수」로 걸린 공고")') === 1 && await count('.checkline:has-text("열어 본 날이 최근 며칠 안이다")') === 1 && await count('.checkline:has-text("「인증 조건」 칸이")') === 1 && await count('.checkline:has-text("「단계별 어려움」의 단계 수")') === 1, '새 검증 기준 4가지를 켜고 끌 수 있음');
await page.locator('#webmode').screenshot({ path: OUT + '/06b-harness-web-1280.png' });
await webBox.uncheck();
ok(await count('#webmode .badge:has-text("끔")') === 1 && await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_harness')).web) === false, '끄면 저장됨');
await go('grant');
const gpOff = await promptText();
ok(!gpOff.includes('열어 본 날') && gpOff.includes('검색 · 열람을 할 수 없는 상태라면 조사를 시작하지 말고') && gpOff.includes('공고 원문 주소」 순서로'), '끄면 지원사업 지시문이 먼저 알리게 하고 「열어 본 날」 칸이 없음');
ok((await page.locator('.prompt .hint').innerText()).includes('검색이 되는 AI 에서 실행해 주세요'), '끄면 지시문 안내도 2차 문장');
await page.click('text=예시 결과 넣기(통과)');
await verify();
ok(await fail() === 0 && await pass() === 16 && !(await page.locator('textarea.area').inputValue()).includes('열어 본 날') && await count('.tbl th:has-text("열어 본 날")') === 0, '끄면 「열어 본 날」 기준 · 칸이 없음(16개 통과) — ' + await pass());
await go('market');
ok((await promptText()).includes('검색 · 열람을 할 수 없는 상태라면 조사를 시작하지 말고') && !(await promptText()).includes('열어 본 날짜(YYYY-MM-DD)'), '끄면 시장조사 지시문도 2차 그대로');
await go('harness');
await webBox.check();
await go('market');
ok((await promptText()).includes('직접 열어 본 페이지의 주소와 열어 본 날짜(YYYY-MM-DD)') && (await promptText()).includes('확인일은 네가 그 페이지를 직접 열어 본 날'), '다시 켜면 시장조사 지시문이 줄마다 열어 본 주소 · 날짜를 적게 함');
await go('grant');
ok((await promptText()).includes('공고 원문 주소 | 열어 본 날」'), '다시 켜면 지원사업 표에 「열어 본 날」 칸');

// ── 팀 공유: 내 이름 · 팀 공유 파일 ──
await go('team');
ok(await count('#cloud .badge:has-text("연결 안 함 — 이 브라우저에만 저장")') === 1, '팀 공유 저장: 처음에는 연결 안 함');
ok(!requests.some((u) => /assets\/dist-/.test(u)), '연결하기 전에는 Supabase 라이브러리를 내려받지 않음');
await page.fill('input[placeholder="예: 기획 김"]', '기획 김');
await go('company');
await page.fill('input[placeholder="예: 서울"]', '대전');
await go('team');
ok((await page.locator('[data-stamps]').innerText()).includes('이름이 적힌 것 1개'), '이름을 적은 뒤 고친 항목에 이름이 남음');

// ── 3차: 「공유 문서 만들기」 — 보관함에서 고른 결과를 한 문서로(MD · HTML · 인쇄) ──
await go('guide'); await go('team', false);      // 다른 탭에 다녀와 새로 연 화면에서 본다(앞에서 펼친 것이 남지 않게)
const order = await page.evaluate(() => [...document.querySelectorAll('main .wrap > *')].map((e) => e.id || e.className.split(' ')[0]));
ok(order.indexOf('sharedoc') === 1 && order.indexOf('sharedoc') < order.indexOf('sharefile') && order.indexOf('sharefile') < order.indexOf('teamstore') && order.at(-1) === 'teamstore', '팀 공유 차례: 「공유 문서 만들기」 → 내 이름 → 「팀 공유 파일 받기 / 가져오기」 → 맨 아래 「선택 — 팀이 함께 쓰는 저장」 — ' + order.join(','));
ok(await page.evaluate(() => !document.querySelector('#teamstore').open) && !(await page.locator('#cloud').isVisible()) && !(await page.locator('#setup').isVisible()), '「선택 — 팀이 함께 쓰는 저장」은 접혀 있음(연결 전)');
ok((await page.locator('#teamstore > summary').innerText()).includes('선택 — 팀이 함께 쓰는 저장') && (await page.locator('#sharefile h3').innerText()) === '팀 공유 파일 받기 / 가져오기' && (await page.locator('#sharedoc h3').first().innerText()) === '공유 문서 만들기', '세 묶음의 이름');
ok(await count('#sharedoc .docpick li') === 4 && await count('#sharedoc .docpick input:checked') === 3, '공유 문서: 보관한 결과 4건 가운데 에이전트마다 최근 1건씩 3건이 골라져 있음');
const docCount = await page.locator('[data-doc-count]').innerText();
ok(docCount.includes('실은 결과 3건') && /출처 \d+개/.test(docCount) && docCount.includes('사람 확인 기록 없는 결과 0건'), '공유 문서: 실은 결과 · 출처 · 사람 확인 · 확인하지 못한 항목 수 — ' + docCount.replace(/\n/g, ' '));
ok(JSON.stringify(await page.locator('[data-doc-part]').evaluateAll((els) => els.map((e) => e.dataset.docPart))) === '["market","grant","feature"]', '문서의 결과 차례: 시장조사 → 정부지원사업 조사 → AI 기능 기획');
const docText = await page.locator('[data-doc]').innerText();
for (const part of ['CRM 에이전트 조사 결과', '만든 사람: 기획 김', '기준 조건', '이노비즈 인증 미보유', '출처 목록', '「사람 확인」 여부', '확인하지 못한 항목', '했음 — 출처']) ok(docText.includes(part), `문서 미리 보기에 「${part}」`);
ok(await count('[data-doc-sources] li') >= 9 && await count('[data-doc-human] tbody tr') === 3 && await count('[data-doc] table.doctbl') >= 4, '문서: 출처 목록 · 사람 확인 표 3줄 · 결과별 표');
// 4차: 표지 뒤에 「요약」과 「조사 기준일」 — 차례는 그대로
const heads = await page.locator('[data-doc] > h4').allInnerTexts();
ok(JSON.stringify(heads) === JSON.stringify(['요약', '조사 기준일', '기준 조건', '출처 목록', '「사람 확인」 여부', '확인하지 못한 항목']), '문서 차례: 표지 → 요약 → 조사 기준일 → 기준 조건 → (결과) → 출처 목록 → 사람 확인 → 확인하지 못한 항목 — ' + heads.join(','));
const sumText = await page.locator('[data-doc-summary]').innerText();
ok(sumText.includes('담은 결과: 3건 (시장조사 1건 · 정부지원사업 조사 1건 · AI 기능 기획 1건)') && sumText.includes('「사람 확인」: 확인하고 보관한 결과 3건 · 기록이 없는 결과 0건') && /확인하지 못한 항목: \d+개/.test(sumText) && sumText.includes(`출처 주소: ${await count('[data-doc-sources] li')}개`), '요약: 결과 건수 · 사람 확인 한 것 / 남은 것 · 확인하지 못한 항목 · 출처 수 — ' + sumText.replace(/\n/g, ' / ').slice(0, 200));
ok(sumText.includes('정부지원사업 공고: 표에 실린 7건') && sumText.includes('인증 조건이 걸린 공고: 3건 — 「필수」가 있는 공고 2건 · 「우대 · 가점」이 있는 공고 1건') && /마감 임박 공고\(\d{4}-\d\d-\d\d부터 14일 안\): \d+건/.test(sumText), '요약: 공고 수 · 인증 조건이 걸린 공고 수 · 마감 임박 공고(14일 안)');
ok(/이번 점검 건수: 신청 가능\(「맞음」\) \d+건 · 확인 필요 \d+건 · 마감 임박\(14일 안\) \d+건/.test(sumText) && sumText.includes('인증 종류 불명 표기가 있는 공고: 1건') && !/결재|담당자 이름/.test(sumText), '5차 요약: 이번 점검 건수(신청 가능 · 확인 필요 · 마감 임박) · 인증 종류 불명 표기, 결재란 · 담당자 이름 없음 — ' + sumText.replace(/\n/g, ' / ').slice(0, 300));
ok((await page.locator('[data-doc]').innerText()).includes('인증 종류 불명 표기: (가상) 혁신 성장 지원') && !(await page.locator('[data-doc]').innerText()).includes('] 신청 여부는 담당자가'), '5차 공유 문서: 줄인 인증 표기가 확인하지 못한 항목에, 맨 끝 안내는 섞이지 않음');
ok((await page.locator('[data-doc]').innerText()).includes('AI 가 쓴 요약 문장은 싣지 않았습니다') && await count('[data-doc-note]') === 0, '요약은 앱이 센 값이라고 적혀 있고, 덧붙인 글이 없으면 그 칸도 없음');
const dateText = await page.locator('[data-doc-dates]').innerText();
ok(dateText.includes(`조사한 날(결과를 보관한 날): ${DAY}`) && dateText.includes(`문서를 만든 날: ${DAY}`) && dateText.includes(`AI 가 적은 「열어 본 날」(정부지원사업 조사): ${DAY}`) && await count('[data-doc-dates] li') === 6, '조사 기준일: 조사한 날의 범위 · 결과별 날짜 · 열어 본 날 · 문서를 만든 날 — ' + dateText.replace(/\n/g, ' / '));
await page.fill('[data-doc-note-input]', '이번 주에는 실증 지원부터 봅니다.\n<b>굵게</b> 는 글자로만');
ok((await page.locator('[data-doc-note]').innerText()).includes('이번 주에는 실증 지원부터 봅니다.') && (await page.locator('[data-doc-note]').innerText()).includes('<b>굵게</b>') && await count('[data-doc-note] b') === 0 && (await page.locator('[data-doc] h5').first().innerText()) === '덧붙인 요약(사람이 적음)', '덧붙일 요약을 적으면 「요약」 아래에 「덧붙인 요약(사람이 적음)」으로 실림(꺾쇠는 글자로만)');
const srcN = await count('[data-doc-sources] li');
ok(docCount.includes(`출처 ${srcN}개`), '출처 수 표기 = 문서의 출처 목록 수(데이터에서 계산)');
await page.fill('#sharedoc input[placeholder="CRM 에이전트 조사 결과"]', '12월 2주 조사 결과');
ok((await page.locator('.docview__title').innerText()) === '12월 2주 조사 결과', '문서 제목을 고치면 미리 보기가 따라감');
const [mdDl] = await Promise.all([page.waitForEvent('download'), page.click('#sharedoc button:has-text("MD 받기")')]);
const mdFile = readFileSync(await mdDl.path(), 'utf8');
ok(/^crm-agent-share-\d{4}-\d\d-\d\d\.md$/.test(mdDl.suggestedFilename()), 'MD 받기: 파일 이름 — ' + mdDl.suggestedFilename());
for (const part of ['# 12월 2주 조사 결과', '- 만든 사람: 기획 김', '- 담은 결과: 3건', '## 기준 조건', '## 1. 시장조사 에이전트 결과', '## 2. 정부지원사업 조사 에이전트 결과', '## 3. AI 기능 기획 에이전트 결과', '## 출처 목록', '## 「사람 확인」 여부', '## 확인하지 못한 항목', '| 경쟁사 | 관점 |']) ok(mdFile.includes(part), `MD 파일에 「${part}」`);
ok(!/undefined|NaN|\[object/.test(mdFile) && (mdFile.match(/^\d+\. https?:\/\//gm) ?? []).length === srcN, 'MD 파일: 깨진 값 없음 · 출처 줄 수 = 화면의 출처 수');
const mdAt = ['# 12월 2주 조사 결과', '## 요약', '### 덧붙인 요약(사람이 적음)', '이번 주에는 실증 지원부터 봅니다.', '## 조사 기준일', `- 조사한 날(결과를 보관한 날): ${DAY}`, '## 기준 조건', '## 1. 시장조사 에이전트 결과'].map((x) => mdFile.indexOf(x));
ok(mdAt.every((v, i) => v >= 0 && (i === 0 || v > mdAt[i - 1])), 'MD 파일(4차): 표지 → 요약 → 덧붙인 요약 → 조사 기준일 → 기준 조건 → 결과 차례 — ' + mdAt.join(','));
const [htDl] = await Promise.all([page.waitForEvent('download'), page.click('#sharedoc button:has-text("HTML 받기")')]);
const htFile = readFileSync(await htDl.path(), 'utf8');
ok(/\.html$/.test(htDl.suggestedFilename()) && htFile.startsWith('<!doctype html>') && htFile.includes('<h1>12월 2주 조사 결과</h1>') && htFile.includes('<table>') && htFile.includes('사람 확인') && !/<script|<link|<img/i.test(htFile), 'HTML 받기: 혼자 열리는 문서(표 · 제목), 바깥 파일 · 스크립트 없음');
const htAt = ['<h1>12월 2주 조사 결과</h1>', '<h2>요약</h2>', '<h3>덧붙인 요약(사람이 적음)</h3>', '&lt;b&gt;굵게&lt;/b&gt;', '<h2>조사 기준일</h2>', '<h2>기준 조건</h2>', '<h2>1. 시장조사'].map((x) => htFile.indexOf(x));
ok(htAt.every((v, i) => v >= 0 && (i === 0 || v > htAt[i - 1])) && !htFile.includes('<b>굵게</b>'), 'HTML 파일(4차): 같은 차례 · 덧붙인 글의 꺾쇠는 글자로만 — ' + htAt.join(','));
ok(!/supabase|sb_publishable|eyJ/i.test(mdFile + htFile), '공유 문서에 연결 정보 · 키가 없음');
await page.click('#sharedoc button:has-text("모두 고르기")');
ok(await count('[data-doc-part]') === 4 && (await page.locator('[data-doc-count]').innerText()).includes('실은 결과 4건'), '모두 고르기: 4건');
await page.click('#sharedoc button:has-text("모두 풀기")');
ok(await count('[data-doc]') === 0 && await page.locator('#sharedoc button:has-text("MD 받기")').isDisabled() && await page.locator('#sharedoc button:has-text("인쇄(PDF 저장)")').isDisabled(), '모두 풀기: 문서가 없고 받기 · 인쇄 단추가 꺼짐');
await page.click('#sharedoc button:has-text("에이전트마다 최근 것만")');
await page.locator('#sharedoc .docpick li >> nth=0').locator('input').uncheck();
ok(await count('[data-doc-part]') === 2, '결과 하나를 풀면 문서에서 빠짐');
await page.click('#sharedoc button:has-text("에이전트마다 최근 것만")');
ok(await count('[data-doc-part]') === 3, '다시 에이전트마다 최근 것만: 3건');
await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed += 1; window.__cls = document.body.classList.contains('print-doc'); }; });
await page.click('#sharedoc button:has-text("인쇄(PDF 저장)")');
ok(await page.evaluate(() => window.__printed === 1 && window.__cls === true), '인쇄(PDF 저장): 인쇄 창을 부르고, 그때 문서만 남기는 표시가 붙어 있음');
await page.emulateMedia({ media: 'print' });
const vis = await page.evaluate(() => {
  const shown = (sel) => [...document.querySelectorAll(sel)].some((e) => e.getClientRects().length > 0);
  return { sum: shown('[data-doc-summary]'), dates: shown('[data-doc-dates]'), note: shown('[data-doc-note]'), noteIn: shown('[data-doc-note-input]'), doc: shown('[data-doc]'), title: shown('.docview__title'), band: shown('.band'), foot: shown('.foot'), phead: shown('.phead'), file: shown('#sharefile'), store: shown('#teamstore'), pick: shown('.docpick'), btn: shown('#sharedoc .btn'), max: getComputedStyle(document.querySelector('.docview')).maxHeight };
});
ok(vis.sum && vis.dates && vis.note && !vis.noteIn, '인쇄 매체(4차): 요약 · 조사 기준일 · 덧붙인 요약은 찍히고, 적는 칸은 가림');
ok(vis.doc && vis.title && !vis.band && !vis.foot && !vis.phead && !vis.file && !vis.store && !vis.pick && !vis.btn && vis.max === 'none', '인쇄 매체: 문서만 보이고(머리 · 메뉴 · 고르기 · 단추 · 다른 상자는 가림) 높이 제한이 풀림 — ' + JSON.stringify(vis));
await page.emulateMedia({ media: 'screen' });
await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
ok(await page.evaluate(() => !document.body.classList.contains('print-doc')) && await page.locator('#sharefile').isVisible(), '인쇄가 끝나면 화면이 돌아옴');
await page.locator('#sharedoc').screenshot({ path: OUT + '/07a-team-sharedoc-1280.png' });
await page.locator('[data-doc]').screenshot({ path: OUT + '/22-team-doc-summary-1280.png' });
await page.screenshot({ path: OUT + '/07b-team-top-1280.png' });
await go('team');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("팀 공유 파일 받기")')]);
const bundle = JSON.parse(readFileSync(await dl.path(), 'utf8'));
ok(bundle.app === 'ah-project04' && bundle.version === 4 && bundle.by === '기획 김' && bundle.archive.length === 4 && bundle.company.region === '대전', '팀 공유 파일: 회사 조건 · 설정 · 보관함 4건 · 만든 사람');
ok(bundle.stamps['company.region']?.by === '기획 김' && bundle.inputs.grant.minDays === 7 && bundle.company.stages[0].was[0] === '리드', '팀 공유 파일: 누가 고쳤는지 · 조사 조건 · 단계 이름 기록');
ok(bundle.company.inno === '없음' && bundle.harness.web === true && bundle.company.stages.length === 6 && bundle.company.stages.find((x) => x.name === '시연')?.gone === true && bundle.archive.every((x) => x.human && Number.isInteger(x.human.urls)), '팀 공유 파일: 이노비즈 · 웹 열람 · 뺀 단계 · 사람 확인 기록이 함께 실림');
ok(!JSON.stringify(bundle).includes('cloud') && !('me' in bundle), '팀 공유 파일에 연결 정보가 없음');
const later = new Date(Date.now() + 60000).toISOString();
const earlier = new Date(Date.now() - 3600000).toISOString();
const theirs = { ...bundle, by: '영업 박', exportedAt: later,
  company: { ...bundle.company, region: '광주', headcount: '77명', years: '11년', lab: '있음' },
  stamps: { ...bundle.stamps, 'company.region': { at: later, by: '영업 박' }, 'company.headcount': { at: later, by: '영업 박' }, 'company.years': { at: earlier, by: '영업 박' }, 'company.lab': { at: earlier, by: '영업 박' } },
  archive: [...bundle.archive, { id: 'team-1', agent: 'grant', at: DAY + ' 23:50', cond: '팀원이 보관', text: '팀원 결과', by: '영업 박' }] };
await page.setInputFiles('input[aria-label="팀 공유 파일 고르기"]', { name: 'not-ours.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"other","version":2}') });
await page.waitForSelector('#sharefile .notice--bad');
ok(await count('#sharefile .notice--bad:has-text("이 앱의 팀 공유 파일이 아닙니다")') === 1 && await count('[data-preview]') === 0, '다른 파일은 받지 않음');
await page.setInputFiles('input[aria-label="팀 공유 파일 고르기"]', { name: 'team.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(theirs)) });
await page.waitForSelector('[data-preview]');
const pv = await page.locator('[data-preview]').innerText();
ok(pv.includes('내 값이 바뀌는 항목 3') && pv.includes('내 값을 두는 항목 1') && pv.includes('보관함에 더해지는 결과 1') && pv.includes('이미 있는 결과 4'), '합치기 전에 보기: 바뀌는 항목 3(더 나중 2 · 내 쪽 기록 없음 1) · 두는 항목 1(내가 더 나중) · 더해지는 결과 1 · 이미 있는 결과 4 — ' + pv.split('\n').slice(0, 4).join(' '));
ok(pv.includes('가져온 쪽이 더 나중에 고쳤습니다') && pv.includes('영업 박') && pv.includes('내 쪽에 고친 기록이 없') && pv.includes('내 쪽이 더 나중'), '어느 쪽이 남는지와 까닭 · 누가 고쳤는지 — ' + pv.replace(/\n/g, ' ').slice(0, 400));
ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_company')).region) === '대전', '미리 보기만으로는 내 자료가 바뀌지 않음');
await page.locator('#sharefile').screenshot({ path: OUT + '/07-team-file-merge-1280.png' });
await page.click('#sharefile button:has-text("합치기")');
ok(await count('#sharefile .notice--ok:has-text("합쳤습니다")') === 1, '합치기 알림');
const after = await page.evaluate(() => ({ c: JSON.parse(localStorage.getItem('ahp04_company')), a: JSON.parse(localStorage.getItem('ahp04_archive')), s: JSON.parse(localStorage.getItem('ahp04_stamps')) }));
ok(after.c.region === '광주' && after.c.headcount === '77명' && after.c.years === '11년' && after.c.lab === '없음' && after.c.stages[0].name === '잠재 고객', '합친 뒤: 가져온 쪽이 더 나중인 항목 · 내 기록이 없던 항목만 바뀌고, 내가 더 나중에 고친 연구소 · 단계 이름은 그대로 — ' + JSON.stringify([after.c.region, after.c.headcount, after.c.years, after.c.lab]));
ok(after.a.length === 5 && after.a[0].id === 'team-1' && after.s['company.region'].by === '영업 박', '합친 뒤: 보관함 5건(팀원 결과가 더해짐) · 고친 사람 기록');
await page.setInputFiles('input[aria-label="팀 공유 파일 고르기"]', { name: 'team.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(theirs)) });
await page.waitForSelector('[data-preview]');
ok((await page.locator('[data-preview]').innerText()).includes('내 값이 바뀌는 항목 0') && (await page.locator('[data-preview]').innerText()).includes('보관함에 더해지는 결과 0'), '같은 파일을 다시 가져오면 바뀌는 것이 없음');
await page.click('#sharefile button:has-text("그만두기")');
await go('archive');
ok(await count('main .card') === 5 && await count('.card:has-text("영업 박")') === 1, '보관함에 팀원 결과와 보관한 사람이 보임');

// ── 팀 공유 저장: 비밀 키 거부 ──
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (role) => `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ iss: 'supabase', role, iat: 1, exp: 4102444800 })}.c2lnbmF0dXJl`;
const FAKE = 'https://team-test.invalid';
await go('team');
for (const [label, key] of [['service_role', jwt('service_role')], ['sb_secret', 'sb_secret_' + 'a1B2c3D4e5F6g7H8']]) {
  await page.fill('#cloud input[placeholder^="https://"]', FAKE);
  await page.fill('#cloud input[placeholder^="sb_publishable"]', key);
  await page.click('button:has-text("연결 저장")');
  ok((await page.locator('[data-key-refused]').innerText()).includes('저장하지 않았습니다') && await page.locator('#cloud input[placeholder^="sb_publishable"]').inputValue() === '', `비밀 키(${label})는 저장을 거부하고 칸에서도 지움`);
  ok(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('cloud') || k.includes('auth')).length) === 0, `비밀 키(${label})가 브라우저에 남지 않음`);
}

// ── 팀 공유 저장: 흉내 낸 서버로 연결 → 로그인 → 맞추기 → 팀원 (실제 Supabase 가 아니다) ──
const db = { rows: new Map(), members: [{ email: 'owner@example.com', role: 'owner', added_at: '2026-12-09T00:00:00Z' }], role: 'owner', gets: [], upserts: [], apikeys: new Set(), mode: 'ok' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': 'content-range' };
const json = (route, status, body) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });
await ctx.route(FAKE + '/**', async (route) => {
  const req = route.request(); const u = new URL(req.url()); const m = req.method();
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  db.apikeys.add(req.headers()['apikey'] ?? '');
  if (db.mode === 'down') return route.abort('namenotresolved');
  if (u.pathname === '/auth/v1/token') {
    const b = JSON.parse(req.postData() ?? '{}');
    if (b.password !== 'right-password') return json(route, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: b.email, app_metadata: {}, user_metadata: {}, identities: [], created_at: '2026-12-09T00:00:00Z' };
    return json(route, 200, { access_token: `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ sub: user.id, email: b.email, role: 'authenticated', exp: 4102444800 })}.c2ln`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r1', user });
  }
  if (u.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: CORS });
  if (u.pathname === '/rest/v1/rpc/ahp04_whoami') return db.mode === 'no-table' ? json(route, 404, { code: 'PGRST202', message: 'Could not find the function public.ahp04_whoami without parameters in the schema cache' }) : json(route, 200, db.role || null);
  if (u.pathname === '/rest/v1/ahp04_items' && m === 'GET') {
    db.gets.push(u.search);
    const all = [...db.rows.values()].sort((a, b) => (a.kind + '/' + a.id < b.kind + '/' + b.id ? -1 : 1));
    const off = Number(u.searchParams.get('offset') ?? 0), lim = Number(u.searchParams.get('limit') ?? 1000);
    return json(route, 200, all.slice(off, off + lim));
  }
  if (u.pathname === '/rest/v1/ahp04_items' && m === 'POST') {
    const rows = JSON.parse(req.postData() ?? '[]');
    db.upserts.push({ search: u.search, prefer: req.headers()['prefer'] ?? '', n: rows.length });
    for (const r of rows) db.rows.set(r.kind + '/' + r.id, r);
    return json(route, 201, []);
  }
  if (u.pathname === '/rest/v1/ahp04_members' && m === 'GET') return json(route, 200, db.members);
  if (u.pathname === '/rest/v1/ahp04_members' && m === 'POST') { const b = JSON.parse(req.postData() ?? '{}'); db.members.push({ ...b, added_at: '2026-12-09T01:00:00Z' }); return json(route, 201, []); }
  if (u.pathname === '/rest/v1/ahp04_members' && m === 'DELETE') { const e = (u.searchParams.get('email') ?? '').replace('eq.', ''); const hit = db.members.filter((x) => x.email === e && e !== 'owner@example.com'); db.members = db.members.filter((x) => !hit.includes(x)); return json(route, 200, hit.map((x) => ({ email: x.email }))); }
  return json(route, 404, { message: 'mock: ' + u.pathname });
});
const ANON = jwt('anon');
await page.fill('#cloud input[placeholder^="https://"]', FAKE + '/');
await page.fill('#cloud input[placeholder^="sb_publishable"]', ANON);
await page.click('button:has-text("연결 저장")');
await page.waitForSelector('#cloud .badge:has-text("연결됨 · 로그인 전")');
ok((await page.locator('[data-cloud-url]').innerText()).includes(FAKE) && !(await page.locator('#cloud').innerText()).includes(ANON), '연결 정보 저장: 주소와 키 끝 4자리만 보여 줌(키 전체는 화면에 없음)');
await page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => /assets\/dist-/.test(r.name)));
ok(requests.some((u) => /assets\/dist-/.test(u)), '연결한 뒤에야 Supabase 라이브러리를 내려받음');
await page.fill('#cloud input[type=email]', 'Owner@Example.com');
await page.fill('#cloud input[type=password]', 'wrong-password');
await page.click('#cloud button:has-text("로그인")');
await page.waitForSelector('[data-cloud-error="login"]');
ok((await page.locator('[data-cloud-error]').innerText()).includes('이메일 또는 비밀번호가 맞지 않습니다'), '틀린 비밀번호: 사람이 읽는 말로');
await page.fill('#cloud input[type=password]', 'right-password');
db.role = '';
await page.click('#cloud button:has-text("로그인")');
await page.waitForSelector('[data-cloud-error="not-member"]');
ok((await page.locator('[data-cloud-error]').innerText()).includes('팀원 허용 목록에 없습니다') && await page.locator('#cloud button:has-text("지금 맞추기")').isDisabled(), '허용 목록에 없는 이메일: 안내하고 맞추기를 막음');
await page.click('#cloud button:has-text("로그아웃")');
db.role = 'owner'; db.mode = 'no-table';
await page.fill('#cloud input[type=email]', 'owner@example.com'); await page.fill('#cloud input[type=password]', 'right-password');
await page.click('#cloud button:has-text("로그인")');
await page.waitForSelector('[data-cloud-error="no-table"]');
ok((await page.locator('[data-cloud-error]').innerText()).includes('표가 없습니다'), '표가 없음(SQL 미실행): 구분해서 안내');
await page.click('#cloud button:has-text("로그아웃")');
db.mode = 'ok';
await page.fill('#cloud input[type=email]', 'owner@example.com'); await page.fill('#cloud input[type=password]', 'right-password');
await page.click('#cloud button:has-text("로그인")');
await page.waitForSelector('#cloud .badge:has-text("연결됨 · 관리자")');
ok((await page.locator('#cloud').innerText()).includes('아직 맞춘 적이 없습니다') && await count('#members tbody tr') === 1, '로그인: 관리자 · 팀원 표 1명');
ok([...db.apikeys].every((k) => k === ANON), '요청에는 공개 키만 실려 감');
// 첫 맞추기 — 팀 저장이 비어 있으므로 내 자료를 올리고, 내 자료는 바뀌지 않는다(미리 보기 없이 바로)
await page.click('#cloud button:has-text("지금 맞추기")');
await page.waitForSelector('#cloud .notice--ok:has-text("맞췄습니다")');
ok(db.rows.size === 24 + 5 && db.upserts.every((x) => x.search.includes('on_conflict=kind%2Cid') && x.prefer.includes('merge-duplicates')), `첫 맞추기: 항목 24개 + 보관 5건을 올림(충돌 열 kind,id) — ${db.rows.size}`);
ok(db.rows.get('item/company.inno').data.v === '없음' && db.rows.get('item/harness.web').data.v === true && db.rows.get('item/company.stages').data.v.length === 6, '올린 줄: 이노비즈 · 웹 열람 · 영업 단계(뺀 단계 포함)가 2차와 같은 줄 꼴로 실림');
ok(db.gets.every((s) => /order=kind\.asc(%2C|,)id\.asc/.test(s) && /offset=0/.test(s) && /limit=1000/.test(s)), '조회는 정렬을 고정하고 1,000줄씩 읽음 — ' + db.gets[0]);
ok(db.rows.get('item/company.region').data.v === '광주' && db.rows.get('item/company.region').updated_by === '영업 박' && db.rows.get('archive/team-1').data.text === '팀원 결과', '올린 줄에 값 · 고친 사람이 실림');
ok((await page.locator('[data-cloud-last]').innerText()).includes('올린 것 29건') && (await page.locator('[data-cloud-last]').innerText()).includes('기획 김'), '마지막으로 맞춘 때 · 누가 · 몇 건');
ok(await count('.cloudchip') === 1, '연결 · 로그인하면 화면 아래에 팀 공유 저장 표시');
// 팀원이 고친 값 · 보관한 결과 · 지운 결과가 팀 저장에 생김 → 맞추기 전에 보여 준다
const far = new Date(Date.now() + 3600000).toISOString();
db.rows.set('item/company.revenue', { kind: 'item', id: 'company.revenue', data: { v: '50억 원 이상' }, updated_at: far, updated_by: '재무 최', deleted: false });
db.rows.set('archive/team-2', { kind: 'archive', id: 'team-2', data: { id: 'team-2', agent: 'market', at: DAY + ' 23:55', cond: '팀원 조사', text: '팀원의 시장조사', by: '재무 최' }, updated_at: far, updated_by: '재무 최', deleted: false });
db.rows.set('archive/team-1', { ...db.rows.get('archive/team-1'), deleted: true });
for (let i = 0; i < 1003; i++) db.rows.set('archive/zz-' + i, { kind: 'archive', id: 'zz-' + i, data: {}, updated_at: far, updated_by: 'x', deleted: true });   // 1,000줄 상한을 넘겨 읽는지
db.gets.length = 0;
await page.click('#cloud button:has-text("지금 맞추기")');
await page.waitForSelector('#cloud [data-preview]');
const cpv = await page.locator('#cloud [data-preview]').innerText();
ok(cpv.includes('내 값이 바뀌는 항목 1') && cpv.includes('보관함에 더해지는 결과 1') && cpv.includes('팀에서 지워 빠지는 결과 1') && cpv.includes('재무 최'), '맞추기 전에 보기: 바뀌는 항목 1 · 더해지는 결과 1 · 빠지는 결과 1 — ' + cpv.split('\n').slice(0, 5).join(' '));
ok(db.gets.length === 2 && /offset=1000/.test(db.gets[1]), '1,000줄을 넘으면 다음 쪽을 읽음(조회 2번) — ' + db.gets.length);
ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_company')).revenue) === '', '미리 보기만으로는 내 자료가 바뀌지 않음(팀 저장)');
await page.locator('#cloud').screenshot({ path: OUT + '/08-team-cloud-preview-1280.png' });
await page.click('#cloud button:has-text("합쳐서 맞추기")');
await page.waitForSelector('#cloud .notice--ok:has-text("맞췄습니다")');
const a2 = await page.evaluate(() => ({ c: JSON.parse(localStorage.getItem('ahp04_company')), a: JSON.parse(localStorage.getItem('ahp04_archive')).map((s) => s.id) }));
ok(a2.c.revenue === '50억 원 이상' && a2.a.includes('team-2') && !a2.a.includes('team-1') && a2.a.length === 5, '맞춘 뒤: 팀원이 고친 값 · 보관한 결과가 들어오고 지운 결과는 빠짐');
// 저장할 때 자동 올리기 — 다른 화면에서 값을 고치면 곧 올라간다
const before = db.upserts.length;
await go('company');
await page.fill('input[placeholder="예: 6년"]', '12년');
await page.waitForFunction(() => document.querySelector('.cloudchip')?.textContent.includes('에 맞춤'), null, { timeout: 15000 });
await page.waitForTimeout(3500);
ok(db.upserts.length > before && db.rows.get('item/company.years').data.v === '12년' && db.rows.get('item/company.years').updated_by === '기획 김', '값을 고치면 자동으로 올림(고친 항목 · 고친 사람) — ' + JSON.stringify(db.rows.get('item/company.years')));
// 보관함에서 지우면 지운 표시로 올린다(줄은 남는다)
await go('archive');
await page.click('.card:has-text("팀원 조사") button:has-text("지우기")');
await page.click('.card:has-text("팀원 조사") button:has-text("한 번 더 누르면")');
await page.waitForTimeout(4000);
ok(db.rows.get('archive/team-2').deleted === true && db.rows.has('archive/team-2'), '보관함에서 지우면 팀 저장에는 지운 표시로 남김(DELETE 요청 없음)');
// 팀원 더하기 · 빼기
await go('team');
await page.waitForSelector('#members tbody tr');
const memMis = await misaligned();
ok(memMis.length === 0 && await count('#members .form > button') === 0 && await count('#members .form + .row button:has-text("팀원 더하기")') === 1, `줄 맞춤(관리자 화면의 팀원 더하기 줄): 어긋난 곳 ${memMis.length} — ${memMis.join(' | ')}`);
await page.locator('#members').screenshot({ path: OUT + '/23-team-members-1280.png' });
await page.fill('#members input[type=email]', 'Friend@Example.com');
await page.click('#members button:has-text("팀원 더하기")');
await page.waitForFunction(() => document.querySelectorAll('#members tbody tr').length === 2);
ok(db.members.some((m) => m.email === 'friend@example.com' && m.role === 'member'), '팀원 더하기: 이메일을 소문자로 보냄');
ok(await count('#members tbody tr:has-text("owner@example.com") .btn--danger') === 0 && await count('#members tbody tr:has-text("자기 자신은 뺄 수 없습니다")') === 1, '자기 자신은 뺄 수 없음');
await page.locator('#cloud').screenshot({ path: OUT + '/09-team-cloud-members-1280.png' });
await page.click('#members tbody tr:has-text("friend@example.com") button:has-text("빼기")');
await page.click('#members tbody tr:has-text("friend@example.com") button:has-text("한 번 더 누르면")');
await page.waitForFunction(() => document.querySelectorAll('#members tbody tr').length === 1);
ok(db.members.length === 1, '팀원 빼기');
// 프로젝트에 닿지 못할 때
db.mode = 'down';
await page.click('#cloud button:has-text("지금 맞추기")');
await page.waitForSelector('[data-cloud-error="network"]');
ok((await page.locator('[data-cloud-error]').innerText()).includes('프로젝트에 닿지 못했습니다'), '프로젝트에 닿지 못함: 구분해서 안내');
ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_company')).years) === '12년', '닿지 못해도 이 브라우저의 자료는 그대로');
db.mode = 'ok';
// 새로고침 뒤에도 로그인이 유지되고, 열쇠는 모두 접두사로 시작한다
await page.reload(); await page.waitForSelector('#cloud .badge:has-text("연결됨 · 관리자")');
ok(true, '새로고침 뒤에도 연결 · 로그인 유지');
const keys = await page.evaluate(() => Object.keys(localStorage));
ok(keys.length > 0 && keys.every((k) => k.startsWith('ahp04_')), '저장 열쇠가 모두 ahp04_ 로 시작: ' + keys.join(','));
// 로그아웃 · 연결 끊기 — 내 자료는 남고 연결 정보만 지운다
await page.click('#cloud button:has-text("로그아웃")');
await page.waitForSelector('#cloud .badge:has-text("연결됨 · 로그인 전")');
await page.click('#cloud button:has-text("연결 끊기")'); await page.click('#cloud button:has-text("한 번 더 누르면")');
await page.waitForSelector('#cloud .badge:has-text("연결 안 함")');
const left = await page.evaluate(() => Object.keys(localStorage));
ok(!left.some((k) => k === 'ahp04_cloud' || k.startsWith('ahp04_auth')) && left.includes('ahp04_company') && left.includes('ahp04_archive'), '연결 끊기: 연결 정보 · 로그인만 지우고 내 자료는 남김');
ok(await count('.cloudchip') === 0, '연결을 끊으면 표시가 사라짐');

// ── 셋팅 방법 · 사용 안내 ──
ok(await count('#setup .steps > li') === 7 && await count('#setup button:has-text("SQL 복사")') === 1, '셋팅 방법 7단계 · 「SQL 복사」');
await page.click('#setup summary');
const shownSql = await page.locator('#setup .sqlview pre').innerText();
ok(shownSql.includes('ahp04_members') && shownSql.includes('[내 이메일]') && shownSql.includes("to_regclass('public.www_profiles')") && shownSql.trim() === readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8').trim(), '화면의 SQL = supabase/schema.sql 전문');
ok((await page.locator('#setup').innerText()).includes('https://ah-project04.dreamitbiz.com') && (await page.locator('#setup').innerText()).includes('확인 필요') && (await page.locator('#setup').innerText()).includes('secret'), '셋팅 방법: 돌아올 주소 · 「확인 필요」 표시 · 비밀 키 주의');
await page.click('#setup summary');
await page.screenshot({ path: OUT + '/10-team-1280.png', fullPage: true });
await go('guide');
ok((await page.locator('main').innerText()).includes('「주간 점검」') && (await page.locator('main').innerText()).includes('「팀 공유」') && (await page.locator('main').innerText()).includes('웹 검색이 되는 AI'), '사용 안내에 새 흐름이 적혀 있음');

// ── 새로고침 뒤에도 남는가 ──
await go('market');
ok((await promptText()).includes('시험용 금지 문장이야.'), '새로고침 뒤에도 설정 유지');
await go('archive');
ok(await count('main .card') === 4, '보관함 4건 (받은 값 ' + await count('main .card') + ')');

// ── 모든 탭 × 360 · 1280 넘침 · 장식 이모지 · 제품 이름 ──
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B06}\u{2705}\u{274C}]/u;
for (const w of [1280, 360]) {
  await page.setViewportSize({ width: w, height: 900 });
  for (const t of TABS) {
    await go(t);
    if (t === 'archive') await page.click('button:has-text("열어 보기") >> nth=0');
    if (t === 'team') { await page.click('#setup details.sqlview > summary'); await page.click('#sharedoc button:has-text("모두 고르기")'); }
    if (t === 'company') { await page.fill('input[aria-label="더할 단계 이름"]', '아주 긴 이름을 가진 영업 단계'); }
    if (['market', 'grant', 'feature'].includes(t)) { await page.click('text=예시 결과 넣기(다시)'); await verify(); }
    const bad = await overflow();
    ok(bad.length === 0, `넘침 ${t} @${w}: ${bad.join(' | ')}`);
    const mis = await misaligned();
    ok(mis.length === 0, `줄 맞춤 ${t} @${w}: 어긋난 곳 ${mis.length} — ${mis.join(' | ')}`);
    if (w === 1280 && ['market', 'grant', 'feature'].includes(t)) await page.locator('.form').first().screenshot({ path: `${OUT}/24-form-${t}-1280.png` });
    const sw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(sw <= 0, `가로 스크롤 ${t} @${w}: ${sw}px`);
    if (w === 1280) {
      const txt = await page.locator('body').innerText();
      ok(!EMOJI.test(txt), `장식 이모지 없음 ${t}`);
      ok(!/ChatGPT|Claude|Gemini|Perplexity|Copilot|클로드|제미나이|챗지피티/i.test(txt), `특정 AI 제품 이름 없음 ${t}`);
    }
  }
}
await page.setViewportSize({ width: 360, height: 800 });
await go('market'); await page.screenshot({ path: OUT + '/11-market-360.png', fullPage: true });
await go('team'); await page.screenshot({ path: OUT + '/12-team-360.png', fullPage: true });
await go('company'); await page.screenshot({ path: OUT + '/13-company-360.png', fullPage: true });
await go('harness'); await page.screenshot({ path: OUT + '/14-harness-360.png', fullPage: true });
await go('grant'); await page.click('text=예시 결과 넣기(통과)'); await page.screenshot({ path: OUT + '/25-grant-360.png', fullPage: true });
await go('team', false); await page.locator('[data-doc]').screenshot({ path: OUT + '/26-team-doc-360.png' });
await page.setViewportSize({ width: 1280, height: 900 });
await go('team', false); await page.screenshot({ path: OUT + '/15-team-1280-folded.png', fullPage: true });
await go('company'); await page.screenshot({ path: OUT + '/16-company-1280.png', fullPage: true });
await go('harness'); await page.screenshot({ path: OUT + '/17-harness-1280.png', fullPage: true });
await ctx.close();

// ── 1차 자료(판 번호 없음)를 가진 브라우저: 덮어쓰지 않고 없는 칸만 채운다 ──
const V1 = {
  ahp04_company: { intro: '우리 회사 소개', industries: ['물류'], headcount: '12명', years: '3년', region: '부산', revenue: '5억 원 미만', competitors: [{ id: 'k1', name: '시험 가', url: 'https://a.example/' }, { id: 'k2', name: '시험 나', url: '' }, { id: 'k3', name: '시험 다', url: '' }], features: ['견적'] },
  ahp04_harness: { ban: ['내 금지 문장'], mark: ['추정한 내용은 문장 앞에 「추정」이라고 표시해줘.', '찾지 못했거나 불확실한 것은 「확인 필요」라고 적어줘. 빈칸을 그럴듯한 말로 채우지 말아줘.'], source: ['내 출처 문장'], permissions: [{ id: 'p1', action: '찾기', level: 'AUTO' }], maxRetry: 3, off: { market: ['m_date'], grant: [], feature: [] } },
  ahp04_market_in: { picked: ['k1', 'k2', 'k3'], period: '최근 3개월', views: ['기능', '가격'], usePrev: false },
  ahp04_grant_in: { keywords: ['물류'], region: '부산', minDays: 14, usePrev: false },
  ahp04_feature_in: { industry: '물류', stages: ['리드', '견적'], count: 4, usePrev: false },
  ahp04_archive: [{ id: 'z1', agent: 'market', at: '2026-12-08 10:00', cond: '1차 조건', text: '1차에 보관한 글' }],
  ahp04_market_check_result: '1차에 붙여 둔 결과',
};
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx2.addInitScript((v1) => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  for (const [k, v] of Object.entries(v1)) localStorage.setItem(k, JSON.stringify(v));
}, V1);
page = await ctx2.newPage(); watch(page);
await page.goto(BASE + '/'); await page.waitForSelector('.phead h2');
const up = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, JSON.parse(localStorage.getItem(k))])));
ok(up.ahp04_ver === 4, '1차 자료: 판 번호 4 가 적힘');
ok(Object.keys(V1.ahp04_company).every((k) => JSON.stringify(up.ahp04_company[k]) === JSON.stringify(V1.ahp04_company[k])) && up.ahp04_company.lab === '' && up.ahp04_company.inno === '' && up.ahp04_company.stages.length === 5, '1차 자료: 회사 조건은 그대로, 없는 칸(연구소 · 이노비즈 · 단계 이름)만 채움');
ok(JSON.stringify(up.ahp04_harness) === JSON.stringify({ ...V1.ahp04_harness, web: true, openDays: 7 }) && JSON.stringify(up.ahp04_market_in) === JSON.stringify(V1.ahp04_market_in) && JSON.stringify(up.ahp04_grant_in) === JSON.stringify(V1.ahp04_grant_in), '1차 자료: 설정 · 시장조사 조건 · 최소 일수 14일 그대로');
ok(JSON.stringify(up.ahp04_archive) === JSON.stringify(V1.ahp04_archive) && up.ahp04_market_check_result === V1.ahp04_market_check_result, '1차 자료: 보관함 · 붙여 둔 결과 그대로');
ok(JSON.stringify(up.ahp04_feature_in.stages) === '["s1","s3"]' && up.ahp04_feature_in.count === 4, '1차 자료: 고른 단계(리드 · 견적)는 그대로 골라져 있음');
ok(await page.locator('input[placeholder="예: 서울"]').inputValue() === '부산' && await count('.comprow') === 3, '1차 자료: 화면에 내 값이 그대로 보임');
await go('grant');
ok(await page.locator('input[type=number]').inputValue() === '14' && await count('button:has-text("7일로 맞추기")') === 1 && (await promptText()).includes('14일 이상'), '1차 자료: 최소 일수 14일을 두고, 7일로 맞추는 단추만 보여 줌');
await go('market');
ok(await count('.chips[aria-label="관점"] .chip') === 6 && await count('.chips[aria-label="관점"] .chip.is-on') === 2 && await count('.notice--warn:has-text("지금 3곳을 골랐습니다")') === 1, '1차 자료: 관점 2가지 그대로(새 관점은 고를 수 있게만) · 경쟁사 3곳 안내');
ok((await page.locator('textarea.area').inputValue()) === '1차에 붙여 둔 결과', '1차 자료: 붙여 둔 결과가 남아 있음');
await go('feature');
ok(await count('.chips[aria-label="영업 단계"] .chip.is-on') === 2 && (await promptText()).includes('리드 → 견적'), '1차 자료: 기능 기획 조건 그대로');
await go('harness');
ok(await count('.notice:has-text("예전 문장이 남아 있습니다")') === 1 && (await page.locator('textarea[aria-label="추정 표시 규칙"]').inputValue()).includes('찾지 못했거나 불확실한 것은 「확인 필요」'), '1차 자료: 예전 문장은 스스로 바꾸지 않고 물어봄');
await page.click('button:has-text("이 문장만 새 문장으로 바꾸기")');
ok(await count('.notice:has-text("예전 문장이 남아 있습니다")') === 0 && (await page.locator('textarea[aria-label="추정 표시 규칙"]').inputValue()).includes('「확인 불가」') && (await page.locator('textarea[aria-label="금지 규칙"]').inputValue()) === '내 금지 문장', '누르면 그 문장만 바뀌고 다른 규칙은 그대로');
await go('archive');
ok(await count('main .card') === 1 && (await page.locator('main').innerText()).includes('1차 조건'), '1차 자료: 보관함 1건 그대로');
await page.reload(); await page.waitForSelector('.phead h2');
ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_company')).region) === '부산', '1차 자료: 다시 열어도 그대로(판 올리기는 한 번만)');
await ctx2.close();

// ── 2차 자료(판 번호 2)를 가진 브라우저: 있는 값 · 고친 기록 · 보관함은 그대로, 없는 칸(이노비즈 · 웹 열람)만 채운다 ──
const V2_STAGES = [{ id: 's1', name: '잠재 고객', was: ['리드'] }, { id: 's2', name: '첫 상담', was: ['상담'] }, { id: 's3', name: '견적', was: [] }, { id: 's4', name: '계약', was: [] }, { id: 's5', name: '유지', was: [] }];
const V2_TEXT = '| 영업 단계 | AI 기능 | 효과 | 난이도 | 우선순위 점수 | 까닭 |\n|---|---|---|---|---|---|\n| 리드 | (가상) 문의 분류 | 4 | 2 | 6 | 반복 |\n| 유지 | (가상) 재계약 알림 | 3 | 2 | 5 | 놓침 |';
const V2 = {
  ahp04_ver: 2,
  ahp04_company: { ...V1.ahp04_company, lab: '있음', stages: V2_STAGES },
  ahp04_harness: { ...V1.ahp04_harness, maxRetry: 4 },
  ahp04_market_in: { picked: ['k1', 'k2', 'k3'], period: '최근 1주', views: ['기능', '연동 대상'], usePrev: false },
  ahp04_grant_in: { keywords: ['물류'], region: '부산', minDays: 21, usePrev: false },
  ahp04_feature_in: { industry: '물류', stages: ['s1', 's2', 's5'], count: 4, usePrev: false },
  ahp04_archive: [{ id: 'y1', agent: 'feature', at: '2026-12-09 10:00', cond: '2차 조건', text: V2_TEXT, by: '가' }, { id: 'y2', agent: 'market', at: '2026-12-09 09:00', cond: '2차 시장조사', text: '2차에 보관한 글', by: '가' }],
  ahp04_stamps: { 'company.lab': { at: '2026-12-09T01:00:00.000Z', by: '가' }, 'company.stages': { at: '2026-12-09T02:00:00.000Z', by: '나' } },
  ahp04_me: '가',
  ahp04_grant_check_result: '2차에 붙여 둔 결과',
};
const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
await ctx3.addInitScript((v2) => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  for (const [k, v] of Object.entries(v2)) localStorage.setItem(k, JSON.stringify(v));
}, V2);
page = await ctx3.newPage(); watch(page);
await page.goto(BASE + '/'); await page.waitForSelector('.phead h2');
const up2 = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, JSON.parse(localStorage.getItem(k))])));
ok(up2.ahp04_ver === 4, '2차 자료: 판 번호 4 가 적힘');
ok(Object.keys(V2.ahp04_company).every((k) => JSON.stringify(up2.ahp04_company[k]) === JSON.stringify(V2.ahp04_company[k])) && up2.ahp04_company.inno === '', '2차 자료: 회사 조건(연구소 「보유」 · 바꾼 단계 이름과 옛 이름)은 그대로, 없는 칸(이노비즈)만 채움');
ok(JSON.stringify(up2.ahp04_harness) === JSON.stringify({ ...V2.ahp04_harness, web: true, openDays: 7 }), '2차 자료: 설정은 그대로, 없는 칸(웹 열람)은 켬 · 열어 본 날 범위는 7일');
for (const k of ['ahp04_market_in', 'ahp04_grant_in', 'ahp04_feature_in', 'ahp04_archive', 'ahp04_stamps', 'ahp04_me', 'ahp04_grant_check_result']) ok(JSON.stringify(up2[k]) === JSON.stringify(V2[k]), `2차 자료: ${k} 그대로`);
ok(JSON.stringify(await page.locator('#stages .stagerow input').evaluateAll((els) => els.map((e) => e.value))) === JSON.stringify(['잠재 고객', '첫 상담', '견적', '계약', '유지']) && await page.locator('.seg[aria-label="이노비즈 인증 보유 여부"] button[aria-pressed="true"]').innerText() === '알려 주지 않음', '2차 자료: 다섯 단계의 이름이 그대로 보이고 이노비즈는 「알려 주지 않음」');
await go('grant');
ok(await page.locator('input[type=number]').inputValue() === '21' && (await promptText()).includes('기업부설연구소: 보유') && (await page.locator('textarea.area').inputValue()) === '2차에 붙여 둔 결과', '2차 자료: 최소 일수 21일 · 연구소 보유 · 붙여 둔 결과 그대로');
await go('feature');
ok(await count('.chips[aria-label="영업 단계"] .chip.is-on') === 3 && (await promptText()).includes('잠재 고객 → 첫 상담 → 유지 의 3단계'), '2차 자료: 고른 단계 3개 그대로');
await go('archive');
ok(await count('main .card') === 2, '2차 자료: 보관함 2건 그대로');
await go('team', false);
ok(await count('#sharedoc .docpick input:checked') === 2 && (await page.locator('[data-doc-count]').innerText()).includes('사람 확인 기록 없는 결과 2건') && (await page.locator('[data-doc-human]').innerText()).includes('기록 없음'), '2차에 보관한 결과: 공유 문서에 「사람 확인」을 「기록 없음」으로 적음(확인한 것처럼 적지 않음)');
ok((await page.locator('[data-doc]').innerText()).includes('잠재 고객') && (await page.locator('[data-doc]').innerText()).includes('만든 사람: 가'), '2차에 보관한 결과: 옛 단계 이름은 지금 이름으로 실림');
// 2차 자료에서 단계를 빼도 그 단계로 적힌 보관 결과는 남는다
await go('company');
await page.click('button[aria-label="5단계 빼기"]');
await go('archive');
ok(await count('main .card') === 2 && await count('.notice--info:has-text("지금은 없는 단계로 적힌 줄이 있습니다: 「유지」")') === 1 && (await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_archive'))[0].text)).includes('| 유지 | (가상) 재계약 알림'), '2차 자료: 단계를 빼도 그 단계로 적힌 보관 결과 · 원문은 그대로 남고 「지금은 없는 단계」로 표시');
await go('feature');
ok(await count('.chips[aria-label="영업 단계"] .chip.is-on') === 2 && (await promptText()).includes('잠재 고객 → 첫 상담 의 2단계'), '2차 자료: 뺀 단계는 고른 것에서 빠지고 지시문이 따라감');
await go('team', false);
ok((await page.locator('[data-doc]').innerText()).includes('지금은 없는 단계') && (await page.locator('[data-doc]').innerText()).includes('(가상) 재계약 알림'), '공유 문서: 뺀 단계로 적힌 줄을 지우지 않고 알림을 붙임');
await page.reload(); await page.waitForSelector('.phead h2');
ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ahp04_ver')) === 4 && JSON.parse(localStorage.getItem('ahp04_company')).lab === '있음' && JSON.parse(localStorage.getItem('ahp04_archive')).length === 2), '2차 자료: 다시 열어도 그대로');
await ctx3.close();

// ── 3차 자료(판 번호 3)를 가진 브라우저: 이노비즈 값 · 꺼 둔 설정 · 보관함은 그대로, 없는 칸(메인비즈 · 벤처기업 · 열어 본 날 범위)만 채운다 ──
const V3_TEXT = ['| 사업명 | 주관 기관 | 마감일 | 지원 자격 | 우리 조건과 맞는지 | 공고 원문 주소 | 열어 본 날 |', '| --- | --- | --- | --- | --- | --- | --- |', `| (가상) 가 사업 | (가상) 가 기관 | 상시 | "(가상) 이노비즈 인증을 받은 중소기업" | 맞음 | https://example.com/notice/301 | ${DAY} |`, `| (가상) 나 사업 | (가상) 나 기관 | 상시 | "(가상) 중소기업. 메인비즈 인증 기업 우대" | 맞음 | https://example.com/notice/302 | ${DAY} |`, '', '## 확인 필요', '- (가상) 항목', '', '## 확인 불가', '- 없음', '', '신청 여부는 담당자가 정합니다.'].join('\n');
const V3 = {
  ...V2, ahp04_ver: 3,
  ahp04_company: { ...V2.ahp04_company, inno: '있음' },
  ahp04_harness: { ...V2.ahp04_harness, web: true, off: { market: ['m_date'], grant: ['g_decide'], feature: [] } },
  ahp04_archive: [{ id: 'x1', agent: 'grant', at: '2026-12-09 10:00', cond: '3차 조건', text: V3_TEXT, by: '가', human: { urls: 2 } }, ...V2.ahp04_archive],
  ahp04_stamps: { ...V2.ahp04_stamps, 'company.inno': { at: '2026-12-09T03:00:00.000Z', by: '가' } },
  ahp04_grant_check_result: V3_TEXT,
};
const ctx4 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx4.addInitScript((v3) => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  for (const [k, v] of Object.entries(v3)) localStorage.setItem(k, JSON.stringify(v));
}, V3);
page = await ctx4.newPage(); watch(page);
await page.goto(BASE + '/'); await page.waitForSelector('.phead h2');
const up3 = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, JSON.parse(localStorage.getItem(k))])));
ok(up3.ahp04_ver === 4, '3차 자료: 판 번호 4 가 적힘');
ok(Object.keys(V3.ahp04_company).every((k) => JSON.stringify(up3.ahp04_company[k]) === JSON.stringify(V3.ahp04_company[k])) && up3.ahp04_company.inno === '있음' && up3.ahp04_company.main === '' && up3.ahp04_company.venture === '', '3차 자료: 회사 조건(이노비즈 「보유」 · 연구소 「보유」 · 단계 이름)은 그대로, 없는 칸(메인비즈 · 벤처기업)만 채움');
ok(JSON.stringify(up3.ahp04_harness) === JSON.stringify({ ...V3.ahp04_harness, openDays: 7 }), '3차 자료: 설정(꺼 둔 기준 포함)은 그대로, 없는 칸(열어 본 날 범위)만 7일');
for (const k of ['ahp04_market_in', 'ahp04_grant_in', 'ahp04_feature_in', 'ahp04_archive', 'ahp04_stamps', 'ahp04_me', 'ahp04_grant_check_result']) ok(JSON.stringify(up3[k]) === JSON.stringify(V3[k]), `3차 자료: ${k} 그대로`);
ok(await page.locator('.seg[aria-label="이노비즈 인증 보유 여부"] button[aria-pressed="true"]').innerText() === '보유' && await page.locator('.seg[aria-label="메인비즈 인증 보유 여부"] button[aria-pressed="true"]').innerText() === '알려 주지 않음' && await page.locator('.seg[aria-label="벤처기업 확인서 보유 여부"] button[aria-pressed="true"]').innerText() === '알려 주지 않음', '3차 자료: 이노비즈는 「보유」 그대로, 메인비즈 · 벤처기업 확인서는 「알려 주지 않음」');
await go('grant');
ok((await page.locator('textarea.area').inputValue()) === V3_TEXT && await count('[data-cert-nocol]') === 1 && await count('[data-cert-cell] .badge:has-text("이노비즈 필수")') === 1 && await count('[data-cert-cell] .badge:has-text("메인비즈 우대 · 가점")') === 1, '3차에 붙여 둔 결과(「인증 조건」 칸 없음): 그대로 남아 있고 자격 문장에서 읽어 필수 / 우대 · 가점으로 표시');
await verify();
const v3Fails = await page.locator('.checks li.is-fail').allInnerTexts();
ok(v3Fails.length === 1 && v3Fails[0].includes('「인증 조건」 칸이') && await count('.checks li:has-text("신청 여부는 담당자가")') === 0, '3차 결과를 검증하면 「인증 조건」 칸을 넣으라는 기준에서만 떨어짐(꺼 둔 기준은 꺼진 채) — ' + v3Fails.join('/'));
await go('archive');
ok(await count('main .card') === 3, '3차 자료: 보관함 3건 그대로');
await go('team', false);
ok((await page.locator('[data-doc-summary]').innerText()).includes('인증 조건이 걸린 공고: 2건 — 「필수」가 있는 공고 1건 · 「우대 · 가점」이 있는 공고 1건') && (await page.locator('[data-doc-dates]').innerText()).includes('조사한 날(결과를 보관한 날): 2026-12-09') && (await page.locator('[data-doc-dates]').innerText()).includes('일 지났습니다'), '3차에 보관한 결과도 공유 문서의 요약 · 조사 기준일에 세어짐(지난 날수 표시)');
await page.reload(); await page.waitForSelector('.phead h2');
ok(await page.evaluate((v3) => JSON.parse(localStorage.getItem('ahp04_ver')) === 4 && JSON.parse(localStorage.getItem('ahp04_company')).inno === '있음' && localStorage.getItem('ahp04_archive') === JSON.stringify(v3.ahp04_archive) && localStorage.getItem('ahp04_stamps') === JSON.stringify(v3.ahp04_stamps), V3), '3차 자료: 다시 열어도 그대로(판 올리기는 한 번만 · 고친 기록을 새로 붙이지 않음)');
await ctx4.close();

const expected = (e) => /ERR_NAME_NOT_RESOLVED|ERR_FAILED|400 \(|404 \(|Failed to load resource/.test(e);     // 흉내 낸 서버의 틀린 비밀번호 · 표 없음 · 닿지 못함
const real = errors.filter((e) => !expected(e));
ok(real.length === 0, '콘솔 오류: ' + real.join(' / '));
await browser.close();
if (fails.length) { console.log(`실패 ${fails.length} / ${n}`); fails.forEach((f) => console.log(' ✗ ' + f)); process.exit(1); }
console.log(`화면 확인 통과 ${n} / ${n} · 콘솔 오류 ${real.length} (흉내 낸 서버가 일부러 낸 응답 ${errors.length - real.length}건 제외)`);
