import { useState, useEffect, useCallback, useRef } from 'react';
import type { AppState, Item, ItemWarn, Recipe, Section, TabId } from './types';
import { loadState, saveState } from './db';
import { today, newItem } from './defaults';
import { addLot, consumeLot, setOldestLotDate } from './lots';
import PantryTab from './tabs/PantryTab';
import StaplesTab from './tabs/StaplesTab';
import SettingsTab from './tabs/SettingsTab';
import RecipesTab from './tabs/RecipesTab';

type UndoAction =
  | { type: 'restore'; item: Item; message: string } // 変更前の品目をそのまま戻す
  | { type: 'remove'; item: Item };

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [tab, setTab] = useState<TabId>('pantry');
  const [editMode, setEditMode] = useState(false);
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleUndo = (action: UndoAction) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoAction(action);
    undoTimerRef.current = setTimeout(() => setUndoAction(null), 5000);
  };

  const performUndo = () => {
    if (!undoAction) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    if (undoAction.type === 'restore') {
      const prev = undoAction.item;
      update((s) => ({ ...s, items: s.items.map((x) => (x.id === prev.id ? prev : x)) }));
    } else {
      update((s) => ({ ...s, items: [...s.items, undoAction.item] }));
    }
    setUndoAction(null);
  };

  useEffect(() => {
    loadState().then(setState);
  }, []);

  const update = useCallback((updater: (prev: AppState) => AppState) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      saveState(next).catch(console.error);
      return next;
    });
  }, []);

  if (!state) {
    return (
      <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--sub)' }}>
        読み込み中…
      </div>
    );
  }

  // ── セクション操作 ──
  const toggleCollapse = (id: string) =>
    update((s) => ({ ...s, sections: s.sections.map((x) => x.id === id ? { ...x, collapsed: !x.collapsed } : x) }));

  const updateWarnDays = (id: string, days: number) =>
    update((s) => ({ ...s, sections: s.sections.map((x) => x.id === id ? { ...x, warnDays: days } : x) }));

  const removeSection = (id: string) =>
    update((s) => ({ ...s, sections: s.sections.filter((x) => x.id !== id) }));

  const addSection = (name: string) => {
    if (!name) return;
    const sec: Section = { id: 'sec-' + Date.now(), name, warnDays: 30, collapsed: false, kind: 'stock' };
    update((s) => ({ ...s, sections: [...s.sections, sec] }));
  };

  const renameSection = (id: string, name: string) => {
    if (!name.trim()) return;
    update((s) => ({ ...s, sections: s.sections.map((x) => x.id === id ? { ...x, name: name.trim() } : x) }));
  };

  const moveSection = (id: string, dir: 'up' | 'down') => {
    update((s) => {
      const idx = s.sections.findIndex((x) => x.id === id);
      if (idx < 0) return s;
      const target = dir === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= s.sections.length) return s;
      const next = [...s.sections];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...s, sections: next };
    });
  };

  const toggleSectionKind = (id: string) =>
    update((s) => ({
      ...s,
      sections: s.sections.map((x) => x.id === id ? { ...x, kind: x.kind === 'prep' ? 'stock' : 'prep' } : x),
    }));

  const expandAll = () =>
    update((s) => ({ ...s, sections: s.sections.map((x) => ({ ...x, collapsed: false })) }));

  const collapseAll = () =>
    update((s) => ({ ...s, sections: s.sections.map((x) => ({ ...x, collapsed: true })) }));

  // ── アイテム操作 ──
  const addItem = (sectionId: string, name: string, staple: boolean) => {
    if (!name.trim()) return;
    update((s) => ({ ...s, items: [...s.items, newItem(name.trim(), sectionId, staple)] }));
  };

  // 3段階サイクル: あり → 残りわずか → 切れた → あり
  const toggleItem = (id: string) => {
    const item = state.items.find((x) => x.id === id);
    if (!item || !item.staple) return;

    // 残りわずか→切れた のとき取り消しトーストを表示（誤タップ対策）
    if (item.on && item.low) {
      scheduleUndo({ type: 'restore', item, message: '在庫切れにしました' });
    } else {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      setUndoAction(null);
    }

    update((s) => ({
      ...s,
      items: s.items.map((x) => {
        if (x.id !== id) return x;
        if (x.on && !x.low) return { ...x, low: true };            // あり→残りわずか
        if (x.on && x.low)  return { ...x, on: false, low: false, lots: [] }; // 残りわずか→切れた
        return { ...x, on: true, low: false, addedAt: today(), lots: [today()] }; // 切れた→あり
      }),
    }));
  };

  const removeItem = (id: string) => {
    const item = state.items.find((x) => x.id === id);
    if (!item) return;
    scheduleUndo({ type: 'remove', item });
    update((s) => ({ ...s, items: s.items.filter((x) => x.id !== id) }));
  };

  const setAddedAt = (id: string, date: string) =>
    update((s) => ({ ...s, items: s.items.map((x) => x.id === id ? setOldestLotDate(x, date) : x) }));

  // 買い足し：購入日つきの在庫を1つ足す
  const buyMore = (id: string) =>
    update((s) => ({ ...s, items: s.items.map((x) => x.id === id ? addLot(x) : x) }));

  // 1つ使い切った：一番古い在庫を消す
  const useOne = (id: string) => {
    const item = state.items.find((x) => x.id === id);
    if (!item) return;
    const next = consumeLot(item);
    if (next === null) {
      scheduleUndo({ type: 'remove', item });
      update((s) => ({ ...s, items: s.items.filter((x) => x.id !== id) }));
      return;
    }
    scheduleUndo({ type: 'restore', item, message: `「${item.name}」を1つ使い切りました` });
    update((s) => ({ ...s, items: s.items.map((x) => x.id === id ? next : x) }));
  };

  const toggleKind = (id: string) =>
    update((s) => ({
      ...s,
      items: s.items.map((x) => {
        if (x.id !== id) return x;
        if (x.staple) return { ...x, staple: false };
        return { ...x, staple: true, on: true, low: false, lots: x.lots.length ? x.lots : [today()] };
      }),
    }));

  const moveItem = (id: string, sectionId: string) =>
    update((s) => ({ ...s, items: s.items.map((x) => x.id === id ? { ...x, sectionId } : x) }));

  // 品目ごとの警告設定。undefined で区分に従う状態に戻す
  const setItemWarn = (id: string, w: ItemWarn | undefined) =>
    update((s) => ({
      ...s,
      items: s.items.map((x) => {
        if (x.id !== id) return x;
        const { warnDays: _old, ...rest } = x;
        return w === undefined ? rest : { ...rest, warnDays: w };
      }),
    }));

  const renameItem = (id: string, name: string) => {
    if (!name.trim()) return;
    update((s) => ({ ...s, items: s.items.map((x) => x.id === id ? { ...x, name: name.trim() } : x) }));
  };

  // ── レシピ ──
  const saveRecipe = (r: Recipe) =>
    update((s) => ({
      ...s,
      recipes: s.recipes.some((x) => x.id === r.id)
        ? s.recipes.map((x) => (x.id === r.id ? r : x))
        : [...s.recipes, r],
    }));

  const removeRecipe = (id: string) =>
    update((s) => ({ ...s, recipes: s.recipes.filter((x) => x.id !== id) }));

  // ── その他 ──
  const updateMoodOptions = (opts: string[]) =>
    update((s) => ({ ...s, moodOptions: opts }));

  const updateSettings = (settings: AppState['settings']) =>
    update((s) => ({ ...s, settings }));

  const importState = (imported: AppState) => {
    update(() => imported);
    setTab('pantry');
    setEditMode(false);
  };

  const switchTab = (id: TabId) => {
    setTab(id);
    if (id !== 'pantry') setEditMode(false);
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: 'pantry',   label: '在庫' },
    { id: 'staples',  label: '定番' },
    { id: 'recipes',  label: 'レシピ' },
    { id: 'settings', label: '設定' },
  ];

  return (
    <div style={{
      height: '100%', display: 'flex', flexDirection: 'column',
      maxWidth: 600, margin: '0 auto',
    }}>
      {/* 固定ヘッダー */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 20,
        background: 'var(--bone)', borderBottom: '1px solid var(--line)',
        padding: '0 20px',
        height: 'var(--header-h)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <h1 style={{ fontSize: 22, fontWeight: 500, letterSpacing: '.06em' }}>
          Pantry Muse
        </h1>
        {tab === 'pantry' && (
          <button
            onClick={() => setEditMode((v) => !v)}
            style={{
              background: 'none', border: 'none', color: 'var(--sage)', cursor: 'pointer',
              fontSize: 13, textDecoration: 'underline', textUnderlineOffset: 3,
              padding: '4px 0', minHeight: 44,
            }}
          >
            {editMode ? '完了' : '編集'}
          </button>
        )}
      </header>

      {/* タブコンテンツ（スクロール領域） */}
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 'var(--tab-h)' }}>
        {tab === 'pantry' && (
          <PantryTab
            sections={state.sections}
            items={state.items}
            moodOptions={state.moodOptions}
            settings={state.settings}
            editMode={editMode}
            onToggleCollapse={toggleCollapse}
            onUpdateWarnDays={updateWarnDays}
            onRemoveSection={removeSection}
            onAddSection={addSection}
            onAddItem={addItem}
            onToggleItem={toggleItem}
            onRemoveItem={removeItem}
            onSetAddedAt={setAddedAt}
            onToggleKind={toggleKind}
            onRenameItem={renameItem}
            onBuyMore={buyMore}
            onUseOne={useOne}
            onMoveItem={moveItem}
            onSetItemWarn={setItemWarn}
            onToggleSectionKind={toggleSectionKind}
            onUpdateMoodOptions={updateMoodOptions}
            onRenameSection={renameSection}
            onMoveSection={moveSection}
            onExpandAll={expandAll}
            onCollapseAll={collapseAll}
          />
        )}
        {tab === 'staples' && (
          <StaplesTab
            sections={state.sections}
            items={state.items}
            onToggleItem={toggleItem}
            onBuyMore={buyMore}
            onUseOne={useOne}
          />
        )}
        {tab === 'recipes' && (
          <RecipesTab recipes={state.recipes} onSave={saveRecipe} onRemove={removeRecipe} />
        )}
        {tab === 'settings' && (
          <SettingsTab
            settings={state.settings}
            state={state}
            onUpdateSettings={updateSettings}
            onImport={importState}
          />
        )}
      </div>

      {/* アンドゥトースト */}
      {undoAction && (
        <div style={{
          position: 'fixed', bottom: 'calc(var(--tab-h) + 12px)',
          left: '50%', transform: 'translateX(-50%)',
          background: 'var(--ink)', color: 'var(--bone)',
          borderRadius: 4, padding: '10px 14px',
          display: 'flex', alignItems: 'center', gap: 12,
          fontSize: 13, zIndex: 50,
          boxShadow: '0 2px 12px rgba(0,0,0,.25)',
          whiteSpace: 'nowrap', minWidth: 280,
        }}>
          <button
            onClick={() => { if (undoTimerRef.current) clearTimeout(undoTimerRef.current); setUndoAction(null); }}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'rgba(255,255,255,.45)', fontSize: 16, padding: '0 2px',
              lineHeight: 1, flexShrink: 0,
            }}
          >×</button>
          <span style={{ flex: 1 }}>
            {undoAction.type === 'restore' ? undoAction.message : `「${undoAction.item.name}」を削除しました`}
          </span>
          <button
            onClick={performUndo}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--clay)', fontSize: 13, fontWeight: 700, padding: '0 2px',
              flexShrink: 0,
            }}
          >
            元に戻す
          </button>
        </div>
      )}

      {/* ボトムタブバー */}
      <nav style={{
        position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 20,
        height: 'var(--tab-h)',
        background: 'var(--bone)', borderTop: '1px solid var(--line)',
        display: 'flex',
        maxWidth: 600, margin: '0 auto',
      }}>
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            onClick={() => switchTab(id)}
            style={{
              flex: 1, border: 'none', background: 'none', cursor: 'pointer',
              fontSize: 12, letterSpacing: '.08em',
              color: tab === id ? 'var(--ink)' : 'var(--sub)',
              borderTop: `2px solid ${tab === id ? 'var(--ink)' : 'transparent'}`,
              transition: 'color .15s, border-color .15s',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
