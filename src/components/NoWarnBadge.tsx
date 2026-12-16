import type { Item } from '../types';

/** 「警告しない」品目の印。黙って期限切れにならないよう、設定が見える形にしておく */
export default function NoWarnBadge({ item }: { item: Item }) {
  if (item.warnDays !== 'none') return null;
  return (
    <span style={{
      fontSize: 10.5, color: 'var(--sub)', marginLeft: 6, whiteSpace: 'nowrap',
      border: '1px solid var(--line)', borderRadius: 2, padding: '0 4px',
    }}>警告なし</span>
  );
}
