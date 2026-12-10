import {ALL_MICRO_KEYS, DEFAULT_PROFILE, PEVZNER_DIETS_LIST, PevznerDietMeta} from '../constants';
import {AppState, MicroValues} from '../types';

export const CACHE_KEY = 'nutrilife_cache_v6';

export function getInitialState(): AppState {
  try {
    const raw = localStorage.getItem(CACHE_KEY) || localStorage.getItem('nutrilife_cache_v5');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      return {
        profile: {...DEFAULT_PROFILE, ...(parsed.profile || {})},
        diary: Array.isArray(parsed.diary) ? parsed.diary : [],
        water: Array.isArray(parsed.water) ? parsed.water : [],
        health: Array.isArray(parsed.health) ? parsed.health : [],
        medications: Array.isArray(parsed.medications) ? parsed.medications : [],
        medicationLogs: Array.isArray(parsed.medicationLogs) ? parsed.medicationLogs : [],
        recipes: Array.isArray(parsed.recipes) ? parsed.recipes : [],
        mealPlan: Array.isArray(parsed.mealPlan) ? parsed.mealPlan : [],
        shoppingList: Array.isArray(parsed.shoppingList) ? parsed.shoppingList : [],
        products: Array.isArray(parsed.products) ? parsed.products : [],
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        lastHealthSyncAt: parsed.lastHealthSyncAt,
      };
    }
  } catch {
    // fallback to clean initial state
  }
  return {
    profile: {...DEFAULT_PROFILE},
    diary: [],
    water: [],
    health: [],
    medications: [],
    medicationLogs: [],
    recipes: [],
    mealPlan: [],
    shoppingList: [],
    products: [],
    reports: [],
  };
}

export function persistState(state: AppState): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('localStorage quota warning:', e);
  }
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getDateByOffset(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function nowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function normalizeDateStr(val: unknown): string {
  if (!val) return '';
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }
  return s;
}

export function formatDateHeader(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const months = ['ЯНВ.', 'ФЕВ.', 'МАР.', 'АПР.', 'МАЯ', 'ИЮН.', 'ИЮЛ.', 'АВГ.', 'СЕН.', 'ОКТ.', 'НОЯ.', 'ДЕК.'];
  const dayStr = `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]}`;
  if (offset === 0) return `СЕГОДНЯ, ${dayStr}`;
  if (offset === -1) return `ВЧЕРА, ${dayStr}`;
  return dayStr;
}

export function formatShortRuDate(dateStr: string): string {
  const s = normalizeDateStr(dateStr);
  if (!s || s.length < 10) return s || '';
  const months = ['Янв.', 'Фев.', 'Мар.', 'Апр.', 'Мая', 'Июн.', 'Июл.', 'Авг.', 'Сен.', 'Окт.', 'Ноя.', 'Дек.'];
  const [, m, d] = s.split('-');
  return `${Number(d)} ${months[Number(m) - 1] || m}`;
}

export function getPevznerObj(id: string | undefined): PevznerDietMeta {
  return PEVZNER_DIETS_LIST.find((d) => d.id === String(id || 'none')) || PEVZNER_DIETS_LIST[0];
}

export function getEmptyMicros(): MicroValues {
  const obj = {} as MicroValues;
  for (const k of ALL_MICRO_KEYS) {
    obj[k] = 0;
  }
  return obj;
}

export function safeParseJsonObj<T = Record<string, unknown>>(val: unknown, fallback: T): T {
  if (!val) return fallback;
  if (typeof val === 'object') return val as T;
  try {
    return JSON.parse(String(val)) as T;
  } catch {
    return fallback;
  }
}

export function compressImageToBase64(file: File): Promise<{dataUrl: string; base64: string}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Не удалось декодировать изображение'));
      img.onload = () => {
        const maxDim = 800;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        resolve({dataUrl, base64: dataUrl.split(',')[1] || ''});
      };
      img.src = String(e.target?.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function downloadBackupJson(state: AppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nutricalc-backup-${getTodayStr()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
