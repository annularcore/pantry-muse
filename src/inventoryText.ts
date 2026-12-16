// 在庫一覧のテキスト書き出し。
// 外部のAI（Claude など）に貼って相談する用途を想定し、
// 冒頭に「優先して使うもの」（期限超過・期限が近い・残りわずか）をまとめる。
// 期限は購入日からの警告日数による目安であり、実際の賞味期限ではない。

import type { Item, Section } from './types';
import { daysSince } from './date';
import { lotCount } from './lots';
import { effectiveWarnDays } from './warn';

function isPresent(it: Item): boolean {
  return it.staple ? it.on : true;
}

function sortItems(items: Item[]): Item[] {
  return [...items].sort((a, b) => {
    if (a.staple !== b.staple) return a.staple ? -1 : 1;
    return a.name.localeCompare(b.name, 'ja');
  });
}

/** 「期限が近い」とみなす残り日数。警告日数が短い品目ほど狭くする（3日→1日、7日→2日、14日以上→3日） */
export function nearThreshold(limit: number): number {
  return Math.max(1, Math.min(3, Math.floor(limit * 0.4)));
}

export type ExpiryState =
  | { kind: 'over'; days: number; limit: number; overBy: number }
  | { kind: 'near'; days: number; limit: number; left: number }
  | { kind: 'ok' }
  | { kind: 'none' }; // 警告しない／在庫なし

/** 一番古いロット（addedAt）で期限の状態を判定する */
export function expiryState(it: Item, sec: Section | undefined): ExpiryState {
  if (!isPresent(it)) return { kind: 'none' };
  const limit = effectiveWarnDays(it, sec);
  if (limit === null) return { kind: 'none' };
  const days = daysSince(it.addedAt);
  const left = limit - days;
  if (left <= 0) return { kind: 'over', days, limit, overBy: -left };
  if (left <= nearThreshold(limit)) return { kind: 'near', days, limit, left };
  return { kind: 'ok' };
}

function countSuffix(it: Item): string {
  const n = lotCount(it);
  return n > 1 ? `×${n}` : '';
}

/** 複数ロットのとき「古い方」の話だと分かるようにする */
function lotNote(it: Item): string {
  return lotCount(it) > 1 ? '・古い1個' : '';
}

export function buildInventoryText(sections: Section[], items: Item[], now = new Date()): string {
  const secOf = (it: Item) => sections.find((s) => s.id === it.sectionId);
  const present = items.filter(isPresent);

  const withState = present.map((it) => ({ it, st: expiryState(it, secOf(it)) }));

  const over = withState
    .filter((x) => x.st.kind === 'over')
    .sort((a, b) => {
      const sa = a.st as Extract<ExpiryState, { kind: 'over' }>;
      const sb = b.st as Extract<ExpiryState, { kind: 'over' }>;
      return sb.overBy / sb.limit - sa.overBy / sa.limit;
    })
    .map(({ it, st }) => {
      const s = st as Extract<ExpiryState, { kind: 'over' }>;
      const tail = s.overBy === 0 ? '今日が目安日' : `目安を${s.overBy}日超過`;
      return `${it.name}${countSuffix(it)}（購入${s.days}日前・目安${s.limit}日、${tail}${lotNote(it)}）`;
    });

  const near = withState
    .filter((x) => x.st.kind === 'near')
    .sort((a, b) => {
      const sa = a.st as Extract<ExpiryState, { kind: 'near' }>;
      const sb = b.st as Extract<ExpiryState, { kind: 'near' }>;
      return sa.left - sb.left;
    })
    .map(({ it, st }) => {
      const s = st as Extract<ExpiryState, { kind: 'near' }>;
      return `${it.name}${countSuffix(it)}（購入${s.days}日前・目安${s.limit}日、あと${s.left}日${lotNote(it)}）`;
    });

  const low = sortItems(present.filter((it) => it.staple && it.low)).map((it) => it.name);

  const priority: string[] = [];
  if (over.length) priority.push(`⚠ 期限超過（確認して早めに使う・傷んでいれば捨てる）: ${over.join('、')}`);
  if (near.length) priority.push(`△ 期限が近い: ${near.join('、')}`);
  if (low.length) priority.push(`◇ 残りわずか（買い足し候補）: ${low.join('、')}`);

  const stockLines = sections
    .map((sec) => {
      const names = sortItems(present.filter((x) => x.sectionId === sec.id)).map((x) => {
        const st = expiryState(x, sec);
        const mark = st.kind === 'over' ? '⚠' : st.kind === 'near' ? '△' : '';
        const lowMark = x.staple && x.low ? '（残りわずか）' : '';
        return `${mark}${x.name}${countSuffix(x)}${lowMark}`;
      });
      return names.length ? `【${sec.name}】${names.join('、')}` : null;
    })
    .filter(Boolean);

  const date = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`;
  const out: string[] = [`在庫一覧（${date}時点）`];
  out.push('');
  out.push('■ 優先して使うもの');
  out.push(...(priority.length ? priority : ['（期限超過・期限が近いものはなし）']));
  out.push('');
  out.push('■ 在庫');
  out.push(...(stockLines.length ? (stockLines as string[]) : ['（在庫なし）']));
  out.push('');
  out.push('※期限は購入日から数えた目安日数で、実際の賞味期限ではない。「警告しない」設定の品目（調味料など長期保存品）は期限判定の対象外。×2 などは同じ品目の個数で、期限は一番古い1個で判定している。');
  return out.join('\n');
}
