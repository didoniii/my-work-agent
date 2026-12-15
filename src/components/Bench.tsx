import { useEffect, useState, type ReactNode } from 'react';
import type { Check } from '../lib/harness';
import { load, save } from '../lib/store';
import { ResultCheck } from '../shell/ResultCheck';
import { Badge, Notice } from '../shell/ui';
import { urlsIn } from '../domain/mdtable';
import type { AgentId } from '../domain/types';
import { goTab } from './inputs';

/**
 * 에이전트 화면의 뒤쪽 절반 — 결과 붙여넣기 → 자동 검증 → 읽은 내용 → 사람 확인(출처 열어 보기) → 보관.
 * 붙여 넣은 글은 공용 ResultCheck 가 갖고 있어서, 감싼 상자에서 입력 이벤트를 받아 같은 글을 따라간다.
 * 자동 검증이 본 것(규칙)과 사람이 확인할 것(주소가 실제로 열리는지 · 내용이 맞는지)을 따로 보여 준다.
 */
export function Bench({ agent, checks, max, sig, samples, view, human, noSource, onSave }: {
  agent: AgentId;
  checks: Check[];
  max: number;
  sig: string;                                   // 입력 조건이 바뀌면 통과 표시를 지운다
  samples: { ok: () => string; bad: () => string };
  view?: (text: string) => ReactNode;
  human: string[];                               // 규칙으로는 볼 수 없어 사람이 확인할 것
  noSource?: (text: string) => number;           // 출처 없이 「확인 불가」로 적힌 줄 수
  onSave: (text: string, human: { urls: number }) => void;      // human = 사람이 열어 본 출처 수(보관 기록에 남긴다)
}) {
  const key = agent + '_check';
  const [nonce, setNonce] = useState(0);
  const [text, setText] = useState(() => load<string>(key + '_result', ''));
  const [passed, setPassed] = useState<string | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [opened, setOpened] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => { setPassed(null); setSaved(false); }, [sig]);

  const reset = (t: string) => { setText(t); setPassed(null); setSeen([]); setOpened(false); setSaved(false); };
  const put = (t: string) => { save(key + '_result', t); save(key + '_tries', 0); reset(t); setNonce((n) => n + 1); };

  const isPassed = passed != null && passed === text;
  const urls = urlsIn(text);
  const parsed = text.trim() && view ? view(text) : null;
  const left = urls.filter((u) => !seen.includes(u)).length;
  const none = noSource ? noSource(text) : 0;
  const ready = left === 0 && opened;
  const mark = (u: string, on: boolean) => setSeen((s) => (on ? [...new Set([...s, u])] : s.filter((x) => x !== u)));

  return (
    <>
      <div className="row no-print">
        <span className="hint">검증이 어떻게 움직이는지 먼저 보려면</span>
        <button type="button" className="btn btn--sm" onClick={() => put(samples.ok())}>예시 결과 넣기(통과)</button>
        <button type="button" className="btn btn--sm" onClick={() => put(samples.bad())}>예시 결과 넣기(다시)</button>
      </div>
      <div
        onChange={(e) => { const el = e.target as HTMLElement; if (el.tagName === 'TEXTAREA') reset((el as HTMLTextAreaElement).value); }}
        onClick={(e) => { if ((e.target as HTMLElement).textContent === '비우기') reset(''); }}
      >
        <ResultCheck key={nonce} storeKey={key} checks={checks} max={max} onPass={(t) => { setPassed(t); setSaved(false); setSeen([]); setOpened(false); }} />
      </div>

      {parsed && (
        <section className="card">
          <div className="card__head"><h3>읽은 내용</h3><span className="hint">붙여 넣은 결과의 표를 앱이 다시 읽은 것입니다</span></div>
          {parsed}
        </section>
      )}

      {isPassed && (
        <section className="card humancheck">
          <div className="card__head">
            <h3>{urls.length > 0 ? '사람 확인 — 출처 열어 보기' : '사람 확인 — 내용 읽어 보기'}</h3>
            <Badge tone={ready ? 'ok' : 'warn'}>{ready ? '사람 확인 끝' : '사람 확인 남음'}</Badge>
          </div>
          <Notice tone="warn">
            자동 검증은 규칙으로 볼 수 있는 것만 봤습니다. {urls.length > 0 ? '주소가 실제로 열리는지, 그 페이지에 그 내용이 있는지는 이 앱이 확인하지 못했습니다.' : '내용이 맞는지는 이 앱이 판단하지 못합니다.'} 아래는 사람이 확인할 일이고, 끝내야 보관할 수 있습니다.
          </Notice>
          <ul className="humanlist">
            {human.map((h) => <li key={h}><Badge tone="mute">사람</Badge><span>{h}</span></li>)}
          </ul>
          {urls.length > 0 && (
            <>
              <ul className="urls">
                {urls.map((u, i) => (
                  <li key={u}>
                    <input type="checkbox" aria-label={`출처 ${i + 1} 열어 봤음`} checked={seen.includes(u)} onChange={(e) => mark(u, e.target.checked)} />
                    <a href={u} target="_blank" rel="noreferrer" onClick={() => mark(u, true)}>{u}</a>
                  </li>
                ))}
              </ul>
              <p className="hint" data-seen>열어 본 출처 {urls.length - left} / {urls.length} — 주소를 누르면 새 창으로 열리고 표시됩니다.</p>
            </>
          )}
          {none > 0 && <Notice tone="info">출처를 찾지 못해 「확인 불가」로 적힌 줄이 {none}개 있습니다. 사실로 쓰기 전에 사람이 따로 찾아봐야 합니다.</Notice>}
          <label className="checkline">
            <input type="checkbox" checked={opened} disabled={left > 0} onChange={(e) => setOpened(e.target.checked)} />
            <span>{urls.length > 0 ? '출처를 열어 내용이 맞는지 확인했습니다' : '내용을 직접 읽고 확인했습니다'}</span>
          </label>
          <div className="row">
            <button type="button" className="btn btn--pri" disabled={!ready || saved} onClick={() => { onSave(text, { urls: urls.length }); setSaved(true); }}>보관함에 저장</button>
            {saved && <button type="button" className="btn" onClick={() => goTab('archive')}>보관함 보기</button>}
          </div>
          {saved && <Notice tone="ok">보관함에 저장했습니다. 다음에 「지난 결과를 맥락으로 넣기」를 고르면 이 결과와 달라진 것을 묻습니다.</Notice>}
        </section>
      )}
    </>
  );
}
