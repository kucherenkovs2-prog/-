import {ALL_MICRO_KEYS, DEFAULT_PROFILE} from '../constants';
import {
  AppState,
  DiaryEntry,
  HealthEntry,
  MealPlanItem,
  MedicationConfig,
  MedicationLog,
  NutritionistReport,
  ProductItem,
  ProfileData,
  RecipeItem,
  ShoppingItem,
  WaterEntry,
} from '../types';
import {getEmptyMicros, normalizeDateStr} from './storage';

const GAS_URL_KEY = 'nutrilife_gas_url_v1';
const GAS_QUEUE_KEY = 'nutrilife_gas_queue_v1';
const GAS_LAST_SYNC_KEY = 'nutrilife_gas_last_sync_v1';

export interface GasMutationOp {
  action:
    | 'addRow'
    | 'addRows'
    | 'updateRow'
    | 'deleteRow'
    | 'toggleShopping'
    | 'clearCheckedShopping'
    | 'replaceSheet'
    | 'saveProfile';
  sheet?: string;
  item?: Record<string, unknown>;
  items?: Record<string, unknown>[];
  id?: string;
  checked?: boolean;
  upsert?: boolean;
  profile?: Record<string, unknown>;
}

export function getSavedGasUrl(): string {
  try {
    return (localStorage.getItem(GAS_URL_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveGasUrl(url: string): void {
  try {
    const clean = url.trim();
    if (clean) localStorage.setItem(GAS_URL_KEY, clean);
    else localStorage.removeItem(GAS_URL_KEY);
  } catch {
    // ignore storage quota errors
  }
}

export function getLastGasSyncAt(): string {
  try {
    return localStorage.getItem(GAS_LAST_SYNC_KEY) || '';
  } catch {
    return '';
  }
}

function markLastGasSyncNow(): void {
  try {
    localStorage.setItem(GAS_LAST_SYNC_KEY, new Date().toISOString());
  } catch {
    // ignore
  }
}

export function validateGasUrl(url: string): {valid: boolean; reason?: string} {
  const clean = url.trim();
  if (!clean) return {valid: false, reason: 'Вставьте ссылку на веб-приложение Google Apps Script'};
  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    return {valid: false, reason: 'Некорректный формат ссылки (должна начинаться с https://)'};
  }
  if (parsed.protocol !== 'https:') {
    return {valid: false, reason: 'Ссылка должна начинаться с https://'};
  }
  if (parsed.hostname === 'docs.google.com' && parsed.pathname.includes('/spreadsheets/')) {
    return {
      valid: false,
      reason:
        'Это ссылка на саму таблицу, а нужна ссылка веб-приложения из «Развернуть → Веб-приложение» (script.google.com/macros/s/.../exec)',
    };
  }
  if (clean.endsWith('/dev')) {
    return {
      valid: false,
      reason: 'Используйте рабочую ссылку, заканчивающуюся на /exec (не тестовую /dev)',
    };
  }
  if (!parsed.hostname.includes('script.google.com')) {
    return {
      valid: false,
      reason: 'Ожидается ссылка вида https://script.google.com/macros/s/.../exec',
    };
  }
  return {valid: true};
}

export function getPendingGasQueue(): GasMutationOp[] {
  try {
    const raw = JSON.parse(localStorage.getItem(GAS_QUEUE_KEY) || '[]') as unknown;
    return Array.isArray(raw) ? (raw as GasMutationOp[]) : [];
  } catch {
    return [];
  }
}

function savePendingGasQueue(ops: GasMutationOp[]): void {
  try {
    localStorage.setItem(GAS_QUEUE_KEY, JSON.stringify(ops));
  } catch {
    // ignore
  }
}

export function enqueueGasOps(newOps: GasMutationOp[]): void {
  if (!getSavedGasUrl() || !newOps.length) return;
  const current = getPendingGasQueue();
  savePendingGasQueue([...current, ...newOps]);
}

/**
 * Sends a POST mutation to Google Apps Script using text/plain to avoid CORS preflight (OPTIONS),
 * which Google Apps Script Web Apps do not support.
 */
export async function gasPostAction<T = Record<string, unknown>>(
  gasUrl: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(gasUrl.trim(), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });

  if (!res.ok) {
    throw new Error(`Google Script вернул статус ${res.status}`);
  }

  const text = await res.text();
  let json: {status?: string; data?: T; message?: string};
  try {
    json = JSON.parse(text) as {status?: string; data?: T; message?: string};
  } catch {
    if (text.includes('ServiceLogin') || text.includes('accounts.google.com')) {
      throw new Error(
        'Нет доступа к скрипту. В настройках развёртывания Apps Script выберите «У кого есть доступ: Все (Anyone)».',
      );
    }
    throw new Error('Google Script вернул не JSON-ответ. Проверьте развёртывание Code.gs.');
  }

  if (json.status === 'error') {
    throw new Error(json.message || 'Ошибка выполнения в Google Apps Script');
  }

  markLastGasSyncNow();
  return (json.data ?? (json as unknown as T)) as T;
}

export async function flushGasQueue(gasUrl: string): Promise<{flushed: number; remaining: number}> {
  const url = gasUrl.trim();
  if (!url) return {flushed: 0, remaining: 0};
  const queue = getPendingGasQueue();
  if (!queue.length) return {flushed: 0, remaining: 0};

  try {
    if (queue.length === 1) {
      await gasPostAction(url, queue[0] as unknown as Record<string, unknown>);
    } else {
      await gasPostAction(url, {action: 'syncBatch', ops: queue});
    }
    savePendingGasQueue([]);
    return {flushed: queue.length, remaining: 0};
  } catch {
    return {flushed: 0, remaining: queue.length};
  }
}

function toNumOrEmpty(val: unknown): number | '' {
  if (val === '' || val === null || val === undefined) return '';
  const n = Number(val);
  return isNaN(n) ? '' : n;
}

function normalizeDiaryRow(r: Record<string, unknown>): DiaryEntry {
  const micros = getEmptyMicros();
  for (const k of ALL_MICRO_KEYS) {
    micros[k] = Number(r[k]) || 0;
  }
  return {
    id: String(r.id || ''),
    date: normalizeDateStr(r.date),
    time: String(r.time || '12:00'),
    meal_type: String(r.meal_type || 'Перекус'),
    name: String(r.name || ''),
    grams: Number(r.grams) || 0,
    kcal: Number(r.kcal) || 0,
    protein: Number(r.protein) || 0,
    fat: Number(r.fat) || 0,
    carbs: Number(r.carbs) || 0,
    entry_kind: r.entry_kind === 'vitamin' ? 'vitamin' : 'food',
    notes: String(r.notes || ''),
    ...micros,
  };
}

function normalizeHealthRow(r: Record<string, unknown>): HealthEntry {
  return {
    id: String(r.id || ''),
    date: normalizeDateStr(r.date),
    time: String(r.time || '09:00'),
    steps: toNumOrEmpty(r.steps),
    blood_sugar: toNumOrEmpty(r.blood_sugar),
    sugar_context: String(r.sugar_context || ''),
    bp_sys: toNumOrEmpty(r.bp_sys),
    bp_dia: toNumOrEmpty(r.bp_dia),
    pulse: toNumOrEmpty(r.pulse),
    arm: String(r.arm || 'Л'),
    weight: toNumOrEmpty(r.weight),
    shoulders: toNumOrEmpty(r.shoulders),
    waist: toNumOrEmpty(r.waist),
    hips: toNumOrEmpty(r.hips),
    notes: String(r.notes || ''),
    source: 'manual',
  };
}

function normalizeProfile(raw: Record<string, unknown>, fallback: ProfileData): ProfileData {
  return {
    ...DEFAULT_PROFILE,
    ...fallback,
    gender: raw.gender === 'female' ? 'female' : raw.gender === 'male' ? 'male' : fallback.gender,
    age: Number(raw.age) || fallback.age,
    height: Number(raw.height) || fallback.height,
    weight: Number(raw.weight) || fallback.weight,
    activity: Number(raw.activity) || fallback.activity,
    goal:
      raw.goal === 'lose' || raw.goal === 'gain' || raw.goal === 'maintain'
        ? raw.goal
        : fallback.goal,
    kcal_goal: Number(raw.kcal_goal) || fallback.kcal_goal,
    protein_goal: Number(raw.protein_goal) || fallback.protein_goal,
    fat_goal: Number(raw.fat_goal) || fallback.fat_goal,
    carbs_goal: Number(raw.carbs_goal) || fallback.carbs_goal,
    water_goal: Number(raw.water_goal) || fallback.water_goal,
    family_size: Number(raw.family_size) || fallback.family_size,
    family_preferences:
      raw.family_preferences !== undefined
        ? String(raw.family_preferences)
        : fallback.family_preferences,
    pevzner_diet:
      raw.pevzner_diet !== undefined ? String(raw.pevzner_diet) : fallback.pevzner_diet,
    theme:
      raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : fallback.theme,
  };
}

export async function gasGetFullData(
  gasUrl: string,
  currentProfile: ProfileData,
  days: number | 'all' = 90,
): Promise<AppState> {
  const clean = gasUrl.trim();
  const sep = clean.includes('?') ? '&' : '?';
  const res = await fetch(`${clean}${sep}api=1&days=${days}`, {
    method: 'GET',
    redirect: 'follow',
  });

  if (!res.ok) {
    throw new Error(`Ошибка загрузки из Google Script (${res.status})`);
  }

  const text = await res.text();
  let json: {status?: string; data?: Record<string, unknown>; message?: string};
  try {
    json = JSON.parse(text) as {status?: string; data?: Record<string, unknown>; message?: string};
  } catch {
    if (text.includes('ServiceLogin') || text.includes('accounts.google.com')) {
      throw new Error(
        'Скрипт требует авторизацию. Переразверните веб-приложение с доступом «Все (Anyone)».',
      );
    }
    throw new Error('Ответ Google Script не является JSON. Проверьте URL /exec.');
  }

  if (json.status !== 'ok' || !json.data) {
    throw new Error(json.message || 'Google Script вернул ошибку');
  }

  const d = json.data;
  markLastGasSyncNow();

  return {
    profile: normalizeProfile((d.profile as Record<string, unknown>) || {}, currentProfile),
    diary: Array.isArray(d.diary)
      ? (d.diary as Record<string, unknown>[]).map(normalizeDiaryRow)
      : [],
    water: Array.isArray(d.water)
      ? (d.water as Record<string, unknown>[]).map((w): WaterEntry => ({
          id: String(w.id || ''),
          date: normalizeDateStr(w.date),
          time: String(w.time || '12:00'),
          ml: Number(w.ml) || 0,
          drink_type: String(w.drink_type || 'Вода'),
        }))
      : [],
    health: Array.isArray(d.health)
      ? (d.health as Record<string, unknown>[]).map(normalizeHealthRow)
      : [],
    medications: Array.isArray(d.medications)
      ? (d.medications as Record<string, unknown>[]).map((m): MedicationConfig => ({
          id: String(m.id || ''),
          name: String(m.name || ''),
          dosage: String(m.dosage || ''),
          daily_norm: String(m.daily_norm || ''),
          times_json: String(m.times_json || '[]'),
          form: String(m.form || 'Таблетки'),
          active: String(m.active ?? 'TRUE'),
          schedule_type:
            m.schedule_type === 'weekdays' || m.schedule_type === 'as_needed'
              ? m.schedule_type
              : 'daily',
          days_of_week: String(m.days_of_week || '[1,2,3,4,5,6,0]'),
          start_date: normalizeDateStr(m.start_date),
          end_date: normalizeDateStr(m.end_date),
          notes: String(m.notes || ''),
        }))
      : [],
    medicationLogs: Array.isArray(d.medicationLogs)
      ? (d.medicationLogs as Record<string, unknown>[]).map((l): MedicationLog => ({
          id: String(l.id || ''),
          med_id: String(l.med_id || ''),
          med_name: String(l.med_name || ''),
          dosage: String(l.dosage || ''),
          date: normalizeDateStr(l.date),
          scheduled_time: String(l.scheduled_time || ''),
          actual_time: String(l.actual_time || ''),
          status: l.status === 'skipped' ? 'skipped' : 'taken',
          notes: String(l.notes || ''),
        }))
      : [],
    recipes: Array.isArray(d.recipes)
      ? (d.recipes as Record<string, unknown>[]).map((r): RecipeItem => ({
          id: String(r.id || ''),
          title: String(r.title || ''),
          servings: Number(r.servings) || 1,
          kcal: Number(r.kcal) || 0,
          protein: Number(r.protein) || 0,
          fat: Number(r.fat) || 0,
          carbs: Number(r.carbs) || 0,
          ingredients_json: String(r.ingredients_json || '[]'),
          instructions: String(r.instructions || ''),
          micros_json: String(r.micros_json || '{}'),
          tags: String(r.tags || ''),
          image_url: String(r.image_url || ''),
        }))
      : [],
    mealPlan: Array.isArray(d.mealPlan)
      ? (d.mealPlan as Record<string, unknown>[]).map((m): MealPlanItem => ({
          id: String(m.id || ''),
          day: String(m.day || ''),
          meal_type: String(m.meal_type || ''),
          dish_name: String(m.dish_name || ''),
          portions: Number(m.portions) || 1,
          kcal_per_portion: Number(m.kcal_per_portion) || 0,
          ingredients_json: String(m.ingredients_json || '[]'),
          image_url: String(m.image_url || ''),
        }))
      : [],
    shoppingList: Array.isArray(d.shoppingList)
      ? (d.shoppingList as Record<string, unknown>[]).map((s): ShoppingItem => ({
          id: String(s.id || ''),
          name: String(s.name || ''),
          amount: String(s.amount || ''),
          category: String(s.category || 'Прочее'),
          checked: String(s.checked || 'FALSE'),
        }))
      : [],
    products: Array.isArray(d.products)
      ? (d.products as Record<string, unknown>[]).map((p): ProductItem => ({
          id: String(p.id || ''),
          name: String(p.name || ''),
          brand: String(p.brand || ''),
          category: String(p.category || 'Прочее'),
          kcal_100: Number(p.kcal_100) || 0,
          protein_100: Number(p.protein_100) || 0,
          fat_100: Number(p.fat_100) || 0,
          carbs_100: Number(p.carbs_100) || 0,
          fiber_100: Number(p.fiber_100) || 0,
          ingredients: String(p.ingredients || ''),
          ai_verdict: String(p.ai_verdict || ''),
          micros_json: String(p.micros_json || '{}'),
        }))
      : [],
    reports: Array.isArray(d.reports)
      ? (d.reports as Record<string, unknown>[]).map((r): NutritionistReport => ({
          id: String(r.id || ''),
          date: normalizeDateStr(r.date),
          period: r.period === 'month' ? 'month' : 'week',
          score: Number(r.score) || 75,
          title: String(r.title || ''),
          summary_text: String(r.summary_text || ''),
          recommendations_json: String(r.recommendations_json || '[]'),
          deficits_json: String(r.deficits_json || '[]'),
        }))
      : [],
  };
}

export async function gasPushFullState(gasUrl: string, state: AppState): Promise<void> {
  const ops: GasMutationOp[] = [
    {action: 'saveProfile', profile: state.profile as unknown as Record<string, unknown>},
    {action: 'replaceSheet', sheet: 'Diary', items: state.diary as unknown as Record<string, unknown>[]},
    {action: 'replaceSheet', sheet: 'Water', items: state.water as unknown as Record<string, unknown>[]},
    {action: 'replaceSheet', sheet: 'Health', items: state.health as unknown as Record<string, unknown>[]},
    {action: 'replaceSheet', sheet: 'Medications', items: state.medications as unknown as Record<string, unknown>[]},
    {action: 'replaceSheet', sheet: 'MedicationLogs', items: state.medicationLogs as unknown as Record<string, unknown>[]},
    {action: 'replaceSheet', sheet: 'Recipes', items: state.recipes as unknown as Record<string, unknown>[]},
    {action: 'replaceSheet', sheet: 'MealPlan', items: state.mealPlan as unknown as Record<string, unknown>[]},
    {action: 'replaceSheet', sheet: 'ShoppingList', items: state.shoppingList as unknown as Record<string, unknown>[]},
    {action: 'replaceSheet', sheet: 'Products', items: state.products as unknown as Record<string, unknown>[]},
    {action: 'replaceSheet', sheet: 'Reports', items: state.reports as unknown as Record<string, unknown>[]},
  ];
  await gasPostAction(gasUrl, {action: 'syncBatch', ops});
  savePendingGasQueue([]);
}
