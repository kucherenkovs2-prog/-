import React, {useEffect, useState} from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  FileUp,
  Moon,
  Printer,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import {
  AppState,
  BodyMetricKey,
  ChartPeriod,
  HealthEntry,
  HealthSubtab,
} from '../types';
import {parseHealthExportText} from '../utils/healthSync';
import {
  formatDateHeader,
  formatShortRuDate,
  normalizeDateStr,
  nowTime,
  uid,
} from '../utils/storage';

interface Props {
  state: AppState;
  activeDate: string;
  selectedDateOffset: number;
  onChangeDate: (delta: number) => void;
  onToggleTheme: () => void;
  onAddHealthEntry: (entry: HealthEntry) => void;
  onImportHealthEntries: (entries: HealthEntry[], summaryText: string) => void;
  onDeleteHealthEntry: (id: string) => void;
  onPrintDoctorReport: () => void;
  onShowToast: (msg: string, type?: 'info' | 'error') => void;
}

export const HealthTab: React.FC<Props> = ({
  state,
  activeDate,
  selectedDateOffset,
  onChangeDate,
  onToggleTheme,
  onAddHealthEntry,
  onImportHealthEntries,
  onDeleteHealthEntry,
  onPrintDoctorReport,
  onShowToast,
}) => {
  const [subtab, setSubtab] = useState<HealthSubtab>('pressure');
  const [periods, setPeriods] = useState<Record<HealthSubtab, ChartPeriod>>({
    pressure: 'week',
    sugar: 'week',
    body: 'week',
  });

  // Blood Pressure form
  const [bpDate, setBpDate] = useState(activeDate);
  const [bpTime, setBpTime] = useState(nowTime());
  const [bpSys, setBpSys] = useState('120');
  const [bpDia, setBpDia] = useState('80');
  const [bpPulse, setBpPulse] = useState('');
  const [bpArm, setBpArm] = useState<'Л' | 'П'>('Л');
  const [bpNotes, setBpNotes] = useState('');
  const [bpViewMode, setBpViewMode] = useState<'cards' | 'table'>('cards');

  // Blood Sugar form
  const [sgDate, setSgDate] = useState(activeDate);
  const [sgTime, setSgTime] = useState(nowTime());
  const [sgValue, setSgValue] = useState(5.2);
  const [sgContext, setSgContext] = useState('Натощак');
  const [sgNotes, setSgNotes] = useState('');

  // Body form
  const [bdDate, setBdDate] = useState(activeDate);
  const [bdTime, setBdTime] = useState(nowTime());
  const [bdSteps, setBdSteps] = useState('');
  const [bdWeight, setBdWeight] = useState('');
  const [bdShoulders, setBdShoulders] = useState('');
  const [bdWaist, setBdWaist] = useState('');
  const [bdHips, setBdHips] = useState('');
  const [bdNotes, setBdNotes] = useState('');
  const [bodyMetric, setBodyMetric] = useState<BodyMetricKey>('weight');

  // Phone "Здоровье" Sync Modal
  const [showHealthSyncModal, setShowHealthSyncModal] = useState(false);
  const [pasteText, setPasteText] = useState('');

  useEffect(() => {
    setBpDate(activeDate);
    setSgDate(activeDate);
    setBdDate(activeDate);
    const t = nowTime();
    setBpTime(t);
    setSgTime(t);
    setBdTime(t);
  }, [activeDate]);

  const sortedHealth = [...state.health].sort((a, b) =>
    `${normalizeDateStr(a.date)} ${a.time || '00:00'}`.localeCompare(
      `${normalizeDateStr(b.date)} ${b.time || '00:00'}`,
    ),
  );

  const filterByPeriod = (records: HealthEntry[], period: ChartPeriod) => {
    const days = period === 'year' ? 365 : period === 'month' ? 30 : 7;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - (days - 1));
    const cutoffStr = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
    return records.filter((r) => normalizeDateStr(r.date) >= cutoffStr);
  };

  const getBpCategory = (sys: number, dia: number) => {
    if (sys >= 140 || dia >= 90)
      return {label: 'Повышенное', text: 'text-rose-500', bg: 'bg-rose-500/15'};
    if (sys >= 130 || dia >= 85)
      return {label: 'Высокое норм.', text: 'text-amber-500', bg: 'bg-amber-500/15'};
    return {
      label: 'Норма',
      text: 'text-emerald-600 dark:text-[#69e761]',
      bg: 'bg-emerald-500/15',
    };
  };

  const handleSaveBp = () => {
    const sys = Number(bpSys);
    const dia = Number(bpDia);
    if (!sys || !dia) return onShowToast('Укажите верхнее и нижнее давление', 'error');
    onAddHealthEntry({
      id: uid(),
      date: bpDate || activeDate,
      time: bpTime || nowTime(),
      steps: '',
      blood_sugar: '',
      sugar_context: '',
      bp_sys: sys,
      bp_dia: dia,
      pulse: bpPulse ? Number(bpPulse) : '',
      arm: bpArm,
      weight: '',
      shoulders: '',
      waist: '',
      hips: '',
      notes: bpNotes.trim(),
      source: 'manual',
    });
    setBpNotes('');
  };

  const handleSaveSugar = () => {
    if (!sgValue || sgValue <= 0) return onShowToast('Укажите уровень глюкозы', 'error');
    onAddHealthEntry({
      id: uid(),
      date: sgDate || activeDate,
      time: sgTime || nowTime(),
      steps: '',
      blood_sugar: Number(sgValue.toFixed(1)),
      sugar_context: sgContext,
      bp_sys: '',
      bp_dia: '',
      pulse: '',
      arm: '',
      weight: '',
      shoulders: '',
      waist: '',
      hips: '',
      notes: sgNotes.trim(),
      source: 'manual',
    });
    setSgNotes('');
  };

  const handleSaveBody = () => {
    if (!bdSteps && !bdWeight && !bdShoulders && !bdWaist && !bdHips) {
      return onShowToast('Заполните хотя бы одно поле тела или шагов', 'error');
    }
    onAddHealthEntry({
      id: uid(),
      date: bdDate || activeDate,
      time: bdTime || nowTime(),
      steps: bdSteps ? Number(bdSteps) : '',
      blood_sugar: '',
      sugar_context: '',
      bp_sys: '',
      bp_dia: '',
      pulse: '',
      arm: '',
      weight: bdWeight ? Number(bdWeight) : '',
      shoulders: bdShoulders ? Number(bdShoulders) : '',
      waist: bdWaist ? Number(bdWaist) : '',
      hips: bdHips ? Number(bdHips) : '',
      notes: bdNotes.trim(),
      source: 'manual',
    });
    setBdSteps('');
    setBdWeight('');
    setBdShoulders('');
    setBdWaist('');
    setBdHips('');
    setBdNotes('');
  };

  const handleHealthFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const {entries, counts} = parseHealthExportText(
          text,
          file.name.endsWith('.xml') ? 'apple_health' : 'health_connect',
        );
        if (!entries.length) {
          onShowToast('В файле не найдено подходящих записей за последние 90 дней', 'error');
          return;
        }
        const summary = `Шаги: ${counts.stepsDays} дн., Вес: ${counts.weight}, АД: ${counts.bloodPressure}, Сахар: ${counts.bloodSugar}`;
        onImportHealthEntries(entries, summary);
        setShowHealthSyncModal(false);
      } catch (err: unknown) {
        onShowToast(err instanceof Error ? err.message : 'Ошибка разбора файла', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePasteImport = async (fromClipboard: boolean) => {
    try {
      const text = fromClipboard ? await navigator.clipboard.readText() : pasteText;
      if (!text.trim()) return onShowToast('Буфер пуст', 'error');
      const {entries, counts} = parseHealthExportText(text, 'shortcut');
      if (!entries.length) {
        return onShowToast('Не распознаны показатели здоровья в тексте', 'error');
      }
      const summary = `Шаги: ${counts.stepsDays}, Вес: ${counts.weight}, АД: ${counts.bloodPressure}, Сахар: ${counts.bloodSugar}`;
      onImportHealthEntries(entries, summary);
      setPasteText('');
      setShowHealthSyncModal(false);
    } catch (err: unknown) {
      onShowToast(
        err instanceof Error ? err.message : 'Не удалось прочитать данные из буфера',
        'error',
      );
    }
  };

  // Blood Pressure computed
  const allBp = sortedHealth.filter((h) => Number(h.bp_sys) > 0 && Number(h.bp_dia) > 0);
  const lastBp = allBp[allBp.length - 1];
  const liveSys = Number(bpSys) || 0;
  const liveDia = Number(bpDia) || 0;
  const liveMap = liveSys && liveDia ? Math.round((liveSys + 2 * liveDia) / 3) : 0;
  const liveCat = getBpCategory(liveSys, liveDia);
  const bpChartData = filterByPeriod(allBp, periods.pressure);

  // Sugar computed
  const allSg = sortedHealth.filter((h) => Number(h.blood_sugar) > 0);
  const lastSg = allSg[allSg.length - 1];
  const weekSg = filterByPeriod(allSg, 'week');
  const avgSg7 = weekSg.length
    ? (weekSg.reduce((s, x) => s + Number(x.blood_sugar), 0) / weekSg.length).toFixed(1)
    : null;
  const sgChartData = filterByPeriod(allSg, periods.sugar);

  // Body computed
  const daySteps = sortedHealth
    .filter((h) => normalizeDateStr(h.date) === activeDate)
    .reduce((s, h) => s + (Number(h.steps) || 0), 0);
  const lastWith = (key: BodyMetricKey) => {
    for (let i = sortedHealth.length - 1; i >= 0; i--) {
      if (Number(sortedHealth[i][key]) > 0) return sortedHealth[i];
    }
    return null;
  };
  const firstWith = (key: BodyMetricKey) => {
    for (let i = 0; i < sortedHealth.length; i++) {
      if (Number(sortedHealth[i][key]) > 0) return sortedHealth[i];
    }
    return null;
  };
  const lastWeight = lastWith('weight');
  const bodyChartData = filterByPeriod(
    sortedHealth.filter((h) => Number(h[bodyMetric]) > 0),
    periods.body,
  );
  const bodyHist = sortedHealth.filter(
    (h) =>
      Number(h.steps) > 0 ||
      Number(h.weight) > 0 ||
      Number(h.shoulders) > 0 ||
      Number(h.waist) > 0 ||
      Number(h.hips) > 0,
  );

  const shortcutTemplateUrl = `${typeof window !== 'undefined' ? window.location.origin + window.location.pathname : ''}?health_sync={"steps":8500,"weight":74.5,"bp_sys":120,"bp_dia":80,"pulse":68,"blood_sugar":5.3}`;

  return (
    <section className="max-w-5xl mx-auto w-full px-4 safe-top space-y-4 pb-6">
      <div className="flex flex-wrap items-center justify-between pt-2 gap-2">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Здоровье
          </h1>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Давление · глюкоза · тело · «Здоровье»
          </div>
        </div>
        <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5">
          <button
            onClick={() => setShowHealthSyncModal(true)}
            className="min-h-[40px] px-3 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-[#69e761] text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap"
            title="Синхронизация с Apple Health / Google Здоровье"
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Синхр. «Здоровье»</span>
            <span className="sm:hidden">Здоровье</span>
          </button>
          <button
            onClick={onPrintDoctorReport}
            className="min-w-[40px] min-h-[40px] rounded-full app-card flex items-center justify-center text-slate-700 dark:text-white"
            title="Отчёт для врача (PDF / Печать)"
          >
            <Printer className="w-4 h-4" />
          </button>
          <button
            onClick={() => onChangeDate(-1)}
            className="min-w-[36px] min-h-[40px] rounded-full app-card flex items-center justify-center text-slate-700 dark:text-white"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-[11px] font-extrabold text-emerald-600 dark:text-[#69e761] hidden sm:inline">
            {formatDateHeader(selectedDateOffset)}
          </span>
          <button
            onClick={() => onChangeDate(1)}
            className="min-w-[36px] min-h-[40px] rounded-full app-card flex items-center justify-center text-slate-700 dark:text-white"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={onToggleTheme}
            className="min-w-[40px] min-h-[40px] rounded-full app-card flex items-center justify-center text-slate-700 dark:text-white"
          >
            {state.profile.theme === 'light' ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Sun className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Subtabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 app-card text-xs font-bold">
        {[
          {id: 'pressure' as HealthSubtab, label: '💓 Давление'},
          {id: 'sugar' as HealthSubtab, label: '🩸 Сахар'},
          {id: 'body' as HealthSubtab, label: '📏 Тело'},
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubtab(t.id)}
            className={`min-h-[40px] rounded-xl transition ${
              subtab === t.id
                ? 'bg-[#69e761] text-black font-extrabold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. PRESSURE */}
      {subtab === 'pressure' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5 font-num">
            <div className="app-card p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Последнее АД</div>
              <div
                className={`text-lg font-extrabold mt-0.5 ${
                  lastBp
                    ? getBpCategory(Number(lastBp.bp_sys), Number(lastBp.bp_dia)).text
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {lastBp ? `${lastBp.bp_sys}/${lastBp.bp_dia}` : '—'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lastBp ? `${formatShortRuDate(lastBp.date)} ${lastBp.time}` : 'нет записей'}
              </div>
            </div>
            <div className="app-card p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Ср. АД</div>
              <div className="text-lg font-extrabold text-sky-600 dark:text-sky-400 mt-0.5">
                {lastBp
                  ? Math.round((Number(lastBp.bp_sys) + 2 * Number(lastBp.bp_dia)) / 3)
                  : '—'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lastBp
                  ? getBpCategory(Number(lastBp.bp_sys), Number(lastBp.bp_dia)).label
                  : 'мм рт. ст.'}
              </div>
            </div>
            <div className="app-card p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Пульс</div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                {lastBp && Number(lastBp.pulse) > 0 ? lastBp.pulse : '—'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                уд/мин · Рука {lastBp?.arm || 'Л'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 app-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-emerald-600 dark:text-[#69e761]">
                  Новое измерение АД
                </span>
                <span className={`text-[11px] font-bold ${liveCat.text} font-num`}>
                  Ср.АД: {liveMap} · {liveCat.label}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="text-slate-500 dark:text-slate-400">
                  Дата
                  <input
                    type="date"
                    value={bpDate}
                    onChange={(e) => setBpDate(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold text-slate-900 dark:text-white outline-none"
                  />
                </label>
                <label className="text-slate-500 dark:text-slate-400">
                  Время
                  <input
                    type="time"
                    value={bpTime}
                    onChange={(e) => setBpTime(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold text-slate-900 dark:text-white outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-num">
                <label className="text-slate-500 dark:text-slate-400">
                  SYS
                  <input
                    type="number"
                    inputMode="numeric"
                    value={bpSys}
                    onChange={(e) => setBpSys(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 text-base text-center font-extrabold text-slate-900 dark:text-white outline-none"
                  />
                </label>
                <label className="text-slate-500 dark:text-slate-400">
                  DIA
                  <input
                    type="number"
                    inputMode="numeric"
                    value={bpDia}
                    onChange={(e) => setBpDia(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 text-base text-center font-extrabold text-slate-900 dark:text-white outline-none"
                  />
                </label>
                <label className="text-slate-500 dark:text-slate-400">
                  Пульс
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="70"
                    value={bpPulse}
                    onChange={(e) => setBpPulse(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 text-base text-center font-extrabold text-slate-900 dark:text-white outline-none"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Рука:</span>
                <div className="grid grid-cols-2 gap-1.5 app-surface-subtle p-1 rounded-xl font-bold w-44">
                  {(['Л', 'П'] as const).map((arm) => (
                    <button
                      key={arm}
                      type="button"
                      onClick={() => setBpArm(arm)}
                      className={`py-1.5 rounded-lg ${
                        bpArm === arm
                          ? 'bg-[#69e761] text-black'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {arm === 'Л' ? 'Левая (Л)' : 'Правая (П)'}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={2}
                value={bpNotes}
                onChange={(e) => setBpNotes(e.target.value)}
                placeholder="Комментарий: самочувствие, покой или после нагрузки..."
                className="w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs text-slate-900 dark:text-white outline-none"
              />

              <button
                onClick={handleSaveBp}
                className="w-full min-h-[44px] rounded-2xl bg-[#69e761] text-black font-extrabold text-xs active:scale-[0.98] transition"
              >
                Сохранить давление
              </button>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="app-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                      График давления
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Синий: SYS · Фиолетовый: DIA
                    </div>
                  </div>
                  <div className="flex app-surface-subtle p-1 rounded-xl text-[11px] font-bold">
                    {(['week', 'month', 'year'] as ChartPeriod[]).map((per) => (
                      <button
                        key={per}
                        onClick={() => setPeriods((prev) => ({...prev, pressure: per}))}
                        className={`px-2.5 py-1 rounded-lg ${
                          periods.pressure === per
                            ? 'bg-[#69e761] text-black'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {per === 'week' ? 'Неделя' : per === 'month' ? 'Месяц' : 'Год'}
                      </button>
                    ))}
                  </div>
                </div>

                <DualLineChart data={bpChartData} />
              </div>

              <div className="app-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                    Дневник и отчёт АД
                  </span>
                  <div className="flex app-surface-subtle p-0.5 rounded-xl text-[11px] font-bold">
                    <button
                      onClick={() => setBpViewMode('cards')}
                      className={`px-2.5 py-1 rounded-lg ${
                        bpViewMode === 'cards'
                          ? 'bg-[#69e761] text-black'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Дневник
                    </button>
                    <button
                      onClick={() => setBpViewMode('table')}
                      className={`px-2.5 py-1 rounded-lg ${
                        bpViewMode === 'table'
                          ? 'bg-[#69e761] text-black'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Отчёт
                    </button>
                  </div>
                </div>

                {!allBp.length ? (
                  <div className="text-xs text-slate-400 text-center py-4">
                    Замеров давления пока нет
                  </div>
                ) : bpViewMode === 'table' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] text-left font-num">
                      <thead className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/10">
                        <tr>
                          <th className="py-2 pr-2">Дата</th>
                          <th className="py-2 pr-2">Время</th>
                          <th className="py-2 pr-2">SYS/DIA</th>
                          <th className="py-2 pr-2">Ср.АД</th>
                          <th className="py-2 pr-2">Пульс</th>
                          <th className="py-2">Рука</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/50 dark:divide-white/5">
                        {[...allBp].reverse().slice(0, 30).map((h) => {
                          const cat = getBpCategory(Number(h.bp_sys), Number(h.bp_dia));
                          const map = Math.round(
                            (Number(h.bp_sys) + 2 * Number(h.bp_dia)) / 3,
                          );
                          return (
                            <tr key={h.id}>
                              <td className="py-2 pr-2">{formatShortRuDate(h.date)}</td>
                              <td className="py-2 pr-2 text-slate-500">{h.time}</td>
                              <td className={`py-2 pr-2 font-extrabold ${cat.text}`}>
                                {h.bp_sys}/{h.bp_dia}
                              </td>
                              <td className="py-2 pr-2">{map}</td>
                              <td className="py-2 pr-2">{h.pulse || '—'}</td>
                              <td className="py-2">{h.arm || 'Л'}</td>
                              <td className="py-2 text-right">
                                <button
                                  onClick={() => onDeleteHealthEntry(h.id)}
                                  className="text-slate-400 hover:text-rose-500 px-1"
                                >
                                  ×
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {[...allBp].reverse().slice(0, 25).map((h) => {
                      const cat = getBpCategory(Number(h.bp_sys), Number(h.bp_dia));
                      const map = Math.round((Number(h.bp_sys) + 2 * Number(h.bp_dia)) / 3);
                      return (
                        <div
                          key={h.id}
                          className="p-3 rounded-2xl app-surface-subtle flex items-center justify-between gap-2 font-num"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              <span className={`font-extrabold ${cat.text}`}>
                                {h.bp_sys}/{h.bp_dia}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400 font-normal">
                                · {formatShortRuDate(h.date)} {h.time} · Ср.{map}
                                {h.pulse ? ` · Пульс ${h.pulse}` : ''}
                              </span>
                            </div>
                            {h.notes && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                {h.notes}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => onDeleteHealthEntry(h.id)}
                            className="min-w-[36px] min-h-[36px] text-slate-400 hover:text-rose-500 text-base shrink-0"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. SUGAR */}
      {subtab === 'sugar' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5 font-num">
            <div className="app-card p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Последний</div>
              <div className="text-lg font-extrabold text-emerald-600 dark:text-[#69e761] mt-0.5">
                {lastSg ? lastSg.blood_sugar : '—'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lastSg ? `${formatShortRuDate(lastSg.date)} ${lastSg.time}` : 'ммоль/л'}
              </div>
            </div>
            <div className="app-card p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Средн. (7 дн)</div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                {avgSg7 || '—'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">ммоль/л</div>
            </div>
            <div className="app-card p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Всего замеров</div>
              <div className="text-lg font-extrabold text-sky-600 dark:text-sky-400 mt-0.5">
                {allSg.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">в дневнике</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 app-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-emerald-600 dark:text-[#69e761]">
                  Уровень глюкозы
                </span>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {sgValue < 3.9
                    ? 'Низкий'
                    : sgValue <= 6.1
                      ? 'Норма'
                      : sgValue <= 7.8
                        ? 'Умеренно повышен'
                        : 'Высокий'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="text-slate-500 dark:text-slate-400">
                  Дата
                  <input
                    type="date"
                    value={sgDate}
                    onChange={(e) => setSgDate(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold text-slate-900 dark:text-white outline-none"
                  />
                </label>
                <label className="text-slate-500 dark:text-slate-400">
                  Время
                  <input
                    type="time"
                    value={sgTime}
                    onChange={(e) => setSgTime(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold text-slate-900 dark:text-white outline-none"
                  />
                </label>
              </div>

              <div className="p-3.5 rounded-2xl app-surface-subtle space-y-3 text-center">
                <div className="flex items-center justify-center gap-3 font-num">
                  <button
                    type="button"
                    onClick={() => setSgValue((v) => Math.max(1.5, Number((v - 0.1).toFixed(1))))}
                    className="min-w-[44px] min-h-[44px] rounded-full bg-white/60 dark:bg-white/10 text-lg font-extrabold"
                  >
                    −
                  </button>
                  <div className="flex items-baseline gap-1">
                    <input
                      type="number"
                      step="0.1"
                      value={sgValue}
                      onChange={(e) => setSgValue(Number(e.target.value) || 5.2)}
                      className="w-20 text-center bg-transparent text-3xl font-extrabold outline-none"
                    />
                    <span className="text-xs font-bold text-slate-500">ммоль/л</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSgValue((v) => Math.min(35, Number((v + 0.1).toFixed(1))))}
                    className="min-w-[44px] min-h-[44px] rounded-full bg-white/60 dark:bg-white/10 text-lg font-extrabold"
                  >
                    +
                  </button>
                </div>
                <input
                  type="range"
                  min="2"
                  max="18"
                  step="0.1"
                  value={Math.min(18, Math.max(2, sgValue))}
                  onChange={(e) => setSgValue(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-[11px] font-bold">
                {['Натощак', 'До еды', 'После еды', 'Перед сном'].map((ctx) => (
                  <button
                    key={ctx}
                    type="button"
                    onClick={() => setSgContext(ctx)}
                    className={`min-h-[38px] rounded-xl ${
                      sgContext === ctx
                        ? 'bg-[#69e761] text-black'
                        : 'app-surface-subtle text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {ctx === 'Перед сном' ? 'На ночь' : ctx}
                  </button>
                ))}
              </div>

              <textarea
                rows={2}
                value={sgNotes}
                onChange={(e) => setSgNotes(e.target.value)}
                placeholder="Что ели перед замером, доза препарата..."
                className="w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs outline-none"
              />

              <button
                onClick={handleSaveSugar}
                className="w-full min-h-[44px] rounded-2xl bg-[#69e761] text-black font-extrabold text-xs"
              >
                Сохранить уровень сахара
              </button>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="app-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold">Динамика глюкозы</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Зелёная зона: 3.9 – 6.1 ммоль/л
                    </div>
                  </div>
                  <div className="flex app-surface-subtle p-1 rounded-xl text-[11px] font-bold">
                    {(['week', 'month', 'year'] as ChartPeriod[]).map((per) => (
                      <button
                        key={per}
                        onClick={() => setPeriods((prev) => ({...prev, sugar: per}))}
                        className={`px-2.5 py-1 rounded-lg ${
                          periods.sugar === per
                            ? 'bg-[#69e761] text-black'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {per === 'week' ? 'Неделя' : per === 'month' ? 'Месяц' : 'Год'}
                      </button>
                    ))}
                  </div>
                </div>
                <SingleMetricChart
                  data={sgChartData.map((d) => ({
                    label: formatShortRuDate(d.date),
                    value: Number(d.blood_sugar),
                  }))}
                  band={{min: 3.9, max: 6.1}}
                />
              </div>

              <div className="app-card p-4 space-y-2.5">
                <div className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                  Дневник измерений глюкозы
                </div>
                {!allSg.length ? (
                  <div className="text-xs text-slate-400 text-center py-4">
                    Измерений сахара пока нет
                  </div>
                ) : (
                  [...allSg].reverse().slice(0, 20).map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-2xl app-surface-subtle flex items-center justify-between gap-2 text-xs font-num"
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {h.blood_sugar} ммоль/л · {h.sugar_context || 'Замер'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatShortRuDate(h.date)} · {h.time}
                          {h.notes ? ` · ${h.notes}` : ''}
                        </div>
                      </div>
                      <button
                        onClick={() => onDeleteHealthEntry(h.id)}
                        className="min-w-[36px] min-h-[36px] text-slate-400 hover:text-rose-500 text-base"
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. BODY */}
      {subtab === 'body' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-num">
            <div className="app-card p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Шаги за день</div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                {daySteps.toLocaleString('ru-RU')}
              </div>
            </div>
            <div className="app-card p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Актуальный вес</div>
              <div className="text-lg font-extrabold text-emerald-600 dark:text-[#69e761] mt-0.5">
                {lastWeight ? `${lastWeight.weight} кг` : `${state.profile.weight} кг`}
              </div>
            </div>
            {(['waist', 'hips'] as BodyMetricKey[]).map((key) => {
              const cur = lastWith(key);
              const fst = firstWith(key);
              const diff =
                cur && fst && cur.id !== fst.id
                  ? Number((Number(cur[key]) - Number(fst[key])).toFixed(1))
                  : null;
              return (
                <div key={key} className="app-card p-3.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {key === 'waist' ? 'Талия / живот' : 'Бёдра'}
                  </div>
                  <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {cur ? `${cur[key]} см` : '—'}
                  </div>
                  {diff !== null && (
                    <div className="text-[10px] text-slate-500">
                      {diff > 0 ? `+${diff}` : diff} см
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 app-card p-4 space-y-3">
              <div className="text-xs font-extrabold text-emerald-600 dark:text-[#69e761]">
                Записать шаги и замеры тела
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="text-slate-500 dark:text-slate-400">
                  Дата
                  <input
                    type="date"
                    value={bdDate}
                    onChange={(e) => setBdDate(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold outline-none"
                  />
                </label>
                <label className="text-slate-500 dark:text-slate-400">
                  Время
                  <input
                    type="time"
                    value={bdTime}
                    onChange={(e) => setBdTime(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-num">
                <label className="text-slate-500 dark:text-slate-400">
                  Шаги
                  <input
                    type="number"
                    placeholder="8500"
                    value={bdSteps}
                    onChange={(e) => setBdSteps(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold outline-none"
                  />
                </label>
                <label className="text-slate-500 dark:text-slate-400">
                  Вес (кг)
                  <input
                    type="number"
                    step="0.1"
                    placeholder="75.0"
                    value={bdWeight}
                    onChange={(e) => setBdWeight(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-num">
                <label className="text-slate-500 dark:text-slate-400">
                  Плечи (см)
                  <input
                    type="number"
                    step="0.5"
                    placeholder="112"
                    value={bdShoulders}
                    onChange={(e) => setBdShoulders(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold outline-none"
                  />
                </label>
                <label className="text-slate-500 dark:text-slate-400">
                  Живот (см)
                  <input
                    type="number"
                    step="0.5"
                    placeholder="82"
                    value={bdWaist}
                    onChange={(e) => setBdWaist(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold outline-none"
                  />
                </label>
                <label className="text-slate-500 dark:text-slate-400">
                  Бёдра (см)
                  <input
                    type="number"
                    step="0.5"
                    placeholder="98"
                    value={bdHips}
                    onChange={(e) => setBdHips(e.target.value)}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold outline-none"
                  />
                </label>
              </div>

              <textarea
                rows={2}
                value={bdNotes}
                onChange={(e) => setBdNotes(e.target.value)}
                placeholder="Тренировка, прогулка, утренние замеры..."
                className="w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs outline-none"
              />

              <button
                onClick={handleSaveBody}
                className="w-full min-h-[44px] rounded-2xl bg-[#69e761] text-black font-extrabold text-xs"
              >
                Сохранить замер тела
              </button>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="app-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-extrabold">Динамика тела</div>
                  <div className="flex app-surface-subtle p-1 rounded-xl text-[11px] font-bold">
                    {(['week', 'month', 'year'] as ChartPeriod[]).map((per) => (
                      <button
                        key={per}
                        onClick={() => setPeriods((prev) => ({...prev, body: per}))}
                        className={`px-2.5 py-1 rounded-lg ${
                          periods.body === per
                            ? 'bg-[#69e761] text-black'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {per === 'week' ? 'Неделя' : per === 'month' ? 'Месяц' : 'Год'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-1.5 overflow-x-auto pb-1 text-[11px] font-bold">
                  {[
                    {k: 'weight' as BodyMetricKey, l: 'Вес'},
                    {k: 'steps' as BodyMetricKey, l: 'Шаги'},
                    {k: 'waist' as BodyMetricKey, l: 'Живот'},
                    {k: 'shoulders' as BodyMetricKey, l: 'Плечи'},
                    {k: 'hips' as BodyMetricKey, l: 'Бёдра'},
                  ].map((m) => (
                    <button
                      key={m.k}
                      onClick={() => setBodyMetric(m.k)}
                      className={`px-3 py-1.5 rounded-xl shrink-0 ${
                        bodyMetric === m.k
                          ? 'bg-[#69e761] text-black'
                          : 'app-surface-subtle text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {m.l}
                    </button>
                  ))}
                </div>

                <SingleMetricChart
                  data={bodyChartData.map((d) => ({
                    label: formatShortRuDate(d.date),
                    value: Number(d[bodyMetric]),
                  }))}
                  integer={bodyMetric === 'steps'}
                />
              </div>

              <div className="app-card p-4 space-y-2.5">
                <div className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                  История замеров тела
                </div>
                {!bodyHist.length ? (
                  <div className="text-xs text-slate-400 text-center py-4">
                    Замеров тела пока нет
                  </div>
                ) : (
                  [...bodyHist].reverse().slice(0, 20).map((h) => {
                    const parts: string[] = [];
                    if (Number(h.steps) > 0) parts.push(`${h.steps} шагов`);
                    if (Number(h.weight) > 0) parts.push(`${h.weight} кг`);
                    if (Number(h.shoulders) > 0) parts.push(`Плечи ${h.shoulders}см`);
                    if (Number(h.waist) > 0) parts.push(`Живот ${h.waist}см`);
                    if (Number(h.hips) > 0) parts.push(`Бёдра ${h.hips}см`);
                    return (
                      <div
                        key={h.id}
                        className="flex items-start justify-between gap-2 p-2.5 rounded-xl app-surface-subtle text-xs font-num"
                      >
                        <div>
                          <div className="text-[11px] font-bold text-emerald-600 dark:text-[#69e761]">
                            {formatShortRuDate(h.date)} · {h.time}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-200 mt-0.5">
                            {parts.join(' · ')}
                          </div>
                          {h.notes && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {h.notes}
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => onDeleteHealthEntry(h.id)}
                          className="min-w-[36px] min-h-[36px] text-slate-400 hover:text-rose-500 text-base shrink-0"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Health App Sync Modal */}
      {showHealthSyncModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowHealthSyncModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1b1e1d] border border-slate-200 dark:border-white/10 p-5 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-emerald-500" />
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Синхронизация с «Здоровье»
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Apple Health (iPhone) и Health Connect (Android)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowHealthSyncModal(false)}
                className="min-w-[40px] min-h-[40px] rounded-full app-surface-subtle flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {state.lastHealthSyncAt && (
              <div className="text-xs text-emerald-600 dark:text-[#69e761] font-semibold">
                Последняя синхронизация: {state.lastHealthSyncAt}
              </div>
            )}

            <div className="p-3.5 rounded-2xl app-surface-subtle space-y-2.5 text-xs">
              <div className="font-extrabold text-slate-900 dark:text-white">
                Способ 1: Импорт файла из «Здоровье»
              </div>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                iPhone: «Здоровье» → Профиль → Экспортировать все медданные (выберите{' '}
                <code>export.xml</code>). Android: Health Connect / Google Fit экспорт JSON или
                CSV. Импортируются шаги, вес, давление, пульс и глюкоза за последние 90 дней.
              </p>
              <label className="w-full min-h-[44px] rounded-xl bg-[#69e761] text-black font-extrabold flex items-center justify-center gap-2 cursor-pointer">
                <FileUp className="w-4 h-4" />
                <span>Выбрать файл (.xml, .json, .csv)</span>
                <input
                  type="file"
                  accept=".xml,.json,.csv,text/xml,application/json,text/csv"
                  onChange={handleHealthFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="p-3.5 rounded-2xl app-surface-subtle space-y-2.5 text-xs">
              <div className="font-extrabold text-slate-900 dark:text-white">
                Способ 2: Автосинхронизация через «Быстрые команды» (iPhone / Android)
              </div>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                Создайте команду в приложении «Команды» (Shortcuts), которая читает шаги, вес,
                давление и сахар из «Здоровья» и открывает ссылку с параметром{' '}
                <code>?health_sync=</code> или копирует JSON в буфер обмена:
              </p>
              <div className="p-2 rounded-xl bg-black/10 dark:bg-black/30 text-[10px] font-mono break-all text-slate-700 dark:text-slate-300">
                {shortcutTemplateUrl}
              </div>
              <button
                onClick={() => handlePasteImport(true)}
                className="w-full min-h-[40px] rounded-xl bg-slate-900 dark:bg-white/10 text-white font-bold flex items-center justify-center gap-2"
              >
                <ClipboardPaste className="w-4 h-4" />
                <span>Вставить данные из буфера обмена</span>
              </button>

              <textarea
                rows={3}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder='Или вставьте JSON/CSV вручную, например: {"steps": 8400, "weight": 74.2, "bp_sys": 118, "bp_dia": 76}'
                className="w-full rounded-xl p-2.5 bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 text-xs outline-none"
              />
              {pasteText.trim() && (
                <button
                  onClick={() => handlePasteImport(false)}
                  className="w-full min-h-[40px] rounded-xl bg-[#69e761] text-black font-extrabold"
                >
                  Импортировать вставленные данные
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

const DualLineChart: React.FC<{data: HealthEntry[]}> = ({data}) => {
  if (!data.length) {
    return (
      <div className="text-xs text-slate-400 text-center py-8">
        Нет данных за выбранный период
      </div>
    );
  }
  const W = 360;
  const H = 190;
  const padL = 32;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const minV = 50;
  const maxV = Math.max(160, ...data.map((d) => Number(d.bp_sys) + 10));
  const xPos = (i: number) =>
    data.length === 1 ? padL + (W - padL - padR) / 2 : padL + (i / (data.length - 1)) * (W - padL - padR);
  const yPos = (v: number) => padT + ((maxV - v) / (maxV - minV)) * (H - padT - padB);
  const sysPts = data.map((d, i) => `${xPos(i).toFixed(1)},${yPos(Number(d.bp_sys)).toFixed(1)}`).join(' ');
  const diaPts = data.map((d, i) => `${xPos(i).toFixed(1)},${yPos(Number(d.bp_dia)).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto text-slate-400 overflow-visible">
      {[60, 80, 100, 120, 140]
        .filter((r) => r <= maxV)
        .map((r) => {
          const y = yPos(r);
          return (
            <g key={r}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke="currentColor"
                strokeOpacity="0.15"
                strokeDasharray="3 3"
              />
              <text x="4" y={y + 3} fill="currentColor" fontSize="9">
                {r}
              </text>
            </g>
          );
        })}
      {data.length > 1 && (
        <>
          <polyline
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={sysPts}
          />
          <polyline
            fill="none"
            stroke="#818cf8"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={diaPts}
          />
        </>
      )}
      {data.map((d, i) => {
        const x = xPos(i);
        const yS = yPos(Number(d.bp_sys));
        const yD = yPos(Number(d.bp_dia));
        const showLbl =
          data.length <= 8 ||
          i === 0 ||
          i === data.length - 1 ||
          i % Math.ceil(data.length / 5) === 0;
        return (
          <g key={d.id}>
            <circle cx={x} cy={yS} r="4" fill="#111312" stroke="#38bdf8" strokeWidth="2.2" />
            <circle cx={x} cy={yD} r="4" fill="#111312" stroke="#818cf8" strokeWidth="2.2" />
            {data.length <= 12 && (
              <>
                <text x={x} y={yS - 7} textAnchor="middle" fill="#38bdf8" fontSize="8.5" fontWeight="bold">
                  {Math.round(Number(d.bp_sys))}
                </text>
                <text x={x} y={yD + 13} textAnchor="middle" fill="#818cf8" fontSize="8.5" fontWeight="bold">
                  {Math.round(Number(d.bp_dia))}
                </text>
              </>
            )}
            {showLbl && (
              <text x={x} y={H - 6} textAnchor="middle" fill="currentColor" fontSize="8.5">
                {formatShortRuDate(d.date)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

const SingleMetricChart: React.FC<{
  data: Array<{label: string; value: number}>;
  band?: {min: number; max: number};
  integer?: boolean;
}> = ({data, band, integer}) => {
  if (!data.length) {
    return (
      <div className="text-xs text-slate-400 text-center py-8">
        Нет данных за выбранный период
      </div>
    );
  }
  const W = 360;
  const H = 180;
  const padL = 38;
  const padR = 14;
  const padT = 18;
  const padB = 26;
  const vals = data.map((d) => d.value);
  let minV = Math.min(...vals);
  let maxV = Math.max(...vals);
  if (band) {
    minV = Math.min(minV, band.min - 0.5);
    maxV = Math.max(maxV, band.max + 1);
  }
  if (minV === maxV) {
    minV = Math.max(0, minV - 3);
    maxV += 3;
  } else {
    const pad = (maxV - minV) * 0.12;
    minV = Math.max(0, minV - pad);
    maxV += pad;
  }
  const xPos = (i: number) =>
    data.length === 1 ? padL + (W - padL - padR) / 2 : padL + (i / (data.length - 1)) * (W - padL - padR);
  const yPos = (v: number) => padT + ((maxV - v) / (maxV - minV)) * (H - padT - padB);
  const pts = data.map((d, i) => `${xPos(i).toFixed(1)},${yPos(d.value).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto text-slate-400 overflow-visible">
      {band && (
        <rect
          x={padL}
          y={yPos(band.max)}
          width={W - padL - padR}
          height={Math.max(2, yPos(band.min) - yPos(band.max))}
          fill="#69e761"
          fillOpacity="0.12"
          rx="4"
        />
      )}
      {[minV, (minV + maxV) / 2, maxV].map((r, idx) => {
        const y = yPos(r);
        return (
          <g key={idx}>
            <line
              x1={padL}
              y1={y}
              x2={W - padR}
              y2={y}
              stroke="currentColor"
              strokeOpacity="0.14"
              strokeDasharray="3 3"
            />
            <text x="2" y={y + 3} fill="currentColor" fontSize="8.5">
              {integer ? Math.round(r) : r.toFixed(1)}
            </text>
          </g>
        );
      })}
      {data.length > 1 && (
        <polyline
          fill="none"
          stroke="#22c55e"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pts}
        />
      )}
      {data.map((d, i) => {
        const x = xPos(i);
        const y = yPos(d.value);
        const showLbl =
          data.length <= 8 ||
          i === 0 ||
          i === data.length - 1 ||
          i % Math.ceil(data.length / 5) === 0;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r="4" fill="#111312" stroke="#69e761" strokeWidth="2.2" />
            {data.length <= 12 && (
              <text x={x} y={y - 8} textAnchor="middle" fill="#22c55e" fontSize="8.5" fontWeight="bold">
                {integer ? Math.round(d.value) : d.value}
              </text>
            )}
            {showLbl && (
              <text x={x} y={H - 6} textAnchor="middle" fill="currentColor" fontSize="8.5">
                {d.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};
