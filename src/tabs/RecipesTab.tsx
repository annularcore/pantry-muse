import { useState } from 'react';
import type { Recipe } from '../types';

interface RecipesTabProps {
  recipes: Recipe[];
  onSave: (r: Recipe) => void;
  onRemove: (id: string) => void;
}

type View = { mode: 'list' } | { mode: 'read'; id: string } | { mode: 'edit'; id: string | null };

/** 題名が空なら本文の最初の行を題名にする */
function titleOf(title: string, body: string): string {
  const t = title.trim();
  if (t) return t;
  const first = body.split('\n').map((l) => l.trim()).find(Boolean) ?? '無題のレシピ';
  return first.length > 30 ? first.slice(0, 30) + '…' : first;
}

/** 本文の表示。改行はそのまま、**囲み** だけ太字にする */
function Body({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*\n]+\*\*)/g);
  return (
    <div style={{ whiteSpace: 'pre-wrap', fontSize: 14.5, lineHeight: 1.85, wordBreak: 'break-word' }}>
      {parts.map((p, i) =>
        /^\*\*[^*\n]+\*\*$/.test(p) ? <strong key={i}>{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>,
      )}
    </div>
  );
}

export default function RecipesTab({ recipes, onSave, onRemove }: RecipesTabProps) {
  const [view, setView] = useState<View>({ mode: 'list' });
  const [query, setQuery] = useState('');
  const [titleDraft, setTitleDraft] = useState('');
  const [bodyDraft, setBodyDraft] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const openEdit = (r: Recipe | null) => {
    setTitleDraft(r?.title ?? '');
    setBodyDraft(r?.body ?? '');
    setDeleteConfirm(false);
    setView({ mode: 'edit', id: r?.id ?? null });
  };

  const save = () => {
    if (view.mode !== 'edit' || !bodyDraft.trim()) return;
    const prev = recipes.find((r) => r.id === view.id);
    const now = Date.now();
    const r: Recipe = {
      id: prev?.id ?? 'rc-' + now.toString(36),
      title: titleOf(titleDraft, bodyDraft),
      body: bodyDraft,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    };
    onSave(r);
    setView({ mode: 'read', id: r.id });
  };

  // ── 編集 ──
  if (view.mode === 'edit') {
    const editing = recipes.find((r) => r.id === view.id);
    return (
      <div style={{ padding: '16px 20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <input
          value={titleDraft}
          onChange={(e) => setTitleDraft(e.target.value)}
          placeholder="題名（空なら本文の1行目）"
          style={{ ...fieldStyle, fontSize: 16 }}
        />
        <textarea
          value={bodyDraft}
          onChange={(e) => setBodyDraft(e.target.value)}
          placeholder="レシピの本文をそのまま貼り付け"
          style={{ ...fieldStyle, minHeight: '55vh', fontSize: 14, lineHeight: 1.7, resize: 'vertical' }}
        />
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button onClick={save} disabled={!bodyDraft.trim()} style={{ ...primaryBtn, opacity: bodyDraft.trim() ? 1 : 0.4 }}>保存</button>
          <button
            onClick={() => setView(editing ? { mode: 'read', id: editing.id } : { mode: 'list' })}
            style={linkBtn}
          >やめる</button>
          <span style={{ flex: 1 }} />
          {editing && (
            <button
              onClick={() => {
                if (!deleteConfirm) { setDeleteConfirm(true); return; }
                onRemove(editing.id);
                setView({ mode: 'list' });
              }}
              style={{ ...linkBtn, color: 'var(--warn)' }}
            >{deleteConfirm ? 'もう一度押すと削除' : '削除'}</button>
          )}
        </div>
      </div>
    );
  }

  // ── 閲覧（消えたレシピを開いていたら一覧を出す） ──
  const r = view.mode === 'read' ? recipes.find((x) => x.id === view.id) : undefined;
  if (r) {
    return (
      <div style={{ padding: '12px 20px 32px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <button onClick={() => setView({ mode: 'list' })} style={linkBtn}>← 一覧</button>
          <button onClick={() => openEdit(r)} style={linkBtn}>編集</button>
        </div>
        <h2 style={{ fontSize: 18, fontWeight: 500, lineHeight: 1.5, marginBottom: 14, paddingBottom: 10, borderBottom: '1px solid var(--ink)' }}>
          {r.title}
        </h2>
        <Body text={r.body} />
      </div>
    );
  }

  // ── 一覧 ──
  const q = query.trim();
  const shown = [...recipes]
    .filter((r) => !q || r.title.includes(q) || r.body.includes(q))
    .sort((a, b) => a.title.localeCompare(b.title, 'ja'));
  return (
    <div style={{ padding: '8px 20px 24px' }}>
      {recipes.length > 5 && (
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="題名・本文から探す"
          style={{ ...fieldStyle, margin: '8px 0 4px' }}
        />
      )}
      {shown.map((r) => (
        <button
          key={r.id}
          onClick={() => setView({ mode: 'read', id: r.id })}
          style={{
            display: 'block', width: '100%', textAlign: 'left',
            background: 'none', border: 'none', borderBottom: '1px solid var(--line)',
            padding: '14px 0', fontSize: 15, color: 'var(--ink)', cursor: 'pointer', minHeight: 44,
          }}
        >{r.title}</button>
      ))}
      {recipes.length === 0 && (
        <p style={{ fontSize: 13, color: 'var(--sub)', padding: '20px 0', lineHeight: 1.7 }}>
          まだレシピがありません。お気に入りのレシピを貼り付けて保存できます。
        </p>
      )}
      {recipes.length > 0 && shown.length === 0 && (
        <p style={{ fontSize: 13, color: 'var(--sub)', padding: '20px 0' }}>見つかりませんでした。</p>
      )}
      <button onClick={() => openEdit(null)} style={{ ...linkBtn, marginTop: 16 }}>＋ レシピを追加</button>
    </div>
  );
}

const fieldStyle: React.CSSProperties = {
  width: '100%', background: 'transparent', color: 'var(--ink)',
  border: '1px solid var(--line)', borderRadius: 2, padding: '10px 12px', outline: 'none',
};

const linkBtn: React.CSSProperties = {
  background: 'none', border: 'none', color: 'var(--sage)', cursor: 'pointer',
  fontSize: 13, textDecoration: 'underline', textUnderlineOffset: 3, padding: '4px 0', minHeight: 44,
};

const primaryBtn: React.CSSProperties = {
  background: 'var(--ink)', color: 'var(--bone)', border: 'none', borderRadius: 2,
  padding: '10px 22px', fontSize: 14, cursor: 'pointer', minHeight: 44,
};
