// 期限警告の判定をここに集める。
// 品目ごとの warnDays があればそれを、なければ区分の warnDays を使う。
// 'none' は「警告しない」。設定し忘れた品目は区分の日数に従うので、警告が出る側に倒れる。

import type { Item, Section, ItemWarn } from './types';
import { daysSince } from './date';

/** 品目の編集で選べる日数。値は日数、'none' は警告しない */
export const WARN_PRESETS: { value: ItemWarn; label: string }[] = [
  { value: 3, label: '3日' },
  { value: 7, label: '7日' },
  { value: 14, label: '14日' },
  { value: 30, label: '30日' },
  { value: 180, label: '半年' },
  { value: 'none', label: '警告しない' },
];

function isPresent(it: Item): boolean {
  return it.staple ? it.on : true;
}

/** 実際に使う警告日数。null は警告しない */
export function effectiveWarnDays(it: Item, sec: Section | undefined): number | null {
  if (it.warnDays === 'none') return null;
  if (typeof it.warnDays === 'number') return it.warnDays;
  return sec?.warnDays ?? 30;
}

/** 経過日数 ÷ 警告日数。在庫がない品目・警告しない品目は -1 */
export function expiryRatio(it: Item, sec: Section | undefined): number {
  if (!isPresent(it)) return -1;
  const limit = effectiveWarnDays(it, sec);
  if (limit === null) return -1;
  return daysSince(it.addedAt) / limit;
}

export function isWarn(it: Item, sec: Section | undefined): boolean {
  return expiryRatio(it, sec) >= 1;
}

/** 編集欄の表示用ラベル */
export function warnLabel(w: ItemWarn | undefined, sec: Section | undefined): string {
  if (w === undefined) return `区分に従う（${sec?.warnDays ?? 30}日）`;
  if (w === 'none') return '警告しない';
  return WARN_PRESETS.find((p) => p.value === w)?.label ?? `${w}日`;
}
