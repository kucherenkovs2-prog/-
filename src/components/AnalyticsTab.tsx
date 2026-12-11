import React, {useState} from 'react';
import {Moon, Printer, Sparkles, Sun} from 'lucide-react';
import {GLASS_ML, MICRO_GOALS} from '../constants';
import {AnalyticsPeriod, AppState, NutritionistReport} from '../types';
import {queryAiJson} from '../utils/api';
import {getPevznerObj, getTodayStr, normalizeDateStr, safeParseJsonObj, uid} from '../utils/storage';

interface Props {
  state: AppState;
  onToggleTheme: () => void;
  onPrintDoctorReport: () => void;
  onAddReport: (report: NutritionistReport) => void;
  onShowToast: (msg: string, type?: 'info' | 'error') => void;
}

export const AnalyticsTab: React.FC<Props> = ({
  state,
  onToggleTheme,
  onPrintDoctorReport,
  onAddReport,
  onShowToast,
}) => {
  const [period, setPeriod] = useState<AnalyticsPeriod>('day');
  const [loadingReport, setLoadingReport] = useState(false);

  const daysCount = period === 'day' ? 1 : period === 'week' ? 7 : 30;
  const today = new Date();
  const dateList: string[] = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    dateList.push(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    );
  }

  const periodDiary = state.diary.filter((d) => dateList.includes(normalizeDateStr(d.date)));
  const periodWater = state.water.filter((w) => dateList.includes(normalizeDateStr(w.date)));
  const periodHealth = state.health.filter((h) => dateList.includes(normalizeDateStr(h.date)));
  const activeDaysSet = new Set([
    ...periodDiary.map((d) => normalizeDateStr(d.date)),
    ...periodWater.map((w) => normalizeDateStr(w.date)),
  ]);
  const divisor = period === 'day' ? 1 : Math.max(1, activeDaysSet.size);

  const sumField = <T extends Record<string, unknown>>(arr: T[], k: keyof T) =>
    arr.reduce((acc, item) => acc + (Number(item[k]) || 0), 0);

  const avgKcal = Math.round(sumField(periodDiary as unknown as Record<string, unknown>[], 'kcal') / divisor);
  const avgProt = Math.round(sumField(periodDiary as unknown as Record<string, unknown>[], 'protein') / divisor);
  const avgWater = Math.round(sumField(periodWater as unknown as Record<string, unknown>[], 'ml') / divisor);
  const stepsEntries = periodHealth.filter((h) => Number(h.steps) > 0);
  const avgSteps = stepsEntries.length
    ? Math.round(sumField(stepsEntries as unknown as Record<string, unknown>[], 'steps') / stepsEntries.length)
    : 0;

  const p = state.profile;
  const gKcal = Number(p.kcal_goal) || 2365;
  const gP = Number(p.protein_goal) || 177;
  const gWater = Number(p.water_goal) || 2200;

  const checks = [
    {label: 'Калорийность', pct: Math.round((avgKcal / gKcal) * 100), detail: `${avgKcal} / ${gKcal} ккал`},
    {label: 'Белок', pct: Math.round((avgProt / gP) * 100), detail: `${avgProt} / ${gP} г`},
    {label: 'Вода', pct: Math.round((avgWater / gWater) * 100), detail: `${avgWater} / ${gWater} мл`},
    ...MICRO_GOALS.map((m) => {
      const avgVal = Number(
        (sumField(periodDiary as unknown as Record<string, unknown>[], m.key) / divisor).toFixed(1),
      );
      return {label: m.label, pct: Math.round((avgVal / m.goal) * 100), detail: `${avgVal} / ${m.goal} ${m.unit}`};
    }),
  ];

  const achieved = checks.filter((c) => c.pct >= 80);
  const deficits = checks.filter((c) => c.pct < 80).sort((a, b) => a.pct - b.pct);

  const generateReport = async (repPeriod: 'week' | 'month') => {
    setLoadingReport(true);
    try {
      const repDays = repPeriod === 'month' ? 30 : 7;
      const repDates: string[] = [];
      for (let i = repDays - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        repDates.push(
          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
        );
      }
      const dRows = state.diary.filter((x) => repDates.includes(normalizeDateStr(x.date)));
      const wRows = state.water.filter((x) => repDates.includes(normalizeDateStr(x.date)));
      const hRows = state.health.filter((x) => repDates.includes(normalizeDateStr(x.date)));
      const mLogs = state.medicationLogs.filter((x) => repDates.includes(normalizeDateStr(x.date)));
      const dietObj = getPevznerObj(p.pevzner_diet);

      const activeDays = new Set(dRows.map((d) => normalizeDateStr(d.date))).size;
      const div = Math.max(1, activeDays);
      const microsSummary: Record<string, string> = {};
      const deficitList: string[] = [];

      for (const m of MICRO_GOALS) {
        const val = Number(
          (sumField(dRows as unknown as Record<string, unknown>[], m.key) / div).toFixed(1),
        );
        const pct = Math.round((val / m.goal) * 100);
        microsSummary[m.label] = `${val}/${m.goal} ${m.unit} (${pct}%)`;
        if (pct < 75) deficitList.push(`${m.label} (${pct}%)`);
      }

      const prompt = `Ты клинический врач-диетолог. Составь заключение по итогам ${repPeriod === 'month' ? 'месяца (30 дней)' : 'недели (7 дней)'} на русском языке.
Профиль: пол ${p.gender}, возраст ${p.age}, рост ${p.height} см, вес ${p.weight} кг, цель ${p.kcal_goal} ккал (Б ${p.protein_goal}г, Ж ${p.fat_goal}г, У ${p.carbs_goal}г), вода ${p.water_goal} мл.
Диета Певзнера: ${dietObj.title} (${dietObj.desc}).
Питание (${activeDays} активных дней): средние ккал ${Math.round(sumField(dRows as unknown as Record<string, unknown>[], 'kcal') / div)}, Б ${Math.round(sumField(dRows as unknown as Record<string, unknown>[], 'protein') / div)}, Ж ${Math.round(sumField(dRows as unknown as Record<string, unknown>[], 'fat') / div)}, У ${Math.round(sumField(dRows as unknown as Record<string, unknown>[], 'carbs') / div)}.
Вода: ${Math.round(sumField(wRows as unknown as Record<string, unknown>[], 'ml') / Math.max(1, new Set(wRows.map((w) => normalizeDateStr(w.date))).size))} мл/день.
Микронутриенты: ${JSON.stringify(microsSummary)}.
Записи здоровья: ${JSON.stringify(hRows.slice(-20))}.
Приём препаратов: принято ${mLogs.filter((l) => l.status === 'taken').length}, пропущено ${mLogs.filter((l) => l.status === 'skipped').length}.
Верни строго JSON:
{"score":82,"title":"Заключение диетолога","overall_assessment":"...","macro_balance_comment":"...","pevzner_compliance":"...","health_dynamics_comment":"...","recommendations":["...","...","..."],"deficits":${JSON.stringify(deficitList.slice(0, 6))}}`;

      const r = await queryAiJson<{
        score?: number;
        title?: string;
        overall_assessment?: string;
        macro_balance_comment?: string;
        pevzner_compliance?: string;
        health_dynamics_comment?: string;
        recommendations?: string[];
        deficits?: string[];
      }>({prompt});

      const fullSummary = [
        r.overall_assessment || '',
        r.macro_balance_comment ? `\n\nКБЖУ и вода: ${r.macro_balance_comment}` : '',
        r.pevzner_compliance ? `\n\nРежим питания (Певзнер): ${r.pevzner_compliance}` : '',
        r.health_dynamics_comment ? `\n\nПоказатели здоровья: ${r.health_dynamics_comment}` : '',
      ]
        .join('')
        .trim();

      onAddReport({
        id: uid(),
        date: getTodayStr(),
        period: repPeriod,
        score: Math.max(0, Math.min(100, Math.round(Number(r.score) || 75))),
        title: String(
          r.title ||
            (repPeriod === 'month'
              ? 'Заключение диетолога за месяц'
              : 'Заключение диетолога за неделю'),
        ),
        summary_text: fullSummary,
        recommendations_json: JSON.stringify(Array.isArray(r.recommendations) ? r.recommendations : []),
        deficits_json: JSON.stringify(
          Array.isArray(r.deficits) ? r.deficits : deficitList.slice(0, 6),
        ),
      });
      onShowToast('Заключение диетолога готово');
    } catch (e: unknown) {
      onShowToast(e instanceof Error ? e.message : 'Ошибка генерации отчёта', 'error');
    } finally {
      setLoadingReport(false);
    }
  };

  const reps = [...state.reports].reverse();
  const latest = reps[0];
  const latestRecs = latest
    ? safeParseJsonObj<string[]>(latest.recommendations_json, [])
    : [];
  const latestDefs = latest ? safeParseJsonObj<string[]>(latest.deficits_json, []) : [];

  return (
    <section className="max-w-5xl mx-auto w-full px-4 safe-top space-y-4 pb-6">
      <div className="flex flex-wrap items-center justify-between pt-2 gap-2">
        <div className="flex items-center gap-2">
          <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Прогресс
          </h1>
          <button
            onClick={onPrintDoctorReport}
            className="min-w-[40px] min-h-[40px] rounded-full app-card flex items-center justify-center"
            title="Отчёт для врача (PDF)"
          >
            <Printer className="w-4 h-4" />
          </button>
          <button
            onClick={onToggleTheme}
            className="min-w-[40px] min-h-[40px] rounded-full app-card flex items-center justify-center"
          >
            {p.theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>

        <div className="ml-auto flex app-card p-1 text-xs font-bold">
          {[
            {k: 'day' as AnalyticsPeriod, l: 'День'},
            {k: 'week' as AnalyticsPeriod, l: 'Неделя'},
            {k: 'month' as AnalyticsPeriod, l: 'Месяц'},
          ].map((b) => (
            <button
              key={b.k}
              onClick={() => setPeriod(b.k)}
              className={`px-3 py-1.5 rounded-xl transition ${
                period === b.k
                  ? 'bg-[#69e761] text-black'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {b.l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 font-num">
        <div className="app-card p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Средн. калории</div>
          <div className="text-lg font-extrabold mt-0.5">{avgKcal}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">цель {gKcal} ккал</div>
        </div>
        <div className="app-card p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Средн. белок</div>
          <div className="text-lg font-extrabold text-emerald-600 dark:text-[#69e761] mt-0.5">
            {avgProt} г
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">цель {gP} г</div>
        </div>
        <div className="app-card p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Средн. вода</div>
          <div className="text-lg font-extrabold text-sky-600 dark:text-sky-400 mt-0.5">
            {avgWater} мл
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {Math.floor(avgWater / GLASS_ML)} стак./день
          </div>
        </div>
        <div className="app-card p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Активность</div>
          <div className="text-lg font-extrabold mt-0.5">
            {avgSteps ? avgSteps.toLocaleString('ru-RU') : `${activeDaysSet.size}/${daysCount}`}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {avgSteps ? 'шагов в день' : 'дней с записями'}
          </div>
        </div>
      </div>

      {/* AI Dietitian Report */}
      <div className="app-card p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-extrabold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-500" />
              <span>Заключение диетолога (ИИ)</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Анализ питания, витаминов, здоровья, лекарств и диеты Певзнера
            </div>
          </div>
          <button
            onClick={onPrintDoctorReport}
            className="px-3 py-1.5 rounded-xl app-surface-subtle text-[11px] font-bold text-emerald-600 dark:text-[#69e761] shrink-0"
          >
            Для врача
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => generateReport('week')}
            disabled={loadingReport}
            className="min-h-[42px] rounded-xl bg-[#69e761] text-black font-extrabold text-xs disabled:opacity-60"
          >
            Итоги недели
          </button>
          <button
            onClick={() => generateReport('month')}
            disabled={loadingReport}
            className="min-h-[42px] rounded-xl app-surface-subtle font-bold text-xs disabled:opacity-60"
          >
            Итоги месяца
          </button>
        </div>

        {loadingReport ? (
          <div className="p-4 rounded-xl app-surface-subtle text-center text-xs text-emerald-600 dark:text-[#69e761] font-bold">
            Формирую персональное заключение...
          </div>
        ) : latest ? (
          <div className="p-3.5 rounded-2xl app-surface-subtle space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-extrabold text-sm">{latest.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {normalizeDateStr(latest.date)} · {latest.period === 'month' ? '30 дней' : '7 дней'}
                </div>
              </div>
              <div className="font-extrabold text-sm text-emerald-600 dark:text-[#69e761] font-num">
                {latest.score}/100
              </div>
            </div>
            <div className="leading-relaxed whitespace-pre-line">{latest.summary_text}</div>
            {latestDefs.length > 0 && (
              <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                Дефициты: {latestDefs.join(' · ')}
              </div>
            )}
            {latestRecs.length > 0 && (
              <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300 pt-1">
                {latestRecs.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Нажмите «Итоги недели» или «Итоги месяца», чтобы получить персональный разбор.
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="app-card p-4 space-y-2.5">
          <h3 className="text-xs font-extrabold text-emerald-600 dark:text-[#69e761]">
            Достигнуто (в норме ≥ 80%)
          </h3>
          {achieved.length ? (
            <div className="space-y-2 text-xs font-num">
              {achieved.map((a) => (
                <div key={a.label} className="flex justify-between py-1">
                  <span className="font-semibold">{a.label}</span>
                  <span className="font-extrabold text-emerald-600 dark:text-[#69e761]">
                    {a.pct}%
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-400">Пока нет показателей ≥ 80%</div>
          )}
        </div>

        <div className="app-card p-4 space-y-2.5">
          <h3 className="text-xs font-extrabold text-amber-600 dark:text-amber-400">
            Не хватает (дефицит)
          </h3>
          {deficits.length ? (
            <div className="space-y-2 text-xs font-num">
              {deficits.slice(0, 12).map((d) => (
                <div key={d.label} className="flex justify-between py-1 gap-2">
                  <span className="font-semibold">{d.label}</span>
                  <span className="font-extrabold text-amber-600 dark:text-amber-400">
                    {d.pct}% ({d.detail})
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-emerald-600 font-bold">Все показатели в норме!</div>
          )}
        </div>
      </div>

      <div className="app-card p-4 space-y-3">
        <h3 className="text-sm font-bold">Динамика калорий</h3>
        <div className="space-y-3 font-num">
          {dateList.slice(-7).map((dt) => {
            const dayKcal = Math.round(
              sumField(
                periodDiary.filter((d) => normalizeDateStr(d.date) === dt) as unknown as Record<
                  string,
                  unknown
                >[],
                'kcal',
              ),
            );
            const pct = Math.min(100, Math.round((dayKcal / gKcal) * 100));
            return (
              <div key={dt} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold">{dt.split('-').reverse().join('.')}</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {dayKcal} / {gKcal} ккал
                  </span>
                </div>
                <div className="w-full h-1.5 app-surface-subtle rounded-full overflow-hidden">
                  <div className="h-full bg-[#69e761] rounded-full" style={{width: `${pct}%`}} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
