import {HealthEntry} from '../types';
import {normalizeDateStr, nowTime, uid} from './storage';

export interface HealthImportSummary {
  entries: HealthEntry[];
  counts: {
    stepsDays: number;
    weight: number;
    bloodPressure: number;
    bloodSugar: number;
    pulse: number;
  };
}

function toLocalDateAndTime(rawDate: string): {date: string; time: string} {
  const s = String(rawDate || '').trim();
  // Apple Health format: "2026-12-10 08:30:00 +0300"
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
  if (m) {
    return {date: m[1], time: m[2]};
  }
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    return {
      date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
    };
  }
  return {date: normalizeDateStr(s), time: nowTime()};
}

function createEmptyHealthEntry(
  date: string,
  time: string,
  source: HealthEntry['source'],
  notes = '',
): HealthEntry {
  return {
    id: uid(),
    date,
    time,
    steps: '',
    blood_sugar: '',
    sugar_context: '',
    bp_sys: '',
    bp_dia: '',
    pulse: '',
    arm: 'Л',
    weight: '',
    shoulders: '',
    waist: '',
    hips: '',
    notes,
    source,
  };
}

/**
 * Parses Apple Health export.xml (streamed via regex to handle multi-megabyte XML exports quickly),
 * Google Health Connect / Google Fit JSON, CSV exports, or iOS Shortcuts JSON payloads.
 */
export function parseHealthExportText(
  rawText: string,
  sourceHint: HealthEntry['source'] = 'apple_health',
): HealthImportSummary {
  const text = rawText.trim();
  const counts = {stepsDays: 0, weight: 0, bloodPressure: 0, bloodSugar: 0, pulse: 0};

  // 1. JSON format (iOS Shortcuts / Health Connect / NutriCalc Health JSON)
  if (text.startsWith('{') || text.startsWith('[')) {
    const parsed = JSON.parse(text) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as {records?: unknown[]}).records)
        ? (parsed as {records: unknown[]}).records
        : Array.isArray((parsed as {data?: unknown[]}).data)
          ? (parsed as {data: unknown[]}).data
          : [parsed];

    const entries: HealthEntry[] = [];
    for (const raw of arr) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      const dtInfo = toLocalDateAndTime(
        String(r.date || r.timestamp || r.startDate || r.time || new Date().toISOString()),
      );
      const date = r.date && /^\d{4}-\d{2}-\d{2}$/.test(String(r.date)) ? String(r.date) : dtInfo.date;
      const time = r.time && /^\d{2}:\d{2}/.test(String(r.time)) ? String(r.time).slice(0, 5) : dtInfo.time;

      const entry = createEmptyHealthEntry(
        date,
        time,
        sourceHint,
        String(r.notes || 'Синхронизация «Здоровье»'),
      );

      const steps = Number(r.steps ?? r.stepCount ?? r.Steps ?? 0);
      const weight = Number(r.weight ?? r.bodyMass ?? r.Weight ?? 0);
      const sys = Number(r.bp_sys ?? r.systolic ?? r.sys ?? 0);
      const dia = Number(r.bp_dia ?? r.diastolic ?? r.dia ?? 0);
      const pulse = Number(r.pulse ?? r.heartRate ?? r.bpm ?? 0);
      let sugar = Number(r.blood_sugar ?? r.bloodGlucose ?? r.glucose ?? 0);
      if (sugar > 35) {
        // Convert mg/dL -> mmol/L
        sugar = Number((sugar / 18.0182).toFixed(1));
      }

      if (steps > 0) {
        entry.steps = Math.round(steps);
        counts.stepsDays++;
      }
      if (weight > 0) {
        entry.weight = Number(weight.toFixed(1));
        counts.weight++;
      }
      if (sys > 0 && dia > 0) {
        entry.bp_sys = Math.round(sys);
        entry.bp_dia = Math.round(dia);
        counts.bloodPressure++;
      }
      if (pulse > 0) {
        entry.pulse = Math.round(pulse);
        counts.pulse++;
      }
      if (sugar > 0) {
        entry.blood_sugar = Number(sugar.toFixed(1));
        entry.sugar_context = String(r.sugar_context || 'Натощак');
        counts.bloodSugar++;
      }

      if (
        entry.steps ||
        entry.weight ||
        (entry.bp_sys && entry.bp_dia) ||
        entry.pulse ||
        entry.blood_sugar
      ) {
        entries.push(entry);
      }
    }

    return {entries, counts};
  }

  // 2. Apple Health export.xml
  if (text.includes('<HealthData') || text.includes('HKQuantityTypeIdentifier')) {
    const stepsByDay = new Map<string, number>();
    const bpSysList: Array<{date: string; time: string; val: number}> = [];
    const bpDiaList: Array<{date: string; time: string; val: number}> = [];
    const entries: HealthEntry[] = [];

    const recordRegex = /<Record\s+([^>]+?)\/?>/g;
    const attrRegex = /(\w+)="([^"]*)"/g;
    let match: RegExpExecArray | null;

    // Only import last 90 days to keep sync fast & relevant
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 90);
    const cutoffStr = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;

    while ((match = recordRegex.exec(text)) !== null) {
      const attrs: Record<string, string> = {};
      let aMatch: RegExpExecArray | null;
      attrRegex.lastIndex = 0;
      while ((aMatch = attrRegex.exec(match[1])) !== null) {
        attrs[aMatch[1]] = aMatch[2];
      }

      const type = attrs.type || '';
      const val = Number(attrs.value);
      if (!type || isNaN(val) || val <= 0) continue;

      const {date, time} = toLocalDateAndTime(attrs.startDate || attrs.creationDate || '');
      if (!date || date < cutoffStr) continue;

      if (type === 'HKQuantityTypeIdentifierStepCount') {
        stepsByDay.set(date, (stepsByDay.get(date) || 0) + val);
      } else if (type === 'HKQuantityTypeIdentifierBodyMass') {
        const kg = attrs.unit === 'lb' ? val * 0.453592 : val;
        const e = createEmptyHealthEntry(date, time, 'apple_health', 'Apple Health: вес');
        e.weight = Number(kg.toFixed(1));
        entries.push(e);
        counts.weight++;
      } else if (type === 'HKQuantityTypeIdentifierBloodPressureSystolic') {
        bpSysList.push({date, time, val: Math.round(val)});
      } else if (type === 'HKQuantityTypeIdentifierBloodPressureDiastolic') {
        bpDiaList.push({date, time, val: Math.round(val)});
      } else if (type === 'HKQuantityTypeIdentifierBloodGlucose') {
        const mmol = attrs.unit && attrs.unit.toLowerCase().includes('mg') ? val / 18.0182 : val;
        const e = createEmptyHealthEntry(date, time, 'apple_health', 'Apple Health: глюкоза');
        e.blood_sugar = Number(mmol.toFixed(1));
        e.sugar_context = 'Из Здоровья';
        entries.push(e);
        counts.bloodSugar++;
      }
    }

    // Aggregate daily steps
    for (const [date, steps] of stepsByDay.entries()) {
      const e = createEmptyHealthEntry(date, '23:55', 'apple_health', 'Apple Health: шаги');
      e.steps = Math.round(steps);
      entries.push(e);
      counts.stepsDays++;
    }

    // Pair systolic & diastolic by date+time
    const diaMap = new Map<string, number>();
    for (const d of bpDiaList) {
      diaMap.set(`${d.date}_${d.time}`, d.val);
    }
    for (const s of bpSysList) {
      const dia = diaMap.get(`${s.date}_${s.time}`);
      if (dia) {
        const e = createEmptyHealthEntry(s.date, s.time, 'apple_health', 'Apple Health: АД');
        e.bp_sys = s.val;
        e.bp_dia = dia;
        entries.push(e);
        counts.bloodPressure++;
      }
    }

    return {entries, counts};
  }

  // 3. CSV format (Date, Steps, Weight, SYS, DIA, Pulse, Glucose)
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('Неизвестный формат файла. Поддерживаются Apple Health XML, JSON и CSV.');
  }

  const sep = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0].split(sep).map((h) => h.trim().toLowerCase().replace(/"/g, ''));
  const entries: HealthEntry[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(sep).map((c) => c.trim().replace(/"/g, ''));
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] || '';
    });

    const rawDt = row.date || row['дата'] || row.time || row.timestamp || '';
    const {date, time} = toLocalDateAndTime(rawDt);
    if (!date) continue;

    const e = createEmptyHealthEntry(date, time, sourceHint, 'Импорт CSV «Здоровье»');
    const steps = Number(row.steps || row['шаги'] || row['step count'] || 0);
    const weight = Number(row.weight || row['вес'] || row['weight (kg)'] || 0);
    const sys = Number(row.sys || row.bp_sys || row.systolic || row['систолическое'] || 0);
    const dia = Number(row.dia || row.bp_dia || row.diastolic || row['диастолическое'] || 0);
    const pulse = Number(row.pulse || row['пульс'] || row.heart_rate || 0);
    let sugar = Number(row.blood_sugar || row.glucose || row['сахар'] || row['глюкоза'] || 0);
    if (sugar > 35) sugar = Number((sugar / 18.0182).toFixed(1));

    if (steps > 0) {
      e.steps = Math.round(steps);
      counts.stepsDays++;
    }
    if (weight > 0) {
      e.weight = Number(weight.toFixed(1));
      counts.weight++;
    }
    if (sys > 0 && dia > 0) {
      e.bp_sys = Math.round(sys);
      e.bp_dia = Math.round(dia);
      counts.bloodPressure++;
    }
    if (pulse > 0) {
      e.pulse = Math.round(pulse);
      counts.pulse++;
    }
    if (sugar > 0) {
      e.blood_sugar = Number(sugar.toFixed(1));
      e.sugar_context = 'Из Здоровья';
      counts.bloodSugar++;
    }

    if (e.steps || e.weight || (e.bp_sys && e.bp_dia) || e.pulse || e.blood_sugar) {
      entries.push(e);
    }
  }

  return {entries, counts};
}

export function mergeHealthEntries(existing: HealthEntry[], incoming: HealthEntry[]): {
  merged: HealthEntry[];
  addedCount: number;
} {
  const sig = (e: HealthEntry) =>
    `${normalizeDateStr(e.date)}_${e.time || ''}_${e.steps || ''}_${e.weight || ''}_${e.bp_sys || ''}_${e.bp_dia || ''}_${e.blood_sugar || ''}`;

  const seen = new Set(existing.map(sig));
  const toAdd: HealthEntry[] = [];
  for (const item of incoming) {
    const k = sig(item);
    if (!seen.has(k)) {
      seen.add(k);
      toAdd.push(item);
    }
  }
  return {
    merged: [...existing, ...toAdd],
    addedCount: toAdd.length,
  };
}
