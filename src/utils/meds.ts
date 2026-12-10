import {MedicationConfig, MedicationLog} from '../types';
import {getTodayStr, normalizeDateStr, nowTime} from './storage';

export function parseMedTimes(timesVal: string | string[]): string[] {
  if (Array.isArray(timesVal)) return timesVal.map((t) => String(t).trim()).filter(Boolean);
  const s = String(timesVal || '').trim();
  if (!s) return ['08:00'];
  if (s.startsWith('[')) {
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr)) return arr.map((t) => String(t).trim()).filter(Boolean);
    } catch {
      // ignore
    }
  }
  return s
    .split(/[,;\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function parseMedWeekdays(val: string | number[]): number[] {
  if (Array.isArray(val)) return val.map(Number);
  const s = String(val || '').trim();
  if (!s) return [1, 2, 3, 4, 5, 6, 0];
  if (s.startsWith('[')) {
    try {
      return (JSON.parse(s) as unknown[]).map(Number);
    } catch {
      // ignore
    }
  }
  return s
    .split(',')
    .map((x) => Number(x.trim()))
    .filter((n) => !isNaN(n));
}

export function isMedActive(m: MedicationConfig): boolean {
  const v = String(m.active === undefined ? 'TRUE' : m.active).toUpperCase();
  return v !== 'FALSE' && v !== '0';
}

export function isMedApplicableForDate(m: MedicationConfig, dateStr: string): boolean {
  if (!isMedActive(m)) return false;
  const sd = normalizeDateStr(m.start_date);
  const ed = normalizeDateStr(m.end_date);
  if (sd && dateStr < sd) return false;
  if (ed && dateStr > ed) return false;
  if ((m.schedule_type || 'daily') === 'weekdays') {
    const [y, mo, d] = dateStr.split('-').map(Number);
    const wd = new Date(y, mo - 1, d).getDay();
    const allowed = parseMedWeekdays(m.days_of_week);
    if (!allowed.includes(wd)) return false;
  }
  return true;
}

export interface MedSlot {
  med: MedicationConfig;
  scheduled_time: string;
  log: MedicationLog | null;
  isDue: boolean;
  takenCount: number;
  totalPlanned: number;
}

export function buildDayMedSlots(
  medications: MedicationConfig[],
  medicationLogs: MedicationLog[],
  dateStr: string,
): {
  scheduledSlots: MedSlot[];
  sosMeds: Array<{med: MedicationConfig; logs: MedicationLog[]}>;
} {
  const meds = medications.filter((m) => isMedApplicableForDate(m, dateStr));
  const logs = medicationLogs.filter((l) => normalizeDateStr(l.date) === dateStr);
  const curTime = nowTime();
  const isToday = dateStr === getTodayStr();
  const scheduledSlots: MedSlot[] = [];
  const sosMeds: Array<{med: MedicationConfig; logs: MedicationLog[]}> = [];

  for (const m of meds) {
    const schType = m.schedule_type || 'daily';
    if (schType === 'as_needed') {
      const sosLogs = logs.filter((l) => String(l.med_id) === String(m.id));
      sosMeds.push({med: m, logs: sosLogs});
      continue;
    }
    const times = parseMedTimes(m.times_json);
    const medTakenCount = logs.filter(
      (l) => String(l.med_id) === String(m.id) && l.status === 'taken',
    ).length;

    for (const t of times) {
      const log =
        logs.find(
          (l) =>
            String(l.med_id) === String(m.id) && String(l.scheduled_time).trim() === t,
        ) || null;
      const isDue = isToday && !log && t <= curTime;
      scheduledSlots.push({
        med: m,
        scheduled_time: t,
        log,
        isDue,
        takenCount: medTakenCount,
        totalPlanned: times.length,
      });
    }
  }

  scheduledSlots.sort((a, b) => a.scheduled_time.localeCompare(b.scheduled_time));
  return {scheduledSlots, sosMeds};
}
