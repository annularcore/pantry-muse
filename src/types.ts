export interface Section {
  id: string;
  name: string;
  warnDays: number;
  collapsed: boolean;
  kind: SectionKind; // 'prep' = 作り置き。減っても買い物リストではなく「そろそろ作る」に出す
}

export type SectionKind = 'stock' | 'prep';

export interface Item {
  id: string;
  name: string;
  sectionId: string;
  staple: boolean;
  on: boolean;
  low: boolean;      // 残りわずか（on=trueのまま要購入リストに出す）
  addedAt: string;   // YYYY-MM-DD。一番古いロットの購入日（手動編集可）
  lots: string[];    // 買った日ごとの在庫（YYYY-MM-DD 昇順）。定番で切らしていれば空
  createdAt: number; // Date.now()。ソート安定化用（編集不可）
  warnDays?: ItemWarn; // 品目ごとの警告日数。なければ区分の日数に従う
}

/** 品目ごとの警告設定。数値は日数、'none' は警告しない */
export type ItemWarn = number | 'none';

export interface AppSettings {
  apiKey: string;
  tasteProfile: string;
}

export interface Recipe {
  id: string;
  title: string;
  body: string;      // 貼り付けた本文をそのまま持つ
  createdAt: number;
  updatedAt: number;
}

export interface AppState {
  schemaVersion: number;
  sections: Section[];
  items: Item[];
  recipes: Recipe[];
  moodOptions: string[];
  settings: AppSettings;
}

export type SuggestKind = 'mood' | 'soon';
export type TabId = 'pantry' | 'staples' | 'recipes' | 'settings';

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}
