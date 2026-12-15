import { SITE } from './site';
import { DEFAULTS } from './data/sample';
import { bootUpgrade } from './domain/share';

/**
 * 화면을 그리기 전에 한 번 — 저장 자료의 판 번호를 보고, 옛 판이면 없는 칸만 채워 다시 적는다.
 * 있는 값은 바꾸지 않는다(규칙은 domain/upgrade.ts · share.ts 의 bootUpgrade, 시험은 scripts/test-domain.ts).
 */
export function boot(): void {
  try {
    const data: Record<string, unknown> = {};
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(SITE.prefix)) continue;
      try { data[k.slice(SITE.prefix.length)] = JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { /* 읽지 못한 값은 건드리지 않는다 */ }
    }
    const out = bootUpgrade(data, DEFAULTS, new Date().toISOString());
    for (const [k, v] of Object.entries(out)) localStorage.setItem(SITE.prefix + k, JSON.stringify(v));
  } catch {
    /* 저장소를 쓸 수 없으면 화면의 처음 값으로 동작한다 */
  }
}
