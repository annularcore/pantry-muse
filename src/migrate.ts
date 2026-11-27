// 保存データ・インポートデータを最新の形式にそろえる。
// 古い形式のデータを読んでも欠けた項目を補うだけで、既存の値は消さない。

import type { AppState, Item, Section } from './types';
import { DEFAULT_MOODS, DEFAULT_TASTE_PROFILE } from './defaults';

export const CURRENT_SCHEMA_VERSION = 2;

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
  return {
    id: String(raw.id),
    name: String(raw.name ?? ''),
    sectionId: String(raw.sectionId ?? ''),
    staple: Boolean(raw.staple),
    on: raw.on === undefined ? true : Boolean(raw.on),
    low: Boolean(raw.low),
    addedAt: typeof raw.addedAt === 'string' ? raw.addedAt : new Date().toISOString().slice(0, 10),
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

/**
 * 任意バージョンの状態を最新形式へ変換する。
 * - v1（schemaVersion なし）: low / kind を補い、作り置き区分がなければ1つ追加する
 * apiKey は呼び出し側の値を優先するため fallbackApiKey で受け取る。
 */
export function migrateState(raw: Loose, fallbackApiKey = ''): AppState {
  const version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;

  const sections = (Array.isArray(raw.sections) ? raw.sections : []).map((s) => normalizeSection(s as Loose));
  const items = (Array.isArray(raw.items) ? raw.items : []).map((i) => normalizeItem(i as Loose));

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
    moodOptions: Array.isArray(raw.moodOptions) ? raw.moodOptions.map(String) : DEFAULT_MOODS,
    settings: {
      apiKey: typeof settingsRaw.apiKey === 'string' && settingsRaw.apiKey ? settingsRaw.apiKey : fallbackApiKey,
      tasteProfile: typeof settingsRaw.tasteProfile === 'string' ? settingsRaw.tasteProfile : DEFAULT_TASTE_PROFILE,
    },
  };
}
