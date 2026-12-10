import React, {useState} from 'react';
import {X} from 'lucide-react';
import {MICRO_GOALS} from '../constants';
import {DiaryEntry, MicroValues} from '../types';
import {getEmptyMicros, nowTime, uid} from '../utils/storage';

interface Props {
  isOpen: boolean;
  activeDate: string;
  onClose: () => void;
  onAddVitamin: (entry: DiaryEntry) => void;
  onShowToast: (msg: string, type?: 'info' | 'error') => void;
}

export const VitaminModal: React.FC<Props> = ({
  isOpen,
  activeDate,
  onClose,
  onAddVitamin,
  onShowToast,
}) => {
  const [formType, setFormType] = useState<'Капсулы' | 'Капли' | 'Инъекция'>('Капсулы');
  const [microKey, setMicroKey] = useState<keyof MicroValues>('vit_d');
  const [name, setName] = useState('');
  const [dose, setDose] = useState('50');

  if (!isOpen) return null;

  const selectedMeta = MICRO_GOALS.find((m) => m.key === microKey) || MICRO_GOALS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numDose = Number(dose);
    if (!numDose || numDose <= 0) {
      return onShowToast('Укажите дозировку больше нуля', 'error');
    }
    const micros = getEmptyMicros();
    micros[microKey] = numDose;

    onAddVitamin({
      id: uid(),
      date: activeDate,
      time: nowTime(),
      meal_type: 'Витамины',
      name: name.trim() || `${selectedMeta.label} (${numDose} ${selectedMeta.unit})`,
      grams: 1,
      kcal: 0,
      protein: 0,
      fat: 0,
      carbs: 0,
      entry_kind: 'vitamin',
      notes: `${formType} · ${numDose} ${selectedMeta.unit}`,
      ...micros,
    });
    onShowToast(`Добавлено: ${selectedMeta.label}`);
    setName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1b1e1d] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-extrabold">Витамины и добавки</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Учитывается в общем балансе микронутриентов за день
            </p>
          </div>
          <button
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-full app-surface-subtle flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-1.5 font-bold">
            {(['Капсулы', 'Капли', 'Инъекция'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormType(f)}
                className={`min-h-[38px] rounded-xl ${
                  formType === f
                    ? 'bg-[#69e761] text-black font-extrabold'
                    : 'app-surface-subtle text-slate-500 dark:text-slate-400'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <label className="block text-slate-500 dark:text-slate-400">
            Витамин или минерал
            <select
              value={microKey}
              onChange={(e) => setMicroKey(e.target.value as keyof MicroValues)}
              className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold text-slate-900 dark:text-white outline-none"
            >
              {MICRO_GOALS.map((m) => (
                <option key={m.key} value={m.key} className="bg-white dark:bg-[#1b1e1d]">
                  {m.label} (норма {m.goal} {m.unit})
                </option>
              ))}
            </select>
          </label>

          <label className="block text-slate-500 dark:text-slate-400">
            Название препарата (необязательно)
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`Например: Детримакс / Цитрат ${selectedMeta.label}`}
              className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 outline-none"
            />
          </label>

          <label className="block text-slate-500 dark:text-slate-400">
            Дозировка ({selectedMeta.unit})
            <input
              type="number"
              step="0.1"
              value={dose}
              onChange={(e) => setDose(e.target.value)}
              className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-extrabold text-base font-num outline-none"
            />
          </label>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-2xl bg-[#69e761] text-black font-extrabold text-xs"
          >
            Добавить в дневник
          </button>
        </form>
      </div>
    </div>
  );
};
