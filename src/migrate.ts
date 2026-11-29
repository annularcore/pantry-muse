// 保存データ・インポートデータを最新の形式にそろえる。
// 古い形式のデータを読んでも欠けた項目を補うだけで、既存の値は消さない。

import type { AppState, Item, Recipe, Section } from './types';
import { DEFAULT_MOODS, DEFAULT_TASTE_PROFILE, today } from './defaults';

export const CURRENT_SCHEMA_VERSION = 4;

type Loose = Record<string, unknown>;

function normalizeSection(raw: Loose): Section {
  return {
    id: String(raw.id),
    name: String(raw.name ?? ''),
    warnDays: typeof raw.warnDays === 'number' ? raw.warnDays : 30,
    collapsed: Boolean(raw.collapsed),
    kind: raw.kind === 'prep' ? 'prep' : 'stock',
  };
}

function normalizeItem(raw: Loose): Item {
  const addedAt = typeof raw.addedAt === 'string' ? raw.addedAt : today();
  const staple = Boolean(raw.staple);
  const on = raw.on === undefined ? true : Boolean(raw.on);
  // v3 以前のデータには lots がないので、今ある品目は登録日のロットを1つ持つ形にする
  const lots = Array.isArray(raw.lots)
    ? raw.lots.filter((d): d is string => typeof d === 'string').sort()
    : (staple && !on ? [] : [addedAt]);
  // 品目ごとの警告設定（任意項目。なければ区分に従う）
  const w = raw.warnDays;
  const warnDays = w === 'none' ? 'none' : (typeof w === 'number' && w >= 1 ? Math.floor(w) : undefined);
  return {
    id: String(raw.id),
    name: String(raw.name ?? ''),
    sectionId: String(raw.sectionId ?? ''),
    staple,
    on,
    low: Boolean(raw.low),
    addedAt,
    lots,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    ...(warnDays !== undefined ? { warnDays } : {}),
  };
}

function normalizeRecipe(raw: Loose): Recipe | null {
  const body = typeof raw.body === 'string' ? raw.body : '';
  if (!body.trim()) return null;
  const now = Date.now();
  return {
    id: String(raw.id ?? 'rc-' + now.toString(36)),
    title: String(raw.title ?? '').trim() || '無題のレシピ',
    body,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  };
}

/**
 * 任意バージョンの状態を最新形式へ変換する。
 * - v1（schemaVersion なし）: low / kind を補い、作り置き区分がなければ1つ追加する
 * - v2: 品目に lots（買った日ごとの在庫）を補う
 * - v3: recipes（お気に入りレシピ）を空で補う
 * apiKey は呼び出し側の値を優先するため fallbackApiKey で受け取る。
 */
export function migrateState(raw: Loose, fallbackApiKey = ''): AppState {
  const version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;

  const sections = (Array.isArray(raw.sections) ? raw.sections : []).map((s) => normalizeSection(s as Loose));
  const items = (Array.isArray(raw.items) ? raw.items : []).map((i) => normalizeItem(i as Loose));
  const recipes = (Array.isArray(raw.recipes) ? raw.recipes : [])
    .map((r) => normalizeRecipe(r as Loose))
    .filter((r): r is Recipe => r !== null);

  if (version < 2 && !sections.some((s) => s.kind === 'prep')) {
    sections.push({ id: 'sec-prep', name: '作り置き', warnDays: 3, collapsed: false, kind: 'prep' });
  }

  // どの区分にも属さない品目が消えて見えないよう、受け皿の区分に寄せる
  const sectionIds = new Set(sections.map((s) => s.id));
  const orphans = items.filter((i) => !sectionIds.has(i.sectionId));
  if (orphans.length) {
    const homeId = 'sec-unsorted';
    if (!sectionIds.has(homeId)) {
      sections.push({ id: homeId, name: '未分類', warnDays: 30, collapsed: false, kind: 'stock' });
    }
    orphans.forEach((i) => { i.sectionId = homeId; });
  }

  const settingsRaw = (raw.settings ?? {}) as Loose;
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    sections,
    items,
    recipes,
    moodOptions: Array.isArray(raw.moodOptions) ? raw.moodOptions.map(String) : DEFAULT_MOODS,
    settings: {
      apiKey: typeof settingsRaw.apiKey === 'string' && settingsRaw.apiKey ? settingsRaw.apiKey : fallbackApiKey,
      tasteProfile: typeof settingsRaw.tasteProfile === 'string' ? settingsRaw.tasteProfile : DEFAULT_TASTE_PROFILE,
    },
  };
}
