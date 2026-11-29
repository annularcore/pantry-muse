import { useState } from 'react';
import type { Item, ItemWarn, Section, AppSettings, SuggestKind, TokenUsage } from '../types';
import { daysSince } from '../date';
import SectionBlock from '../components/SectionBlock';
import { lotCount } from '../lots';
import { expiryRatio } from '../warn';
import RecipeResult from '../components/RecipeResult';

interface PantryTabProps {
  sections: Section[];
  items: Item[];
  moodOptions: string[];
  settings: AppSettings;
  editMode: boolean;
  onToggleCollapse: (id: string) => void;
  onUpdateWarnDays: (id: string, days: number) => void;
  onRemoveSection: (id: string) => void;
  onAddSection: (name: string) => void;
  onAddItem: (sectionId: string, name: string, staple: boolean) => void;
  onToggleItem: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onSetAddedAt: (id: string, date: string) => void;
  onToggleKind: (id: string) => void;
  onRenameItem: (id: string, name: string) => void;
  onMoveItem: (id: string, sectionId: string) => void;
  onSetItemWarn: (id: string, w: ItemWarn | undefined) => void;
  onBuyMore: (id: string) => void;
  onUseOne: (id: string) => void;
  onToggleSectionKind: (id: string) => void;
  onUpdateMoodOptions: (opts: string[]) => void;
  onRenameSection: (id: string, name: string) => void;
  onMoveSection: (id: string, dir: 'up' | 'down') => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

function isPresent(it: Item): boolean {
  return it.staple ? it.on : true;
}

function sortItems(items: Item[]): Item[] {
  return [...items].sort((a, b) => {
    if (a.staple !== b.staple) return a.staple ? -1 : 1;
    return a.name.localeCompare(b.name, 'ja');
  });
}

export default function PantryTab({
  sections, items, moodOptions, settings, editMode,
  onToggleCollapse, onUpdateWarnDays, onRemoveSection, onAddSection,
  onAddItem, onToggleItem, onRemoveItem, onSetAddedAt, onToggleKind,
  onRenameItem, onBuyMore, onUseOne, onMoveItem, onSetItemWarn, onToggleSectionKind, onUpdateMoodOptions, onRenameSection, onMoveSection,
  onExpandAll, onCollapseAll,
}: PantryTabProps) {
  const [moods, setMoods] = useState<string[]>([]);
  const [moodFreeText, setMoodFreeText] = useState('');
  const [newMood, setNewMood] = useState('');
  const [newSection, setNewSection] = useState('');
  const [recipe, setRecipe] = useState('');
  const [recipeKind, setRecipeKind] = useState<SuggestKind | ''>('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [tokenUsage, setTokenUsage] = useState<TokenUsage | null>(null);
  const [promptText, setPromptText] = useState('');
  const [promptCopied, setPromptCopied] = useState(false);
  const [suggestMode, setSuggestMode] = useState<'api' | 'prompt'>('prompt');
  const [warningOpen, setWarningOpen] = useState(false);
  const [stockCopied, setStockCopied] = useState(false);

  // 在庫だけをテキストで書き出す（切らしている定番は含めない）
  const buildInventoryText = (): string => {
    const lines = sections
      .map((sec) => {
        const names = sortItems(items.filter((x) => x.sectionId === sec.id && isPresent(x)))
          .map((x) => {
            const n = lotCount(x);
            const count = n > 1 ? `×${n}` : '';
            return x.staple && x.low ? `${x.name}${count}（残りわずか）` : `${x.name}${count}`;
          });
        return names.length ? `【${sec.name}】${names.join('、')}` : null;
      })
      .filter(Boolean);
    const d = new Date();
    const date = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
    return `在庫一覧（${date}時点）\n` + (lines.join('\n') || '（在庫なし）');
  };

  const copyInventory = async () => {
    const text = buildInventoryText();
    let ok: boolean;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      // クリップボードAPIが使えない環境向けの予備手段
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      document.body.removeChild(ta);
    }
    if (ok) {
      setStockCopied(true);
      setTimeout(() => setStockCopied(false), 2000);
    }
  };

  const expiringItems = items
    .filter((x) => {
      const sec = sections.find((s) => s.id === x.sectionId);
      return expiryRatio(x, sec) >= 1;
    })
    .map((x) => {
      const sec = sections.find((s) => s.id === x.sectionId);
      return { ...x, ratio: expiryRatio(x, sec), sectionName: sec?.name ?? '' };
    })
    .sort((a, b) => b.ratio - a.ratio);
  const expiringCount = expiringItems.length;

  const toggleMood = (m: string) =>
    setMoods((p) => p.includes(m) ? p.filter((x) => x !== m) : [...p, m]);

  const addMood = () => {
    const n = newMood.trim();
    if (!n || moodOptions.includes(n)) return;
    onUpdateMoodOptions([...moodOptions, n]);
    setNewMood('');
  };

  const removeMood = (m: string) => {
    onUpdateMoodOptions(moodOptions.filter((x) => x !== m));
    setMoods((p) => p.filter((x) => x !== m));
  };

  const buildPrompt = (kind: SuggestKind): string => {
    const allMoods = [...moods, moodFreeText.trim()].filter(Boolean);

    // 在庫をセクション別に整形（空セクションは省く）
    const inventoryBlock = sections
      .map((sec) => {
        const names = items
          .filter((x) => x.sectionId === sec.id && isPresent(x))
          .map((x) => x.name);
        return names.length ? `【${sec.name}】${names.join('、')}` : null;
      })
      .filter(Boolean)
      .join('\n') || '（在庫なし）';

    let extra = '';
    if (kind === 'soon') {
      const priorityItems = items
        .filter(isPresent)
        .map((x) => ({ name: x.name, ratio: expiryRatio(x, sections.find((s) => s.id === x.sectionId)) }))
        .filter((x) => x.ratio >= 0.6)
        .sort((a, b) => b.ratio - a.ratio)
        .slice(0, 6)
        .map((x) => x.name);
      extra = priorityItems.length
        ? `\n\n特に優先して使い切るべき食材（追加から時間が経っている）: ${priorityItems.join('、')}\nこれらを取り入れた提案にすること。`
        : '\n\n（今のところ緊急に使うべき食材はありません。在庫から自由に提案してください。）';
    }
    return `この人物の味覚プロファイル（提案時に参考にすること）:
${settings.tasteProfile}

今ある食材・在庫（カテゴリ別）:
${inventoryBlock}

今の気分・状態: ${allMoods.join('、') || '（特になし）'}${extra}

上記の在庫のみを使って、この人物が「これなら食べられる」と感じる一品を1つ提案してください。
出力形式:
【料理名】
【提案理由】1〜2文
【材料】箇条書き
【手順】番号付き、各手順に実働時間の目安
【料理のアピールポイント】この料理の最大の魅力を1〜2文で
余計な前置きは不要。

【厳守事項】
- 在庫にない食材は使わないこと。ただし水・湯・氷、および加熱（火・電子レンジ等）は在庫になくても自由に使ってよい。
- 冒頭の味覚プロファイルにある「嫌うもの」「避けるべきもの」は必ず守ること。`;
  };

  const showPrompt = (kind: SuggestKind) => {
    setPromptText(buildPrompt(kind));
    setPromptCopied(false);
    setRecipe('');
    setErr('');
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 2000);
    } catch { /* フォールバック不要 */ }
  };

  const runSuggest = async (kind: SuggestKind) => {
    if (!settings.apiKey) {
      setErr('APIキーが設定されていません。設定タブから入力してください。');
      return;
    }
    setLoading(true);
    setErr('');
    setRecipe('');
    setTokenUsage(null);
    setPromptText('');
    setRecipeKind(kind);

    const prompt = buildPrompt(kind);

    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': settings.apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-6',
          max_tokens: 2000,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(`APIエラー: ${data.error?.message ?? res.status}`);
        return;
      }
      const text = (data.content as { type: string; text: string }[])
        .filter((x) => x.type === 'text').map((x) => x.text).join('\n');
      setRecipe(text || '提案を取得できませんでした。');
      if (data.usage) {
        setTokenUsage({ inputTokens: data.usage.input_tokens, outputTokens: data.usage.output_tokens });
      }
    } catch {
      setErr('通信に失敗しました。接続状況を確認してください。');
    } finally {
      setLoading(false);
    }
  };

  const handleSuggest = (kind: SuggestKind) => {
    if (suggestMode === 'api') runSuggest(kind);
    else showPrompt(kind);
  };

  return (
    <div style={{ paddingBottom: 16 }}>
      {/* 警告バナー */}
      {expiringCount > 0 && (
        <div style={{
          margin: '0 20px', border: '1px solid var(--warn)', borderRadius: 2,
          background: 'rgba(168,85,63,.05)',
        }}>
          <button
            onClick={() => setWarningOpen((v) => !v)}
            style={{
              width: '100%', background: 'none', border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '10px 14px', color: 'var(--warn)', fontSize: 13, textAlign: 'left',
            }}
          >
            <span>⚠ そろそろ使った方がよい食材</span>
            <span style={{
              flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6, marginLeft: 8,
            }}>
              <span>{expiringCount}品</span>
              <span style={{
                fontSize: 10,
                transform: warningOpen ? 'rotate(90deg)' : 'rotate(0deg)',
                transition: 'transform .2s',
              }}>▶</span>
            </span>
          </button>
          {warningOpen && (
            <div style={{ borderTop: '1px solid rgba(168,85,63,.2)', padding: '4px 0 8px' }}>
              {expiringItems.map((it) => (
                <div key={it.id} style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '6px 14px', fontSize: 13, color: 'var(--ink)',
                }}>
                  <span style={{ flex: 1 }}>{it.name}</span>
                  <span style={{ fontSize: 11, color: 'var(--sub)', flexShrink: 0 }}>{it.sectionName}</span>
                  <span style={{ fontSize: 11, color: 'var(--warn)', flexShrink: 0, fontWeight: 600 }}>
                    {daysSince(it.addedAt)}日前
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 在庫セクション */}
      <div style={{ padding: '0 20px' }}>
        {/* 在庫ヘッダー（sticky） */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '8px 0',
          position: 'sticky', top: 0,
          background: 'var(--bone)', zIndex: 10,
          borderBottom: '1px solid var(--line)',
        }}>
          <span style={{ fontSize: 11, color: 'var(--sub)', letterSpacing: '.16em', flex: 1 }}>在庫</span>
          <button
            onClick={copyInventory}
            style={{ ...subtleBtn, color: stockCopied ? 'var(--sage)' : subtleBtn.color }}
          >
            {stockCopied ? 'コピーしました' : '在庫をコピー'}
          </button>
          <button onClick={onExpandAll} style={subtleBtn}>全展開</button>
          <button onClick={onCollapseAll} style={subtleBtn}>全折畳</button>
        </div>

        {sections.map((sec, idx) => {
          const secItems = sortItems(items.filter((x) => x.sectionId === sec.id));
          return (
            <SectionBlock
              key={sec.id}
              section={sec}
              items={secItems}
              editMode={editMode}
              isFirst={idx === 0}
              isLast={idx === sections.length - 1}
              onToggleCollapse={onToggleCollapse}
              onUpdateWarnDays={onUpdateWarnDays}
              onRemoveSection={onRemoveSection}
              onAddItem={onAddItem}
              onToggleItem={onToggleItem}
              onRemoveItem={onRemoveItem}
              onSetAddedAt={onSetAddedAt}
              onToggleKind={onToggleKind}
              onRenameSection={onRenameSection}
              onRenameItem={onRenameItem}
              allSections={sections}
              onMoveItem={onMoveItem}
              onSetItemWarn={onSetItemWarn}
              onBuyMore={onBuyMore}
              onUseOne={onUseOne}
              onToggleSectionKind={onToggleSectionKind}
              onMoveUp={() => onMoveSection(sec.id, 'up')}
              onMoveDown={() => onMoveSection(sec.id, 'down')}
            />
          );
        })}

        {/* 新規セクション追加（編集モード限定） */}
        {editMode && (
          <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
            <input
              value={newSection}
              onChange={(e) => setNewSection(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { onAddSection(newSection.trim()); setNewSection(''); } }}
              placeholder="セクションを追加"
              style={{
                flex: 1, background: 'transparent', border: 'none',
                borderBottom: '1px solid var(--line)', padding: '8px 2px',
                fontSize: 14, color: 'var(--ink)', outline: 'none', minHeight: 44,
              }}
            />
            <button
              onClick={() => { onAddSection(newSection.trim()); setNewSection(''); }}
              style={miniBtn}
            >
              + 追加
            </button>
          </div>
        )}
      </div>

      {/* 気分・状態セクション */}
      <div style={{ padding: '0 20px', marginTop: 8 }}>
        <div style={{
          fontSize: 11, color: 'var(--sub)', letterSpacing: '.16em',
          padding: '12px 0 10px',
          borderBottom: '1px solid var(--line)',
        }}>
          今の気分・状態
        </div>

        {/* タグチップ */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '10px 0 12px' }}>
          {moodOptions.map((m) => (
            <button
              key={m}
              onClick={() => editMode ? removeMood(m) : toggleMood(m)}
              style={{
                padding: '9px 16px', borderRadius: 2, cursor: 'pointer',
                border: `1px solid ${!editMode && moods.includes(m) ? 'var(--clay)' : 'var(--line)'}`,
                background: !editMode && moods.includes(m) ? 'var(--clay)' : 'transparent',
                color: !editMode && moods.includes(m) ? 'var(--bone)' : 'var(--ink)',
                fontSize: 13.5, transition: 'all .18s ease',
                minHeight: 44,
              }}
            >
              {editMode ? `${m} ×` : m}
            </button>
          ))}
        </div>

        {/* タグ追加（編集モード時） */}
        {editMode && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input
              value={newMood}
              onChange={(e) => setNewMood(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addMood()}
              placeholder="状態の選択肢を追加（例：胃が重い）"
              style={{
                flex: 1, background: 'transparent', border: 'none',
                borderBottom: '1px solid var(--line)', padding: '8px 2px',
                fontSize: 14, color: 'var(--ink)', outline: 'none', minHeight: 44,
              }}
            />
            <button onClick={addMood} style={miniBtn}>+ 追加</button>
          </div>
        )}

        {/* 自由記入欄（常時表示） */}
        <input
          value={moodFreeText}
          onChange={(e) => setMoodFreeText(e.target.value)}
          placeholder="一言メモ（例：豆腐を使い切りたい、今日は暑い）"
          style={{
            width: '100%', background: 'transparent', border: 'none',
            borderBottom: '1px solid var(--line)', padding: '8px 2px',
            fontSize: 14, color: 'var(--ink)', outline: 'none',
            minHeight: 44, boxSizing: 'border-box',
          }}
        />
      </div>

      {/* 提案セクション */}
      <div style={{ padding: '20px 20px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* モードトグル */}
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1fr',
          border: '1px solid var(--line)', borderRadius: 2, overflow: 'hidden',
        }}>
          <button
            onClick={() => setSuggestMode('api')}
            style={{
              padding: '10px 0', border: 'none', cursor: 'pointer', fontSize: 12.5,
              background: suggestMode === 'api' ? 'var(--ink)' : 'transparent',
              color: suggestMode === 'api' ? 'var(--bone)' : 'var(--sub)',
              letterSpacing: '.04em',
            }}
          >
            API実行
          </button>
          <button
            onClick={() => setSuggestMode('prompt')}
            style={{
              padding: '10px 0', border: 'none', borderLeft: '1px solid var(--line)',
              cursor: 'pointer', fontSize: 12.5,
              background: suggestMode === 'prompt' ? 'var(--ink)' : 'transparent',
              color: suggestMode === 'prompt' ? 'var(--bone)' : 'var(--sub)',
              letterSpacing: '.04em',
            }}
          >
            プロンプト出力
          </button>
        </div>

        <button
          onClick={() => handleSuggest('mood')}
          disabled={loading}
          style={ctaBtn(true, loading && recipeKind === 'mood')}
        >
          {loading && recipeKind === 'mood' ? '考えています…' : '気分から一皿を提案'}
        </button>
        <button
          onClick={() => handleSuggest('soon')}
          disabled={loading}
          style={{ ...ctaBtn(false, loading && recipeKind === 'soon'), marginTop: 2 }}
        >
          {loading && recipeKind === 'soon' ? '考えています…' : 'そろそろ使うべきものから一皿'}
        </button>
      </div>

      {/* プロンプト表示エリア */}
      {promptText && (
        <div style={{ margin: '16px 20px 0' }}>
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            marginBottom: 8,
          }}>
            <span style={{ fontSize: 11.5, color: 'var(--sub)' }}>
              このテキストをコピーして claude.ai に貼り付けてください
            </span>
            <button
              onClick={copyPrompt}
              style={{
                background: 'none', border: '1px solid var(--line)', borderRadius: 2,
                padding: '4px 12px', fontSize: 12, cursor: 'pointer',
                color: promptCopied ? 'var(--sage)' : 'var(--sub)',
                borderColor: promptCopied ? 'var(--sage)' : 'var(--line)',
                flexShrink: 0,
              }}
            >
              {promptCopied ? 'コピーしました' : 'コピー'}
            </button>
          </div>
          <textarea
            readOnly
            value={promptText}
            onFocus={(e) => e.target.select()}
            rows={8}
            style={{
              width: '100%', background: '#fbfaf6', border: '1px solid var(--line)',
              borderRadius: 2, padding: 12, fontSize: 12,
              fontFamily: 'inherit', color: 'var(--ink)',
              lineHeight: 1.7, resize: 'vertical', outline: 'none',
            }}
          />
        </div>
      )}

      {/* 結果 */}
      {err && (
        <div style={{
          margin: '16px 20px 0', padding: '14px 16px',
          border: '1px solid var(--warn)', borderRadius: 2,
          color: 'var(--warn)', fontSize: 13,
        }}>
          {err}
        </div>
      )}
      {recipe && <RecipeResult text={recipe} usage={tokenUsage} />}
    </div>
  );
}

const miniBtn: React.CSSProperties = {
  background: 'none', border: '1px solid var(--line)', color: 'var(--sub)',
  borderRadius: 2, padding: '0 12px', fontSize: 12.5, cursor: 'pointer',
  minHeight: 44, flexShrink: 0,
};

const subtleBtn: React.CSSProperties = {
  background: 'none', border: 'none', color: 'var(--sub)', cursor: 'pointer',
  fontSize: 11.5, padding: '4px 6px', minHeight: 36, flexShrink: 0,
};

function ctaBtn(primary: boolean, busy: boolean): React.CSSProperties {
  return {
    width: '100%', padding: '16px', borderRadius: 2,
    fontSize: 15.5, letterSpacing: '.06em', cursor: busy ? 'default' : 'pointer',
    border: primary ? 'none' : '1px solid var(--ink)',
    background: primary ? (busy ? 'var(--sub)' : 'var(--ink)') : 'transparent',
    color: primary ? 'var(--bone)' : 'var(--ink)',
  };
}
