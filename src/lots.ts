// 同じ品目を買った日ごとに分けて持つ「ロット」の操作。
// lots は購入日（YYYY-MM-DD）の昇順リスト。addedAt は常に一番古いロットの日付に合わせる。
// 警告判定は従来どおり addedAt を見るので、古い在庫の期限を見落とさない。

import type { Item } from './types';
import { today } from './defaults';

function sortDates(dates: string[]): string[] {
  return [...dates].sort();
}

/** lots を設定し、addedAt と在庫状態をそろえる */
export function withLots(item: Item, lots: string[]): Item {
  const sorted = sortDates(lots);
  return {
    ...item,
    lots: sorted,
    addedAt: sorted[0] ?? item.addedAt,
    on: item.staple ? sorted.length > 0 : item.on,
  };
}

/** 在庫の個数（定番で切らしていれば0） */
export function lotCount(item: Item): number {
  if (item.staple && !item.on) return 0;
  return Math.max(item.lots.length, 1);
}

/** 買い足し：今日の日付のロットを1つ足す。残りわずかの印は外す */
export function addLot(item: Item, date = today()): Item {
  const base = item.staple && !item.on ? [] : item.lots;
  return { ...withLots({ ...item, on: true }, [...base, date]), low: false };
}

/**
 * 1つ使い切った：一番古いロットを消す。
 * 戻り値が null のときは、臨時品目を使い切った（品目ごと消す）ことを表す。
 */
export function consumeLot(item: Item): Item | null {
  const rest = item.lots.slice(1);
  if (rest.length === 0) {
    if (!item.staple) return null;
    return { ...item, lots: [], on: false, low: false };
  }
  return { ...withLots(item, rest), low: false };
}

/** 一番古いロットの日付を書き換える（日付入力欄の編集用） */
export function setOldestLotDate(item: Item, date: string): Item {
  if (item.lots.length === 0) return { ...item, addedAt: date };
  return withLots(item, [date, ...item.lots.slice(1)]);
}
