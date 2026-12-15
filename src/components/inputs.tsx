import { useState } from 'react';

/** 낱말 목록 편집 — 적고 Enter(또는 「추가」), 낱말을 누르면 지운다. */
export function ListEditor({ items, onChange, placeholder, label }: { items: string[]; onChange: (v: string[]) => void; placeholder?: string; label: string }) {
  const [v, setV] = useState('');
  const add = () => {
    const parts = v.split(',').map((x) => x.trim()).filter((x) => x && !items.includes(x));
    if (parts.length) onChange([...items, ...parts]);
    setV('');
  };
  return (
    <div className="listed">
      {items.length > 0 && (
        <ul className="tags" aria-label={label}>
          {items.map((x) => (
            <li key={x}>
              <span>{x}</span>
              <button type="button" aria-label={`${x} 지우기`} onClick={() => onChange(items.filter((y) => y !== x))}>×</button>
            </li>
          ))}
        </ul>
      )}
      <div className="listed__add">
        <input className="input" value={v} placeholder={placeholder} aria-label={label + ' 추가'} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); add(); } }} />
        <button type="button" className="btn" disabled={!v.trim()} onClick={add}>추가</button>
      </div>
    </div>
  );
}

/** 여러 개 고르기 */
export function Chips({ options, value, onChange, label }: { options: { id: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; label: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <button key={o.id} type="button" className={'chip' + (on ? ' is-on' : '')} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** 여러 줄 글 ↔ 문장 목록 */
export function LinesEditor({ items, onChange, label, rows = 4 }: { items: string[]; onChange: (v: string[]) => void; label: string; rows?: number }) {
  return (
    <textarea className="input area" rows={rows} aria-label={label} value={items.join('\n')} onChange={(e) => onChange(e.target.value.split('\n'))} onBlur={() => onChange(items.map((x) => x.trim()).filter(Boolean))} />
  );
}

export const goTab = (id: string) => { location.hash = '/' + id; window.scrollTo(0, 0); };
