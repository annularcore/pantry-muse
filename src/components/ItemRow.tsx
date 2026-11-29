import { useState } from 'react';
import type { Item, ItemWarn, Section } from '../types';
import { today } from '../defaults';
import { daysSince, ageLabel } from '../date';
import Toggle from './Toggle';
import LotButtons, { LotBadge, NoWarnBadge } from './LotButtons';
import { isWarn, WARN_PRESETS, warnLabel } from '../warn';

interface ItemRowProps {
  item: Item;
  section: Section;
  editMode: boolean;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  onSetAddedAt: (id: string, date: string) => void;
  onToggleKind: (id: string) => void;
  onRename: (id: string, name: string) => void;
  allSections: Section[];
  onMove: (id: string, sectionId: string) => void;
  onSetWarn: (id: string, w: ItemWarn | undefined) => void;
  onBuyMore: (id: string) => void;
  onUseOne: (id: string) => void;
}

export default function ItemRow({ item, section, editMode, onToggle, onRemove, onSetAddedAt, onToggleKind, onRename, allSections, onMove, onSetWarn, onBuyMore, onUseOne }: ItemRowProps) {
  const [editingDate, setEditingDate] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(item.name);

  // 名前編集UIは `editMode && editingName` の条件で表示するため、
  // 編集モードを抜ければ自動的に閉じる（effectでの強制クローズは不要）

  const commitName = () => {
    const n = nameInput.trim();
    if (n && n !== item.name) onRename(item.id, n);
    else setNameInput(item.name);
    setEditingName(false);
  };

  const present = item.staple ? item.on : true;
  const days = daysSince(item.addedAt);
  const warn = isWarn(item, section);

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '11px 0', borderBottom: '1px solid var(--line)',
      minHeight: 44,
    }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {/* 名前（編集モードでタップするとインライン編集） */}
      {editMode && editingName ? (
        <input
          value={nameInput}
          autoFocus
          onChange={(e) => setNameInput(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitName();
            if (e.key === 'Escape') { setNameInput(item.name); setEditingName(false); }
          }}
          style={{
            flex: 1, fontSize: 15, color: 'var(--ink)',
            background: 'transparent', outline: 'none',
            border: 'none', borderBottom: '1px solid var(--sage)',
            padding: '2px 2px',
          }}
        />
      ) : (
        <span
          style={{
            flex: 1, fontSize: 15, opacity: present ? 1 : 0.38, lineHeight: 1.3,
            cursor: editMode ? 'text' : 'default',
            borderBottom: editMode ? '1px dotted var(--line)' : 'none',
          }}
          onClick={editMode ? () => { setEditingName(true); setNameInput(item.name); } : undefined}
        >
          {item.name}
          <LotBadge item={item} />
          <NoWarnBadge item={item} />
        </span>
      )}

      {/* 区分の移動（編集モード時のみ） */}
      {editMode && (
        <select
          value={item.sectionId}
          onChange={(e) => onMove(item.id, e.target.value)}
          title="区分を移動"
          style={{
            fontSize: 11, color: 'var(--sub)', background: 'var(--bone)',
            border: '1px solid var(--line)', borderRadius: 2,
            padding: '4px 2px', alignSelf: 'flex-start', maxWidth: '100%', minHeight: 30,
          }}
        >
          {allSections.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      )}

      {/* 品目ごとの警告（編集モード時のみ）。プリセット以外の値が入っていても消さずに表示する */}
      {editMode && (
        <select
          value={item.warnDays === undefined ? '' : String(item.warnDays)}
          onChange={(e) => {
            const v = e.target.value;
            onSetWarn(item.id, v === '' ? undefined : v === 'none' ? 'none' : Number(v));
          }}
          title="この品目の警告"
          style={{
            fontSize: 11, color: item.warnDays === undefined ? 'var(--sub)' : 'var(--ink)',
            background: 'var(--bone)',
            border: '1px solid var(--line)', borderRadius: 2,
            padding: '4px 2px', alignSelf: 'flex-start', maxWidth: '100%', minHeight: 30,
          }}
        >
          <option value="">警告：{warnLabel(undefined, section)}</option>
          {typeof item.warnDays === 'number' && !WARN_PRESETS.some((p) => p.value === item.warnDays) && (
            <option value={String(item.warnDays)}>警告：{item.warnDays}日</option>
          )}
          {WARN_PRESETS.map((p) => (
            <option key={String(p.value)} value={String(p.value)}>警告：{p.label}</option>
          ))}
        </select>
      )}

      </div>

      {/* 経過表示 / 日付入力（常時タップ可） */}
      {editingDate ? (
        <input
          type="date"
          value={item.addedAt}
          max={today()}
          autoFocus
          onChange={(e) => onSetAddedAt(item.id, e.target.value)}
          onBlur={() => setEditingDate(false)}
          style={{
            fontSize: 12, color: 'var(--ink)', background: 'var(--bone)',
            border: '1px solid var(--sage)', borderRadius: 2,
            padding: '4px 6px', outline: 'none', flexShrink: 0,
          }}
        />
      ) : (
        <button
          onClick={() => setEditingDate(true)}
          title="登録日を編集"
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            fontSize: 11.5, whiteSpace: 'nowrap', flexShrink: 0,
            color: warn ? 'var(--warn)' : 'var(--sub)',
            fontWeight: warn ? 600 : 400,
            borderBottom: '1px dotted var(--line)',
            padding: '4px 2px',
            minHeight: 44, display: 'flex', alignItems: 'center',
          }}
        >
          {present ? `${warn ? '⚠ ' : ''}${ageLabel(days)}` : '—'}
        </button>
      )}

      {/* 使い切り／買い足し（通常モードのみ） */}
      {!editMode && <LotButtons item={item} onBuyMore={onBuyMore} onUseOne={onUseOne} />}

      {/* 定⇄臨（編集モード時のみ） */}
      {editMode && (
        <button
          onClick={() => onToggleKind(item.id)}
          title={item.staple ? '臨時に変更' : '定番に変更'}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            fontSize: 11, color: 'var(--sub)', flexShrink: 0,
            padding: '0 4px', minWidth: 44, minHeight: 44,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          ⇄
        </button>
      )}

      {/* 削除（臨時は常時・定番は編集モード時のみ） */}
      {(editMode || !item.staple) && (
        <button
          onClick={() => onRemove(item.id)}
          title="削除"
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            fontSize: 18, color: 'var(--warn)', flexShrink: 0,
            padding: '0 4px', minWidth: 44, minHeight: 44,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          ×
        </button>
      )}

      {/* トグル（定番のみ） */}
      {item.staple && (
        <Toggle on={item.on} low={item.low} onClick={() => onToggle(item.id)} />
      )}
    </div>
  );
}
