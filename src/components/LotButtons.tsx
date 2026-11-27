import type { Item } from '../types';
import { lotCount } from '../lots';

interface LotButtonsProps {
  item: Item;
  onBuyMore: (id: string) => void;
  onUseOne: (id: string) => void;
}

/** 名前の横に出す個数表示（2つ以上のときだけ） */
export function LotBadge({ item }: { item: Item }) {
  const n = lotCount(item);
  if (n < 2) return null;
  return (
    <span style={{
      fontSize: 11.5, color: 'var(--sage)', marginLeft: 6, whiteSpace: 'nowrap',
    }}>×{n}</span>
  );
}

/** 「−」1つ使い切った（2つ以上のとき）／「＋」買い足し */
export default function LotButtons({ item, onBuyMore, onUseOne }: LotButtonsProps) {
  const n = lotCount(item);
  return (
    <>
      {n >= 2 && (
        <button
          onClick={() => onUseOne(item.id)}
          title="1つ使い切った（古い方から減らす）"
          aria-label={`${item.name}を1つ使い切った`}
          style={lotBtn}
        >−</button>
      )}
      <button
        onClick={() => onBuyMore(item.id)}
        title="買い足した（今日の日付で1つ追加）"
        aria-label={`${item.name}を買い足した`}
        style={lotBtn}
      >＋</button>
    </>
  );
}

const lotBtn: React.CSSProperties = {
  background: 'none', border: '1px solid var(--line)', borderRadius: 2,
  color: 'var(--sub)', cursor: 'pointer', fontSize: 14, lineHeight: 1,
  width: 30, height: 30, padding: 0, flexShrink: 0,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
};
