import Dexie, { type Table } from 'dexie';
import type { AppState } from './types';
import { migrateState, CURRENT_SCHEMA_VERSION } from './migrate';
import { DEFAULT_SECTIONS, DEFAULT_ITEMS, DEFAULT_MOODS, DEFAULT_TASTE_PROFILE } from './defaults';

interface StateRecord {
  key: string;
  value: string;
}

class PantryMuseDB extends Dexie {
  appState!: Table<StateRecord>;

  constructor() {
    super('pantry-muse');
    this.version(1).stores({ appState: '&key' });
  }
}

export const db = new PantryMuseDB();

const STATE_KEY = 'state-v1';

export async function loadState(): Promise<AppState> {
  const rec = await db.appState.get(STATE_KEY);
  if (rec) {
    const raw = JSON.parse(rec.value);
    const s = migrateState(raw);
    // 形式が変わったときは、変換前の生データを別キーに一度だけ退避しておく
    if (raw.schemaVersion !== CURRENT_SCHEMA_VERSION) {
      const backupKey = `backup-v${raw.schemaVersion ?? 1}`;
      if (!(await db.appState.get(backupKey))) {
        await db.appState.put({ key: backupKey, value: rec.value });
      }
      await db.appState.put({ key: STATE_KEY, value: JSON.stringify(s) });
    }
    return s;
  }

  const initial: AppState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    sections: DEFAULT_SECTIONS,
    items: DEFAULT_ITEMS,
    recipes: [],
    moodOptions: DEFAULT_MOODS,
    settings: { apiKey: '', tasteProfile: DEFAULT_TASTE_PROFILE },
  };
  await db.appState.put({ key: STATE_KEY, value: JSON.stringify(initial) });
  return initial;
}

export async function saveState(state: AppState): Promise<void> {
  await db.appState.put({ key: STATE_KEY, value: JSON.stringify(state) });
}
