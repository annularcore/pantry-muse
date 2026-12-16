import type { Item } from '../types';

/**
 * 期限警告をデフォルト（区分の日数）から変えた品目の印。
 * パネルを開かなくても、一覧でカスタム設定済みの品目を見分けられるようにする。
 * warnDays が未設定（区分に従う）の品目には何も出さない。
 */
export default function WarnBadge({ item }: { item: Item }) {
  if (item.warnDays === undefined) return null;
  const label = item.warnDays === 'none' ? '警告なし' : `警告${item.warnDays}日`;
  return (
    <span style={{
      fontSize: 10.5, color: 'var(--sub)', marginLeft: 6, whiteSpace: 'nowrap',
      border: '1px solid var(--line)', borderRadius: 2, padding: '0 4px',
    }}>{label}</span>
  );
}
