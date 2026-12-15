/** 글에서 날짜 하나를 읽어 'YYYY-MM-DD' 로 돌려준다. 없거나 달력에 없는 날이면 null. */
export function parseDate(s: string): string | null {
  const m = s.match(/(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const utc = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };

/** to − from (일). 같은 날이면 0, to 가 앞이면 음수. */
export const diffDays = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 86400000);

/** day 에서 n일 옮긴 날('YYYY-MM-DD'). */
export const shiftDays = (day: string, n: number) => new Date(utc(day) + n * 86400000).toISOString().slice(0, 10);
/** 「열어 본 날」을 받는 범위의 첫날 — 오늘에서 days 일 전(그날은 받는다). */
export const openFrom = (today: string, days: number) => shiftDays(today, -days);
/** 「열어 본 날」이 받는 범위 안인가 — 오늘보다 뒤가 아니고, days 일보다 오래되지 않았다. */
export const openedOk = (opened: string, today: string, days: number) => { const d = diffDays(opened, today); return d >= 0 && d <= days; };
