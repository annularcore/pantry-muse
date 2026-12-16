import type { Item } from '../types';
import WarnBadge from './WarnBadge';

/**
 * 行の品目名表示（名前＋カスタム警告バッジ）。
 * 在庫タブ・定番タブの行で共通に使い、見た目を一か所にそろえる。
 * dimmed=true で在庫なしの品目を薄く表示する。
 */
export default function ItemName({ item, dimmed = false }: { item: Item; dimmed?: boolean }) {
  return (
    <span style={{ flex: 1, minWidth: 0, fontSize: 15, opacity: dimmed ? 0.38 : 1, lineHeight: 1.3 }}>
      {item.name}
      <WarnBadge item={item} />
    </span>
  );
}
