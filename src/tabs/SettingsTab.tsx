import { useState } from 'react';
import type { AppSettings, AppState } from '../types';
import { DEFAULT_TASTE_PROFILE, today } from '../defaults';
import { migrateState } from '../migrate';
import { warnLabel } from '../warn';

interface SettingsTabProps {
  settings: AppSettings;
  state: AppState;
  onUpdateSettings: (s: AppSettings) => void;
  onImport: (state: AppState) => void;
}

export default function SettingsTab({ settings, state, onUpdateSettings, onImport }: SettingsTabProps) {
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [profileDraft, setProfileDraft] = useState(settings.tasteProfile);
  const [profileSaved, setProfileSaved] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importMsg, setImportMsg] = useState('');
  const [importConfirm, setImportConfirm] = useState(false);

  const profileDirty = profileDraft !== settings.tasteProfile;

  const maskedKey = settings.apiKey
    ? '••••••••' + settings.apiKey.slice(-4)
    : '';

  const saveApiKey = () => {
    const k = apiKeyDraft.trim();
    if (!k) return;
    onUpdateSettings({ ...settings, apiKey: k });
    setApiKeyDraft('');
    setShowKey(false);
  };

  const saveProfile = () => {
    onUpdateSettings({ ...settings, tasteProfile: profileDraft });
    setProfileSaved(true);
    setResetConfirm(false);
    setTimeout(() => setProfileSaved(false), 1500);
  };

  // 初期値に戻すのは下書きのみ。保存するまで確定しない（タブ切替で破棄される）
  const resetProfile = () => {
    if (!resetConfirm) {
      setResetConfirm(true);
      return;
    }
    setProfileDraft(DEFAULT_TASTE_PROFILE);
    setResetConfirm(false);
  };

  const exportJSON = () => {
    const payload = {
      schemaVersion: state.schemaVersion,
      sections: state.sections,
      items: state.items,
      recipes: state.recipes,
      moodOptions: state.moodOptions,
      settings: { tasteProfile: state.settings.tasteProfile },
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pantry-muse-backup-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const doImport = (raw: string) => {
    setImportMsg('');
    if (!raw.trim()) { setImportMsg('JSONを貼り付けてから読み込んでください。'); return; }
    let d: Partial<AppState> & { exportedAt?: string };
    try { d = JSON.parse(raw); } catch { setImportMsg('JSONとして読み込めませんでした。コピー範囲を確認してください。'); return; }
    if (!Array.isArray(d.sections) || !Array.isArray(d.items)) {
      setImportMsg('Pantry Museのバックアップファイルではないようです。');
      return;
    }
    if (!importConfirm) {
      setImportConfirm(true);
      setImportMsg('現在の在庫データに上書きされます。もう一度「読み込む」を押すと実行します。');
      return;
    }
    // 古い形式のバックアップも最新形式に変換して読み込む（APIキーは上書きしない）
    const migrated = migrateState(d as Record<string, unknown>, settings.apiKey);
    migrated.settings.apiKey = settings.apiKey;
    if (!(d as { moodOptions?: unknown }).moodOptions) migrated.moodOptions = state.moodOptions;
    // レシピを持たない古いバックアップを読んでも、今あるレシピは消さない
    if (!Array.isArray((d as { recipes?: unknown }).recipes)) migrated.recipes = state.recipes;
    if (!(d as { settings?: { tasteProfile?: string } }).settings?.tasteProfile) {
      migrated.settings.tasteProfile = settings.tasteProfile;
    }
    onImport(migrated);
    setImportOpen(false);
    setImportText('');
    setImportMsg('');
    setImportConfirm(false);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      setImportText(text);
      setImportConfirm(false);
      setImportMsg('');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div style={{ padding: '0 20px 24px' }}>
      {/* APIキー */}
      <section style={sectionStyle}>
        <div style={labelStyle}>APIキー</div>
        {settings.apiKey && !showKey && (
          <div style={{ fontSize: 13, color: 'var(--sub)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
            <span>{maskedKey}</span>
            <button onClick={() => setShowKey(true)} style={linkBtn}>変更</button>
          </div>
        )}
        {(!settings.apiKey || showKey) && (
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="password"
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && saveApiKey()}
              placeholder="sk-ant-..."
              style={inputStyle}
            />
            <button onClick={saveApiKey} style={miniBtn}>保存</button>
          </div>
        )}
        <p style={{ fontSize: 11.5, color: 'var(--sub)', marginTop: 8, lineHeight: 1.6 }}>
          Anthropicのコンソールで発行したAPIキーを入力してください。このデバイス内にのみ保存されます。
        </p>
      </section>

      {/* 味覚プロファイル */}
      <section style={sectionStyle}>
        <div style={labelStyle}>味覚プロファイル</div>
        <textarea
          value={profileDraft}
          onChange={(e) => { setProfileDraft(e.target.value); setResetConfirm(false); }}
          rows={10}
          style={{
            width: '100%', background: '#fbfaf6', border: '1px solid var(--line)',
            borderRadius: 2, padding: 12, fontSize: 13, color: 'var(--ink)',
            lineHeight: 1.7, resize: 'vertical', outline: 'none',
            fontFamily: 'inherit',
          }}
        />
        <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
          <button
            onClick={saveProfile}
            style={{
              ...miniBtn,
              ...(profileSaved
                ? { borderColor: 'var(--sage)', color: 'var(--sage)' }
                : profileDirty
                  ? { background: 'var(--ink)', borderColor: 'var(--ink)', color: 'var(--bone)' }
                  : {}),
            }}
          >
            {profileSaved ? '保存しました' : '保存'}
          </button>
          <button
            onClick={resetProfile}
            style={{ ...miniBtn, color: resetConfirm ? 'var(--warn)' : 'var(--sub)', borderColor: resetConfirm ? 'var(--warn)' : undefined }}
          >
            {resetConfirm ? 'もう一度押すと初期化' : '初期値に戻す'}
          </button>
          {profileDirty && !profileSaved && (
            <span style={{ fontSize: 12, color: 'var(--warn)', marginLeft: 'auto', flexShrink: 0 }}>
              ● 未保存
            </span>
          )}
        </div>
      </section>

      {/* エクスポート / インポート */}
      <WarnOverrideList state={state} />

      <section style={sectionStyle}>
        <div style={labelStyle}>バックアップ</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button onClick={exportJSON} style={outlineBtn}>JSONをダウンロード</button>
          <button onClick={() => { setImportOpen((v) => !v); setImportConfirm(false); setImportMsg(''); }} style={outlineBtn}>
            {importOpen ? '閉じる' : '読み込み'}
          </button>
        </div>

        {importOpen && (
          <div style={{ marginTop: 14 }}>
            <p style={{ fontSize: 12.5, color: 'var(--sub)', marginBottom: 10, lineHeight: 1.6 }}>
              バックアップJSONをファイルで読み込むか、テキストを貼り付けてください（現在のデータに上書きされます）。
            </p>
            <label style={{ ...miniBtn, display: 'inline-block', cursor: 'pointer', marginBottom: 10 }}>
              ファイルを選択
              <input type="file" accept=".json" onChange={handleFileImport} style={{ display: 'none' }} />
            </label>
            {importText && (
              <div style={{ fontSize: 12, color: 'var(--sub)', marginBottom: 8 }}>
                ファイル読み込み済み ({importText.length.toLocaleString()} 文字)
              </div>
            )}
            <textarea
              value={importText}
              onChange={(e) => { setImportText(e.target.value); setImportConfirm(false); setImportMsg(''); }}
              placeholder="またはここにJSONを貼り付ける"
              rows={4}
              style={{
                width: '100%', background: '#fbfaf6', border: '1px solid var(--line)',
                borderRadius: 2, padding: 10, fontSize: 12,
                fontFamily: 'ui-monospace, Consolas, monospace',
                color: 'var(--ink)', lineHeight: 1.5, resize: 'vertical', outline: 'none',
              }}
            />
            {importMsg && (
              <p style={{ fontSize: 12.5, color: 'var(--warn)', marginTop: 8, lineHeight: 1.6 }}>{importMsg}</p>
            )}
            <button
              onClick={() => doImport(importText)}
              style={{ ...miniBtn, marginTop: 10, borderColor: importConfirm ? 'var(--warn)' : undefined, color: importConfirm ? 'var(--warn)' : undefined }}
            >
              {importConfirm ? '上書きして読み込む' : '読み込む'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

const sectionStyle: React.CSSProperties = {
  padding: '20px 0 0', borderTop: '1px solid var(--line)', marginTop: 20,
};
const labelStyle: React.CSSProperties = {
  fontSize: 11, color: 'var(--sub)', letterSpacing: '.16em', marginBottom: 12,
};
const inputStyle: React.CSSProperties = {
  flex: 1, background: 'transparent', border: 'none',
  borderBottom: '1px solid var(--line)', padding: '8px 2px',
  fontSize: 14, color: 'var(--ink)', outline: 'none', minHeight: 44,
};
const miniBtn: React.CSSProperties = {
  background: 'none', border: '1px solid var(--line)', color: 'var(--sub)',
  borderRadius: 2, padding: '0 14px', fontSize: 12.5, cursor: 'pointer',
  minHeight: 44, flexShrink: 0,
};
const outlineBtn: React.CSSProperties = {
  background: 'transparent', border: '1px solid var(--sage)', color: 'var(--sage)',
  borderRadius: 2, padding: '10px 16px', fontSize: 13, cursor: 'pointer',
  minHeight: 44,
};
const linkBtn: React.CSSProperties = {
  background: 'none', border: 'none', color: 'var(--sage)', cursor: 'pointer',
  fontSize: 12.5, textDecoration: 'underline', textUnderlineOffset: 3, padding: 0,
};

/** 品目ごとに警告を変えている品目の一覧（見直し用。変更は在庫タブの編集モードで行う） */
function WarnOverrideList({ state }: { state: AppState }) {
  const [open, setOpen] = useState(false);
  const overridden = state.items.filter((i) => i.warnDays !== undefined);
  const groups = [
    { title: '警告しない', items: overridden.filter((i) => i.warnDays === 'none') },
    { title: '日数を指定', items: overridden.filter((i) => typeof i.warnDays === 'number') },
  ];
  return (
    <section style={sectionStyle}>
      <div style={labelStyle}>品目ごとの警告</div>
      <button onClick={() => setOpen((o) => !o)} style={linkBtn}>
        {open ? '閉じる' : `一覧を見る（${overridden.length}品）`}
      </button>
      {open && (
        <div style={{ marginTop: 10 }}>
          {overridden.length === 0 && (
            <p style={{ fontSize: 12.5, color: 'var(--sub)' }}>すべての品目が区分の日数に従っています。</p>
          )}
          {groups.filter((g) => g.items.length).map((g) => (
            <div key={g.title} style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 12, color: 'var(--sub)', marginBottom: 4 }}>{g.title}（{g.items.length}）</div>
              {g.items.map((i) => {
                const sec = state.sections.find((s) => s.id === i.sectionId);
                return (
                  <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13.5, padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
                    <span>{i.name}</span>
                    <span style={{ color: 'var(--sub)', fontSize: 12, whiteSpace: 'nowrap' }}>
                      {warnLabel(i.warnDays, sec)}（区分 {sec?.warnDays ?? '—'}日）
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
          <p style={{ fontSize: 11.5, color: 'var(--sub)', marginTop: 6, lineHeight: 1.6 }}>
            変更は在庫タブの編集モードで、各品目の「警告」から行えます。
          </p>
        </div>
      )}
    </section>
  );
}
