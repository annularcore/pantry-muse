// 日付関連の共通ヘルパー

/** YYYY-MM-DD から今日までの経過日数 */
export function daysSince(dateStr: string): number {
  const d = new Date(dateStr + 'T00:00:00');
  return Math.floor((Date.now() - d.getTime()) / 86400000);
}

/** 経過日数を「今日 / N日前 / Nヶ月前 / N年以上前」表記に */
export function ageLabel(days: number): string {
  if (days <= 0) return '今日';
  if (days < 30) return `${days}日前`;
  if (days < 365) return `${Math.floor(days / 30)}ヶ月前`;
  return `${Math.floor(days / 365)}年以上前`;
}
