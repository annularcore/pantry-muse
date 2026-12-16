import { useState } from 'react';
import type { Item, ItemWarn, Section } from '../types';
import { today } from '../defaults';
import { daysSince, ageLabel } from '../date';
import Toggle from './Toggle';
import NoWarnBadge from './NoWarnBadge';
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
}

export default function ItemRow({ item, section, editMode, onToggle, onRemove, onSetAddedAt, onToggleKind, onRename, allSections, onMove, onSetWarn }: ItemRowProps) {
  const [editingDate, setEditingDate] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [nameInput, setNameInput] = useState(item.name);

  const commitName = () => {
    const n = nameInput.trim();
    if (n && n !== item.name) onRename(item.id, n);
    else setNameInput(item.name);
  };

  const present = item.staple ? item.on : true;
  const days = daysSince(item.addedAt);
  const warn = isWarn(item, section);

  // ── 編集モード：見出し行（名前）＋タップで開く設定パネル ──
  if (editMode) {
    return (
      <div style={{ borderBottom: '1px solid var(--line)' }}>
        <button
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: 8,
            background: 'none', border: 'none', cursor: 'pointer',
            padding: '11px 0', minHeight: 44, textAlign: 'left',
            color: 'var(--ink)', fontFamily: 'inherit',
          }}
        >
          <span style={{ flex: 1, fontSize: 15 }}>
            {item.name}
            <NoWarnBadge item={item} />
            {!item.staple && <span style={{ fontSize: 11, color: 'var(--sub)', marginLeft: 6 }}>臨時</span>}
          </span>
          <span style={{
            fontSize: 10, color: 'var(--sub)', flexShrink: 0,
            transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)', transition: 'transform .2s',
          }}>▶</span>
        </button>

        {expanded && (
          <div style={{
            margin: '0 0 12px 2px', padding: '4px 0 2px 12px',
            borderLeft: '2px solid var(--line)',
            display: 'flex', flexDirection: 'column', gap: 10,
          }}>
            <Field label="名前">
              <input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onBlur={commitName}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                style={panelInput}
              />
            </Field>

            <Field label="区分">
              <select value={item.sectionId} onChange={(e) => onMove(item.id, e.target.value)} style={panelInput}>
                {allSections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>

            <Field label="警告">
              <select
                value={item.warnDays === undefined ? '' : String(item.warnDays)}
                onChange={(e) => {
                  const v = e.target.value;
                  onSetWarn(item.id, v === '' ? undefined : v === 'none' ? 'none' : Number(v));
                }}
                style={panelInput}
              >
                <option value="">{warnLabel(undefined, section)}</option>
                {typeof item.warnDays === 'number' && !WARN_PRESETS.some((p) => p.value === item.warnDays) && (
                  <option value={String(item.warnDays)}>{item.warnDays}日</option>
                )}
                {WARN_PRESETS.map((p) => <option key={String(p.value)} value={String(p.value)}>{p.label}</option>)}
              </select>
            </Field>

            <Field label="種別">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 13.5, color: 'var(--ink)' }}>{item.staple ? '定番' : '臨時'}</span>
                <button onClick={() => onToggleKind(item.id)} style={smallOutline}>
                  {item.staple ? '臨時にする' : '定番にする'}
                </button>
              </div>
            </Field>

            <Field label="登録日">
              <input
                type="date"
                value={item.addedAt}
                max={today()}
                onChange={(e) => onSetAddedAt(item.id, e.target.value)}
                style={panelInput}
              />
            </Field>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
              <button
                onClick={() => onRemove(item.id)}
                style={{ ...smallOutline, color: 'var(--warn)', borderColor: 'var(--warn)' }}
              >
                この品目を削除
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── 通常モード：名前・経過・（臨時のみ×）・トグル ──
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '11px 0', borderBottom: '1px solid var(--line)',
      minHeight: 44,
    }}>
      <span style={{ flex: 1, minWidth: 0, fontSize: 15, opacity: present ? 1 : 0.38, lineHeight: 1.3 }}>
        {item.name}
        <NoWarnBadge item={item} />
      </span>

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

      {/* 臨時は常時その場で削除できる（編集モードに入らなくてよい） */}
      {!item.staple && (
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

      {item.staple && (
        <Toggle on={item.on} low={item.low} onClick={() => onToggle(item.id)} />
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ fontSize: 11.5, color: 'var(--sub)', width: 48, flexShrink: 0, letterSpacing: '.04em' }}>
        {label}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}

const panelInput: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', fontSize: 14, color: 'var(--ink)',
  background: 'var(--bone)', border: '1px solid var(--line)', borderRadius: 2,
  padding: '7px 8px', outline: 'none', minHeight: 36, fontFamily: 'inherit',
};

const smallOutline: React.CSSProperties = {
  background: 'none', border: '1px solid var(--line)', color: 'var(--sub)',
  borderRadius: 2, padding: '6px 12px', fontSize: 12.5, cursor: 'pointer',
  minHeight: 36, flexShrink: 0, fontFamily: 'inherit',
};
