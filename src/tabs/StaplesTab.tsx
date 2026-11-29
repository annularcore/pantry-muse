import { useState } from 'react';
import type { Item, Section } from '../types';
import { daysSince, ageLabel } from '../date';
import Toggle from '../components/Toggle';
import LotButtons, { LotBadge, NoWarnBadge } from '../components/LotButtons';
import { isWarn } from '../warn';

interface StaplesTabProps {
  sections: Section[];
  items: Item[];
  onToggleItem: (id: string) => void;
  onBuyMore: (id: string) => void;
  onUseOne: (id: string) => void;
}

interface LotHandlers {
  onBuyMore: (id: string) => void;
  onUseOne: (id: string) => void;
}

function StapleRow({ item, section, onToggle, lot }: { item: Item; section: Section | undefined; onToggle: (id: string) => void; lot: LotHandlers }) {
  const days = daysSince(item.addedAt);
  const warn = section !== undefined && isWarn(item, section);
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '11px 0', borderBottom: '1px solid var(--line)',
      minHeight: 44,
    }}>
      <span style={{ flex: 1, fontSize: 15, opacity: item.on ? 1 : 0.38 }}>
        {item.name}
        <LotBadge item={item} />
        <NoWarnBadge item={item} />
      </span>
      <span style={{
        fontSize: 11.5, color: warn ? 'var(--warn)' : 'var(--sub)',
        fontWeight: warn ? 600 : 400, flexShrink: 0,
      }}>
        {item.on
          ? `${warn ? '⚠ ' : ''}${ageLabel(days)}${item.low ? ' · 残りわずか' : ''}`
          : '—'}
      </span>
      <LotButtons item={item} onBuyMore={lot.onBuyMore} onUseOne={lot.onUseOne} />
      <Toggle on={item.on} low={item.low} onClick={() => onToggle(item.id)} />
    </div>
  );
}

export default function StaplesTab({ sections, items, onToggleItem, onBuyMore, onUseOne }: StaplesTabProps) {
  const lot: LotHandlers = { onBuyMore, onUseOne };
  const staples = items.filter((x) => x.staple);
  const prepIds = new Set(sections.filter((s) => s.kind === 'prep').map((s) => s.id));
  const byName = (a: Item, b: Item) => a.name.localeCompare(b.name, 'ja');
  // 切れた(!on) または 残りわずか(on && low)
  const short = staples.filter((x) => !x.on || x.low);
  // 買うもの → 要購入 / 作り置き → そろそろ作る（買い物リストには出さない）
  const needed = short.filter((x) => !prepIds.has(x.sectionId)).sort(byName);
  const toCook = short.filter((x) => prepIds.has(x.sectionId)).sort(byName);
  // 在庫あり: on && !low のみ
  const inStock = staples.filter((x) => x.on && !x.low);

  // 区分ごとにまとめる（区分の並び順に従う）
  const groupBySection = (list: Item[], sort: (a: Item, b: Item) => number) =>
    sections.map((sec) => ({
      section: sec,
      items: list.filter((x) => x.sectionId === sec.id).sort(sort),
    })).filter((g) => g.items.length > 0);

  const neededBySection = groupBySection(needed, byName);
  const inStockBySection = groupBySection(inStock, (a, b) => a.createdAt - b.createdAt);

  return (
    <div style={{ padding: '0 20px 16px' }}>
      <Group
        id="needed" title="要購入" count={needed.length}
        empty="切らしている定番はありません"
      >
        {neededBySection.map(({ section, items: secItems }) => (
          <SubGroup key={section.id} name={section.name}>
            {secItems.map((it) => (
              <StapleRow key={it.id} item={it} section={section} onToggle={onToggleItem} lot={lot} />
            ))}
          </SubGroup>
        ))}
      </Group>

      {toCook.length > 0 && (
        <Group id="tocook" title="そろそろ作る" count={toCook.length} accent>
          <div style={{ paddingLeft: INDENT }}>
          {toCook.map((it) => (
            <StapleRow
              key={it.id}
              item={it}
              section={sections.find((s) => s.id === it.sectionId)}
              onToggle={onToggleItem}
              lot={lot}
            />
          ))}
          </div>
        </Group>
      )}

      <Group
        id="instock" title="在庫あり" count={inStock.length}
        empty="定番が登録されていません" defaultOpen={false}
      >
        {inStockBySection.map(({ section, items: secItems }) => (
          <SubGroup key={section.id} name={section.name}>
            {secItems.map((it) => (
              <StapleRow key={it.id} item={it} section={section} onToggle={onToggleItem} lot={lot} />
            ))}
          </SubGroup>
        ))}
      </Group>
    </div>
  );
}

// 区分名の下の品目を一段下げる幅
const INDENT = 14;

// 開閉状態は端末ごとに覚えておく（使えない環境では毎回初期値）
function loadOpen(id: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(`staples-open-${id}`);
    return v === null ? fallback : v === '1';
  } catch { return fallback; }
}
function saveOpen(id: string, open: boolean) {
  try { localStorage.setItem(`staples-open-${id}`, open ? '1' : '0'); } catch { /* noop */ }
}

function Group({ id, title, count, empty, accent = false, defaultOpen = true, children }: {
  id: string; title: string; count: number; empty?: string;
  accent?: boolean; defaultOpen?: boolean; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(() => loadOpen(id, defaultOpen));
  const toggle = () => { setOpen((v) => { saveOpen(id, !v); return !v; }); };
  const color = accent ? 'var(--clay)' : 'var(--ink)';
  return (
    <section style={{ marginTop: 22 }}>
      <button
        onClick={toggle}
        aria-expanded={open}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: 8,
          background: 'none', border: 'none', cursor: 'pointer',
          borderBottom: `1.5px solid ${color}`, padding: '10px 0 8px',
          color, fontFamily: 'inherit', minHeight: 44, textAlign: 'left',
        }}
      >
        <span style={{
          fontSize: 10, color: 'var(--sub)', display: 'inline-block',
          transform: open ? 'rotate(90deg)' : 'rotate(0deg)', transition: 'transform .2s',
        }}>▶</span>
        <span style={{ fontSize: 16, letterSpacing: '.12em', flex: 1 }}>{title}</span>
        <span style={{ fontSize: 12, color: 'var(--sub)' }}>{count}品</span>
      </button>
      {open && (count === 0 && empty
        ? <p style={{ fontSize: 13, color: 'var(--sub)', padding: '12px 0' }}>{empty}</p>
        : <div>{children}</div>)}
    </section>
  );
}

function SubGroup({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 4 }}>
      <div style={{
        fontSize: 11.5, color: 'var(--sub)', letterSpacing: '.08em',
        padding: '12px 0 2px',
      }}>
        {name}
      </div>
      <div style={{ paddingLeft: INDENT }}>{children}</div>
    </div>
  );
}
