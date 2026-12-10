import React, {useState} from 'react';
import {Pause, Play, Plus, Trash2, X} from 'lucide-react';
import {MedicationConfig} from '../types';
import {isMedActive, parseMedTimes, parseMedWeekdays} from '../utils/meds';
import {getTodayStr, uid} from '../utils/storage';

interface Props {
  isOpen: boolean;
  medications: MedicationConfig[];
  onClose: () => void;
  onSaveMed: (med: MedicationConfig) => void;
  onDeleteMed: (id: string) => void;
  onShowToast: (msg: string, type?: 'info' | 'error') => void;
}

const WEEKDAY_BTNS = [
  {d: 1, l: 'Пн'},
  {d: 2, l: 'Вт'},
  {d: 3, l: 'Ср'},
  {d: 4, l: 'Чт'},
  {d: 5, l: 'Пт'},
  {d: 6, l: 'Сб'},
  {d: 0, l: 'Вс'},
];

export const MedsModal: React.FC<Props> = ({
  isOpen,
  medications,
  onClose,
  onSaveMed,
  onDeleteMed,
  onShowToast,
}) => {
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('1 таб.');
  const [dailyNorm, setDailyNorm] = useState('2 р/д');
  const [scheduleType, setScheduleType] = useState<'daily' | 'weekdays' | 'as_needed'>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6, 0]);
  const [timesStr, setTimesStr] = useState('08:00, 20:00');
  const [formType, setFormType] = useState('Таблетки');
  const [startDate, setStartDate] = useState(getTodayStr());
  const [endDate, setEndDate] = useState('');
  const [notes, setNotes] = useState('');

  if (!isOpen) return null;

  const toggleWeekday = (wd: number) => {
    setWeekdays((prev) => (prev.includes(wd) ? prev.filter((x) => x !== wd) : [...prev, wd]));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return onShowToast('Введите название препарата', 'error');
    const times =
      scheduleType === 'as_needed' ? [] : parseMedTimes(timesStr || '08:00');
    onSaveMed({
      id: uid(),
      name: name.trim(),
      dosage: dosage.trim() || '1 доза',
      daily_norm: dailyNorm.trim() || `${times.length || 1} р/д`,
      times_json: JSON.stringify(times),
      form: formType,
      active: 'TRUE',
      schedule_type: scheduleType,
      days_of_week: JSON.stringify(weekdays),
      start_date: startDate,
      end_date: endDate,
      notes: notes.trim(),
    });
    setName('');
    setNotes('');
    onShowToast('Препарат добавлен в расписание');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1b1e1d] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-extrabold">График препаратов</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ежедневный приём, дни недели, курс или по ситуации (SOS)
            </p>
          </div>
          <button
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-full app-surface-subtle flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Add Med Form */}
        <form onSubmit={handleAdd} className="p-4 rounded-2xl app-surface-subtle space-y-3 text-xs">
          <div className="font-extrabold text-emerald-600 dark:text-[#69e761]">
            Добавить препарат
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Название (например: Метформин, Омега-3, Магний)"
            className="w-full bg-white/70 dark:bg-white/10 rounded-xl p-2.5 outline-none font-bold"
          />

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
              placeholder="Доза (500 мг)"
              className="bg-white/70 dark:bg-white/10 rounded-xl p-2.5 outline-none"
            />
            <input
              type="text"
              value={dailyNorm}
              onChange={(e) => setDailyNorm(e.target.value)}
              placeholder="Норма (2 р/д)"
              className="bg-white/70 dark:bg-white/10 rounded-xl p-2.5 outline-none"
            />
            <select
              value={formType}
              onChange={(e) => setFormType(e.target.value)}
              className="bg-white/70 dark:bg-white/10 rounded-xl p-2.5 outline-none"
            >
              <option value="Таблетки" className="bg-white dark:bg-[#1b1e1d]">
                Таблетки
              </option>
              <option value="Капсулы" className="bg-white dark:bg-[#1b1e1d]">
                Капсулы
              </option>
              <option value="Капли" className="bg-white dark:bg-[#1b1e1d]">
                Капли
              </option>
              <option value="Инъекция" className="bg-white dark:bg-[#1b1e1d]">
                Инъекция
              </option>
            </select>
          </div>

          <div className="grid grid-cols-3 gap-1.5 font-bold">
            {[
              {id: 'daily' as const, label: 'Каждый день'},
              {id: 'weekdays' as const, label: 'Дни недели'},
              {id: 'as_needed' as const, label: 'По ситуации'},
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setScheduleType(s.id)}
                className={`py-2 rounded-xl ${
                  scheduleType === s.id
                    ? 'bg-[#69e761] text-black font-extrabold'
                    : 'bg-white/60 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {scheduleType === 'weekdays' && (
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAY_BTNS.map((w) => (
                <button
                  key={w.d}
                  type="button"
                  onClick={() => toggleWeekday(w.d)}
                  className={`py-1.5 rounded-lg font-extrabold ${
                    weekdays.includes(w.d)
                      ? 'bg-[#69e761] text-black'
                      : 'bg-white/60 dark:bg-white/10 text-slate-500'
                  }`}
                >
                  {w.l}
                </button>
              ))}
            </div>
          )}

          {scheduleType !== 'as_needed' && (
            <label className="block text-slate-500 dark:text-slate-400">
              Время приёма (через запятую)
              <input
                type="text"
                value={timesStr}
                onChange={(e) => setTimesStr(e.target.value)}
                placeholder="08:00, 14:00, 20:00"
                className="mt-1 w-full bg-white/70 dark:bg-white/10 rounded-xl p-2.5 font-num font-bold text-slate-900 dark:text-white outline-none"
              />
            </label>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="text-slate-500 dark:text-slate-400">
              Начало курса
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full bg-white/70 dark:bg-white/10 rounded-xl p-2 outline-none text-slate-900 dark:text-white"
              />
            </label>
            <label className="text-slate-500 dark:text-slate-400">
              Конец курса (опц.)
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full bg-white/70 dark:bg-white/10 rounded-xl p-2 outline-none text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Комментарий (после еды, за 30 мин до сна)..."
            className="w-full bg-white/70 dark:bg-white/10 rounded-xl p-2.5 outline-none"
          />

          <button
            type="submit"
            className="w-full min-h-[42px] rounded-xl bg-[#69e761] text-black font-extrabold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Добавить в график</span>
          </button>
        </form>

        {/* Active Meds List */}
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
            Мои препараты ({medications.length})
          </div>
          {!medications.length ? (
            <div className="text-xs text-slate-400 text-center py-3">Список препаратов пуст</div>
          ) : (
            medications.map((m) => {
              const active = isMedActive(m);
              const times = parseMedTimes(m.times_json);
              const wds = parseMedWeekdays(m.days_of_week);
              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-2xl app-surface-subtle flex items-center justify-between gap-2 text-xs ${
                    active ? '' : 'opacity-55'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-extrabold truncate">
                      {m.name} · {m.dosage}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-num">
                      {m.schedule_type === 'as_needed'
                        ? 'По ситуации (SOS)'
                        : `${times.join(', ')}${m.schedule_type === 'weekdays' ? ` · ${wds.length} дн/нед` : ''}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onSaveMed({...m, active: active ? 'FALSE' : 'TRUE'})}
                      className="min-w-[36px] min-h-[36px] rounded-xl bg-white/60 dark:bg-white/10 flex items-center justify-center"
                      title={active ? 'Приостановить курс' : 'Возобновить курс'}
                    >
                      {active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => onDeleteMed(m.id)}
                      className="min-w-[36px] min-h-[36px] rounded-xl text-slate-400 hover:text-rose-500 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
