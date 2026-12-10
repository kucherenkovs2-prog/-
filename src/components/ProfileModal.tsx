import React, {useEffect, useState} from 'react';
import {
  Bell,
  Cloud,
  Download,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import {PEVZNER_DIETS_LIST} from '../constants';
import {AppState, Gender, GoalType, ProfileData} from '../types';
import {getLastGasSyncAt, validateGasUrl} from '../utils/gasSync';
import {getNotificationStatus} from '../utils/notifications';
import {downloadBackupJson} from '../utils/storage';
import {PWAInstallButton} from './PWAInstallButton';

interface Props {
  isOpen: boolean;
  state: AppState;
  gasUrl: string;
  isSyncingGas: boolean;
  pendingOpsCount: number;
  onClose: () => void;
  onSaveProfile: (profile: ProfileData) => void;
  onImportBackup: (imported: AppState) => void;
  onConnectAndPullGas: (url: string) => Promise<void>;
  onPushAllToGas: () => Promise<void>;
  onDisconnectGas: () => void;
  onEnableNotifications: () => void;
  onSendTestNotification: () => void;
  onShowToast: (msg: string, type?: 'info' | 'error') => void;
}

export const ProfileModal: React.FC<Props> = ({
  isOpen,
  state,
  gasUrl,
  isSyncingGas,
  pendingOpsCount,
  onClose,
  onSaveProfile,
  onImportBackup,
  onConnectAndPullGas,
  onPushAllToGas,
  onDisconnectGas,
  onEnableNotifications,
  onSendTestNotification,
  onShowToast,
}) => {
  const [form, setForm] = useState<ProfileData>(state.profile);
  const [gasInput, setGasInput] = useState(gasUrl);
  const [confirmOverwriteSheet, setConfirmOverwriteSheet] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(state.profile);
      setGasInput(gasUrl);
      setConfirmOverwriteSheet(false);
    }
  }, [isOpen, state.profile, gasUrl]);

  if (!isOpen) return null;

  const notifStatus = getNotificationStatus();
  const lastSync = getLastGasSyncAt();
  const trimmedInput = gasInput.trim();
  const urlCheck = trimmedInput ? validateGasUrl(trimmedInput) : null;

  const handleAutoCalc = () => {
    const bmr =
      10 * form.weight +
      6.25 * form.height -
      5 * form.age +
      (form.gender === 'male' ? 5 : -161);
    let tdee = Math.round(bmr * (form.activity || 1.375));
    if (form.goal === 'lose') tdee = Math.round(tdee * 0.82);
    if (form.goal === 'gain') tdee = Math.round(tdee * 1.15);

    const prot = Math.round((tdee * 0.3) / 4);
    const fat = Math.round((tdee * 0.3) / 9);
    const carbs = Math.round((tdee * 0.4) / 4);
    const water = Math.max(1500, Math.round(form.weight * 30));

    setForm((prev) => ({
      ...prev,
      kcal_goal: tdee,
      protein_goal: prot,
      fat_goal: fat,
      carbs_goal: carbs,
      water_goal: water,
    }));
    onShowToast('Нормы КБЖУ и воды пересчитаны');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as Partial<AppState>;
        if (!parsed.profile || !Array.isArray(parsed.diary)) {
          throw new Error('Некорректный файл резервной копии');
        }
        onImportBackup({
          profile: {...state.profile, ...parsed.profile},
          diary: parsed.diary || [],
          water: parsed.water || [],
          health: parsed.health || [],
          medications: parsed.medications || [],
          medicationLogs: parsed.medicationLogs || [],
          recipes: parsed.recipes || [],
          mealPlan: parsed.mealPlan || [],
          shoppingList: parsed.shoppingList || [],
          products: parsed.products || [],
          reports: parsed.reports || [],
          lastHealthSyncAt: parsed.lastHealthSyncAt,
        });
        onShowToast('Резервная копия восстановлена');
        onClose();
      } catch (err: unknown) {
        onShowToast(err instanceof Error ? err.message : 'Ошибка чтения JSON', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConnectGas = async () => {
    const check = validateGasUrl(gasInput);
    if (!check.valid) {
      onShowToast(check.reason || 'Некорректная ссылка', 'error');
      return;
    }
    await onConnectAndPullGas(gasInput.trim());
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
            <h2 className="font-display text-lg font-extrabold">Профиль и настройки</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Google Таблица, уведомления, параметры тела и нормы
            </p>
          </div>
          <button
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-full app-surface-subtle flex items-center justify-center"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Google Apps Script Cloud Sync Card */}
        <div className="p-4 rounded-2xl app-surface-subtle border border-emerald-500/25 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-extrabold text-slate-900 dark:text-white">
              <Cloud className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Google Таблица (Apps Script)</span>
            </div>
            <span
              className={`font-extrabold text-[11px] ${
                gasUrl
                  ? 'text-emerald-600 dark:text-[#69e761]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {gasUrl ? 'Подключено' : 'Не подключено'}
            </span>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Вставьте ссылку веб-приложения один раз — она сохранится в памяти телефона, и все
            записи будут автоматически синхронизироваться с вашей Google Таблицей.
          </p>

          <input
            type="url"
            value={gasInput}
            onChange={(e) => setGasInput(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className="w-full bg-white/80 dark:bg-black/30 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2.5 text-xs font-mono outline-none"
          />

          {urlCheck && !urlCheck.valid && (
            <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
              {urlCheck.reason}
            </div>
          )}

          {gasUrl && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-1 font-num">
              {lastSync && (
                <span>
                  Синхронизация:{' '}
                  {new Date(lastSync).toLocaleTimeString('ru-RU', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              )}
              {pendingOpsCount > 0 && (
                <span className="text-amber-600 dark:text-amber-400 font-bold">
                  В очереди офлайн: {pendingOpsCount}
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleConnectGas}
              disabled={isSyncingGas}
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#69e761] text-black font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGas ? 'animate-spin' : ''}`} />
              <span>
                {isSyncingGas
                  ? 'Синхронизация...'
                  : gasUrl && gasInput.trim() === gasUrl
                    ? 'Обновить из таблицы'
                    : 'Сохранить и подключить'}
              </span>
            </button>

            {gasUrl && (
              <button
                type="button"
                onClick={onDisconnectGas}
                className="min-h-[40px] px-3 rounded-xl bg-white/70 dark:bg-white/10 text-rose-500 font-bold"
              >
                Отключить
              </button>
            )}
          </div>

          {gasUrl && (
            <div className="pt-1">
              {!confirmOverwriteSheet ? (
                <button
                  type="button"
                  onClick={() => setConfirmOverwriteSheet(true)}
                  className="w-full min-h-[36px] rounded-xl bg-white/60 dark:bg-white/10 font-bold text-[11px] text-slate-700 dark:text-slate-200"
                >
                  Выгрузить текущие данные телефона в таблицу
                </button>
              ) : (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 space-y-2">
                  <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    Заменить листы в Google Таблице данными с этого телефона?
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmOverwriteSheet(false)}
                      className="py-1.5 rounded-lg bg-white/70 dark:bg-white/10 font-bold text-[11px]"
                    >
                      Отмена
                    </button>
                    <button
                      type="button"
                      disabled={isSyncingGas}
                      onClick={async () => {
                        setConfirmOverwriteSheet(false);
                        await onPushAllToGas();
                      }}
                      className="py-1.5 rounded-lg bg-amber-500 text-black font-extrabold text-[11px]"
                    >
                      Да, выгрузить
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <details className="text-[11px] text-slate-500 dark:text-slate-400">
            <summary className="cursor-pointer font-bold text-emerald-600 dark:text-[#69e761]">
              Как получить ссылку в Google Apps Script?
            </summary>
            <ol className="list-decimal pl-4 mt-2 space-y-1 leading-relaxed">
              <li>
                Откройте вашу Google Таблицу → <b>Расширения → Apps Script</b> с кодом{' '}
                <code>Code.gs</code>.
              </li>
              <li>
                Нажмите <b>Начать развертывание → Новое развертывание</b>.
              </li>
              <li>
                Выберите тип <b>Веб-приложение</b>, запуск от имени: <b>Меня</b>, доступ:{' '}
                <b>Все (Anyone)</b>.
              </li>
              <li>
                Скопируйте URL, который заканчивается на <code>/exec</code>, и вставьте в поле
                выше.
              </li>
            </ol>
          </details>
        </div>

        {/* PWA Install Card */}
        <PWAInstallButton variant="card" />

        {/* Phone Notifications */}
        <div className="p-3.5 rounded-2xl app-surface-subtle space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-extrabold">
              <Bell className="w-4 h-4 text-emerald-500" />
              <span>Уведомления на телефоне</span>
            </div>
            <span className="font-bold text-slate-500 dark:text-slate-400">
              {notifStatus === 'granted'
                ? 'Включены'
                : notifStatus === 'denied'
                  ? 'Запрещены в браузере'
                  : notifStatus === 'unsupported'
                    ? 'Не поддерживаются'
                    : 'Не настроены'}
            </span>
          </div>
          <div className="flex gap-2">
            {notifStatus !== 'granted' ? (
              <button
                type="button"
                onClick={onEnableNotifications}
                className="flex-1 min-h-[38px] rounded-xl bg-[#69e761] text-black font-extrabold"
              >
                Разрешить уведомления
              </button>
            ) : (
              <button
                type="button"
                onClick={onSendTestNotification}
                className="flex-1 min-h-[38px] rounded-xl bg-white/70 dark:bg-white/10 font-bold"
              >
                Проверить уведомление
              </button>
            )}
          </div>
        </div>

        {/* Gender */}
        <div className="grid grid-cols-2 gap-2 text-xs font-bold">
          {([
            {id: 'male' as Gender, label: 'Мужчина'},
            {id: 'female' as Gender, label: 'Женщина'},
          ]).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setForm((prev) => ({...prev, gender: g.id}))}
              className={`min-h-[40px] rounded-xl ${
                form.gender === g.id
                  ? 'bg-[#69e761] text-black font-extrabold'
                  : 'app-surface-subtle text-slate-500 dark:text-slate-400'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>

        {/* Sliders: Age, Height, Weight */}
        <div className="space-y-3 text-xs font-num">
          <label className="block">
            <div className="flex justify-between font-bold mb-1">
              <span>Возраст</span>
              <span className="text-emerald-600 dark:text-[#69e761]">{form.age} лет</span>
            </div>
            <input
              type="range"
              min={14}
              max={95}
              value={form.age}
              onChange={(e) => setForm((prev) => ({...prev, age: Number(e.target.value)}))}
              className="w-full"
            />
          </label>
          <label className="block">
            <div className="flex justify-between font-bold mb-1">
              <span>Рост</span>
              <span className="text-emerald-600 dark:text-[#69e761]">{form.height} см</span>
            </div>
            <input
              type="range"
              min={130}
              max={220}
              value={form.height}
              onChange={(e) => setForm((prev) => ({...prev, height: Number(e.target.value)}))}
              className="w-full"
            />
          </label>
          <label className="block">
            <div className="flex justify-between font-bold mb-1">
              <span>Вес</span>
              <span className="text-emerald-600 dark:text-[#69e761]">{form.weight} кг</span>
            </div>
            <input
              type="range"
              min={35}
              max={180}
              step={0.5}
              value={form.weight}
              onChange={(e) => setForm((prev) => ({...prev, weight: Number(e.target.value)}))}
              className="w-full"
            />
          </label>
        </div>

        {/* Activity & Goal */}
        <div className="space-y-2.5 text-xs">
          <label className="block text-slate-500 dark:text-slate-400">
            Уровень активности
            <select
              value={form.activity}
              onChange={(e) => setForm((prev) => ({...prev, activity: Number(e.target.value)}))}
              className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold text-slate-900 dark:text-white outline-none"
            >
              <option value={1.2} className="bg-white dark:bg-[#1b1e1d]">
                Минимальный (сидячий образ жизни)
              </option>
              <option value={1.375} className="bg-white dark:bg-[#1b1e1d]">
                Лёгкий (прогулки / 1–3 тренировки)
              </option>
              <option value={1.55} className="bg-white dark:bg-[#1b1e1d]">
                Средний (3–5 тренировок в неделю)
              </option>
              <option value={1.725} className="bg-white dark:bg-[#1b1e1d]">
                Высокий (активный спорт ежедневно)
              </option>
            </select>
          </label>

          <div className="grid grid-cols-3 gap-1.5 font-bold">
            {([
              {id: 'lose' as GoalType, label: 'Похудеть'},
              {id: 'maintain' as GoalType, label: 'Баланс'},
              {id: 'gain' as GoalType, label: 'Набрать'},
            ]).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setForm((prev) => ({...prev, goal: g.id}))}
                className={`min-h-[38px] rounded-xl ${
                  form.goal === g.id
                    ? 'bg-[#69e761] text-black font-extrabold'
                    : 'app-surface-subtle text-slate-500 dark:text-slate-400'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        {/* Editable Daily Goals */}
        <div className="p-3.5 rounded-2xl app-surface-subtle space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-extrabold">Дневные цели</span>
            <button
              type="button"
              onClick={handleAutoCalc}
              className="text-emerald-600 dark:text-[#69e761] font-extrabold"
            >
              Авторасчёт
            </button>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 font-num">
            {[
              {key: 'kcal_goal' as const, label: 'Ккал'},
              {key: 'protein_goal' as const, label: 'Белки'},
              {key: 'fat_goal' as const, label: 'Жиры'},
              {key: 'carbs_goal' as const, label: 'Углеводы'},
              {key: 'water_goal' as const, label: 'Вода мл'},
            ].map((f) => (
              <label key={f.key} className="text-[11px] text-slate-500 dark:text-slate-400">
                {f.label}
                <input
                  type="number"
                  value={form[f.key]}
                  onChange={(e) =>
                    setForm((prev) => ({...prev, [f.key]: Math.max(0, Number(e.target.value) || 0)}))
                  }
                  className="mt-1 w-full bg-white/70 dark:bg-white/10 rounded-lg p-1.5 text-center font-extrabold text-slate-900 dark:text-white outline-none"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Pevzner Diet */}
        <div className="space-y-2.5 text-xs">
          <label className="block text-slate-500 dark:text-slate-400">
            Лечебный стол (Певзнер)
            <select
              value={form.pevzner_diet}
              onChange={(e) => setForm((prev) => ({...prev, pevzner_diet: e.target.value}))}
              className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold text-slate-900 dark:text-white outline-none"
            >
              {PEVZNER_DIETS_LIST.map((d) => (
                <option key={d.id} value={d.id} className="bg-white dark:bg-[#1b1e1d]">
                  {d.short}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Local Backup Export / Import */}
        <div className="p-3.5 rounded-2xl app-surface-subtle space-y-2 text-xs">
          <div className="font-extrabold">Резервная копия данных (файл JSON)</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                downloadBackupJson(state);
                onShowToast('Файл резервной копии скачан');
              }}
              className="min-h-[38px] rounded-xl bg-white/70 dark:bg-white/10 font-bold flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-emerald-500" />
              <span>Экспорт JSON</span>
            </button>
            <label className="min-h-[38px] rounded-xl bg-white/70 dark:bg-white/10 font-bold flex items-center justify-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-sky-500" />
              <span>Импорт JSON</span>
              <input type="file" accept=".json,application/json" onChange={handleFileImport} className="hidden" />
            </label>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onSaveProfile(form);
            onClose();
          }}
          className="w-full min-h-[46px] rounded-2xl bg-[#69e761] text-black font-extrabold text-sm"
        >
          Сохранить профиль
        </button>
      </div>
    </div>
  );
};
