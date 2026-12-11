import React, {useState} from 'react';
import {
  Bell,
  BellRing,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Moon,
  Plus,
  Settings,
  ShoppingCart,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import {GLASS_ML, MEAL_CONFIG, MICRO_GOALS} from '../constants';
import {AppState, MainTab} from '../types';
import {buildDayMedSlots} from '../utils/meds';
import {getNotificationStatus} from '../utils/notifications';
import {formatDateHeader, getPevznerObj, normalizeDateStr} from '../utils/storage';
import {PWAInstallButton} from './PWAInstallButton';

interface Props {
  state: AppState;
  activeDate: string;
  selectedDateOffset: number;
  onChangeDate: (delta: number) => void;
  onToggleTheme: () => void;
  onSwitchTab: (tab: MainTab) => void;
  onOpenProfile: () => void;
  onOpenAddFood: (mealType: string, openAi?: boolean) => void;
  onOpenMedsModal: () => void;
  onOpenVitaminModal: () => void;
  onAddWater: (ml: number) => void;
  onRemoveLastWater: () => void;
  onDeleteDiaryItem: (id: string) => void;
  onMarkMedStatus: (
    medId: string,
    scheduledTime: string,
    status: 'taken' | 'skipped',
    explicitDate?: string,
  ) => void;
  onClearMedLog: (logId: string) => void;
  onLogSosMed: (medId: string) => void;
  onEnableNotifications: () => void;
  gasConnected: boolean;
  isSyncingGas: boolean;
  onCloudSync: () => void;
}

export const TodayTab: React.FC<Props> = ({
  state,
  activeDate,
  selectedDateOffset,
  onChangeDate,
  onToggleTheme,
  onSwitchTab,
  onOpenProfile,
  onOpenAddFood,
  onOpenMedsModal,
  onOpenVitaminModal,
  onAddWater,
  onRemoveLastWater,
  onDeleteDiaryItem,
  onMarkMedStatus,
  onClearMedLog,
  onLogSosMed,
  onEnableNotifications,
  gasConnected,
  isSyncingGas,
  onCloudSync,
}) => {
  const [medsOpen, setMedsOpen] = useState(true);
  const [waterOpen, setWaterOpen] = useState(false);
  const [vitaminsOpen, setVitaminsOpen] = useState(false);
  const [showAllMicros, setShowAllMicros] = useState(false);
  const [openMeals, setOpenMeals] = useState<Record<string, boolean>>({});

  const p = state.profile;
  const dietObj = getPevznerObj(p.pevzner_diet);
  const dayDiary = state.diary.filter((d) => normalizeDateStr(d.date) === activeDate);
  const dayWater = state.water.filter((w) => normalizeDateStr(w.date) === activeDate);

  const sumDiary = (key: keyof typeof dayDiary[number], arr = dayDiary) =>
    arr.reduce((acc, item) => acc + (Number(item[key]) || 0), 0);

  const kcal = Math.round(sumDiary('kcal'));
  const prot = Math.round(sumDiary('protein'));
  const fat = Math.round(sumDiary('fat'));
  const carb = Math.round(sumDiary('carbs'));
  const water = Math.round(dayWater.reduce((acc, w) => acc + (Number(w.ml) || 0), 0));

  const gKcal = Number(p.kcal_goal) || 2365;
  const gP = Number(p.protein_goal) || 177;
  const gF = Number(p.fat_goal) || 79;
  const gC = Number(p.carbs_goal) || 237;
  const gWater = Number(p.water_goal) || 2200;

  const arcLen = 285;
  const kcalPct = Math.min(1, kcal / (gKcal || 1));
  const arcOffset = arcLen - kcalPct * arcLen;

  const filledGlasses = Math.floor(water / GLASS_ML);
  const totalGlasses = Math.max(8, Math.ceil(gWater / GLASS_ML));
  const waterSlots = Math.max(totalGlasses, filledGlasses + 1);

  const foodItems = dayDiary.filter((d) => d.entry_kind !== 'vitamin' && d.meal_type !== 'Витамины');
  const vitItems = dayDiary.filter((d) => d.entry_kind === 'vitamin' || d.meal_type === 'Витамины');
  const vitCFood = Math.round(sumDiary('vit_c', foodItems));
  const vitDFood = Number(sumDiary('vit_d', foodItems).toFixed(1));
  const sugarVal = Number(sumDiary('sugar').toFixed(1));
  const sodiumVal = Math.round(sumDiary('sodium'));
  const visibleMicros = showAllMicros ? MICRO_GOALS : MICRO_GOALS.filter((m) => m.core);

  const {scheduledSlots, sosMeds} = buildDayMedSlots(
    state.medications,
    state.medicationLogs,
    activeDate,
  );
  const takenCnt = scheduledSlots.filter((s) => s.log?.status === 'taken').length;
  const dueCnt = scheduledSlots.filter((s) => s.isDue).length;

  const unboughtCount = state.shoppingList.filter(
    (i) => String(i.checked).toUpperCase() !== 'TRUE',
  ).length;

  const notifStatus = getNotificationStatus();

  return (
    <section className="flex-1 pb-6">
      <div className="hero-gradient safe-top px-4 pb-6">
        <div className="max-w-5xl mx-auto space-y-4">
          {/* Top bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="./icon.svg"
                alt="NutriCalc"
                className="w-8 h-8 rounded-xl shadow-sm shrink-0"
              />
              <span className="font-display text-base font-extrabold tracking-tight text-white whitespace-nowrap">
                NutriCalc
              </span>
            </div>

            <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5">
              <PWAInstallButton variant="header" />
              <button
                onClick={onCloudSync}
                className="min-w-[40px] min-h-[40px] rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white transition"
                title={
                  gasConnected
                    ? 'Синхронизировать с Google Таблицей'
                    : 'Подключить Google Apps Script'
                }
              >
                {gasConnected ? (
                  <Cloud className={`w-4 h-4 text-[#69e761] ${isSyncingGas ? 'animate-pulse' : ''}`} />
                ) : (
                  <CloudOff className="w-4 h-4 text-white/75" />
                )}
              </button>
              <button
                onClick={onEnableNotifications}
                className="min-w-[40px] min-h-[40px] rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white transition"
                title={
                  notifStatus === 'granted'
                    ? 'Уведомления на телефоне включены'
                    : 'Включить уведомления на телефоне'
                }
              >
                {notifStatus === 'granted' ? (
                  <BellRing className="w-4 h-4 text-[#69e761]" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={onToggleTheme}
                className="min-w-[40px] min-h-[40px] rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white transition"
                title="Сменить тему"
              >
                {p.theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
              <button
                onClick={() => onSwitchTab('shopping')}
                className="relative min-w-[40px] min-h-[40px] rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white transition"
                title="Список покупок"
              >
                <ShoppingCart className="w-4 h-4" />
                {unboughtCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#69e761] text-black text-[10px] font-extrabold flex items-center justify-center font-num">
                    {unboughtCount}
                  </span>
                )}
              </button>
              <button
                onClick={onOpenProfile}
                className="min-w-[40px] min-h-[40px] rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white transition"
                title="Профиль и нормы"
              >
                <User className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Date navigator */}
          <div className="flex items-center justify-between max-w-md mx-auto text-white/95">
            <button
              onClick={() => onChangeDate(-1)}
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center hover:bg-black/20 active:scale-90 transition"
              aria-label="Предыдущий день"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider">
              <Calendar className="w-3.5 h-3.5 opacity-85" />
              <span>{formatDateHeader(selectedDateOffset)}</span>
            </div>
            <button
              onClick={() => onChangeDate(1)}
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center hover:bg-black/20 active:scale-90 transition"
              aria-label="Следующий день"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Calorie Arc & Macros */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-6 grid grid-cols-12 items-center">
              <div className="col-span-3 text-center">
                <div className="text-[11px] font-medium text-white/80">Потребление</div>
                <div className="text-xl font-extrabold text-white mt-0.5 font-num">{kcal}</div>
              </div>
              <div className="col-span-6 flex flex-col items-center justify-center relative">
                <svg className="w-44 h-28 overflow-visible" viewBox="0 0 200 120">
                  <path
                    d="M 22 105 A 78 78 0 1 1 178 105"
                    fill="none"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="11"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 22 105 A 78 78 0 1 1 178 105"
                    fill="none"
                    stroke="#69e761"
                    strokeWidth="11"
                    strokeLinecap="round"
                    strokeDasharray={arcLen}
                    strokeDashoffset={arcOffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pt-5">
                  <span className="text-[11px] font-medium text-white/85">Осталось</span>
                  <span className="text-3xl font-extrabold text-white tracking-tight leading-none my-1 font-num">
                    {Math.max(0, gKcal - kcal)}
                  </span>
                  <span className="text-[11px] text-white/75 font-num">Цель {gKcal} ккал</span>
                </div>
              </div>
              <div className="col-span-3 text-center">
                <div className="text-[11px] font-medium text-white/80">Вода</div>
                <div className="text-xl font-extrabold text-white mt-0.5 font-num">
                  {(water / 1000).toFixed(1)} л
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-3 gap-2.5">
              {[
                {label: 'Углеводы', val: carb, goal: gC},
                {label: 'Белки', val: prot, goal: gP},
                {label: 'Жиры', val: fat, goal: gF},
              ].map((m) => (
                <div key={m.label} className="glass-macro p-3.5">
                  <div className="text-[11px] font-semibold text-white/90">{m.label}</div>
                  <div className="text-xs font-bold text-white/90 mt-1 font-num">
                    {m.val}/{m.goal}г
                  </div>
                  <div className="w-full h-1.5 bg-white/15 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full bg-[#69e761] rounded-full transition-all duration-500"
                      style={{width: `${Math.min(100, Math.round((m.val / (m.goal || 1)) * 100))}%`}}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 pt-3 space-y-4">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
            Дневник питания и режима
            {dietObj.id !== 'none' && (
              <span className="text-emerald-600 dark:text-[#69e761]"> · {dietObj.short}</span>
            )}
          </div>
          <button
            onClick={() => onOpenAddFood('Обед', true)}
            className="min-h-[40px] px-3 rounded-xl text-xs font-extrabold text-emerald-600 dark:text-[#69e761] hover:bg-emerald-500/10 flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Что съесть?</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left column on desktop: Meals */}
          <div className="lg:col-span-7 space-y-3">
            {MEAL_CONFIG.map((m) => {
              const items = dayDiary.filter(
                (d) => d.entry_kind !== 'vitamin' && (d.meal_type || 'Перекус') === m.key,
              );
              const secKcal = Math.round(sumDiary('kcal', items));
              const recMin = Math.round(gKcal * m.ratio[0]);
              const recMax = Math.round(gKcal * m.ratio[1]);
              const isOpen = openMeals[m.key] ?? items.length > 0;
              const subText =
                items.length > 0
                  ? `${secKcal} ккал · ${items.length} поз.`
                  : `Рекомендуется: ${recMin} – ${recMax} ккал`;

              return (
                <div key={m.key} className="app-card p-4">
                  <div
                    onClick={() => setOpenMeals((prev) => ({...prev, [m.key]: !isOpen}))}
                    className="flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-2xl ${m.tint} flex items-center justify-center text-2xl shrink-0`}
                      >
                        {m.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[15px] font-bold text-slate-900 dark:text-white">
                          {m.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 font-num">
                          {subText}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenAddFood(m.key);
                      }}
                      className="min-w-[44px] min-h-[44px] rounded-full app-surface-subtle hover:opacity-80 text-slate-900 dark:text-white flex items-center justify-center shrink-0 active:scale-90 transition"
                      aria-label={`Добавить в ${m.title}`}
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>

                  {isOpen && (
                    <div className="pt-3 mt-3 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                      {items.length ? (
                        items.map((it) => (
                          <div
                            key={it.id}
                            className="flex items-center justify-between gap-2 text-xs py-1"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                                {it.name}{' '}
                                <span className="font-normal text-slate-500 dark:text-slate-400 font-num">
                                  · {Number(it.grams) || 0} г
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-num">
                                {Math.round(it.kcal)} ккал · Б {Math.round(it.protein)} · Ж{' '}
                                {Math.round(it.fat)} · У {Math.round(it.carbs)}
                              </div>
                            </div>
                            <button
                              onClick={() => onDeleteDiaryItem(it.id)}
                              className="min-w-[36px] min-h-[36px] rounded-lg text-slate-400 hover:text-rose-500 flex items-center justify-center text-base shrink-0"
                              aria-label="Удалить"
                            >
                              ×
                            </button>
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-slate-400 py-1">
                          Пока пусто. Нажмите «+», чтобы добавить блюдо.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right column on desktop: Medications, Water, Vitamins */}
          <div className="lg:col-span-5 space-y-3">
            {/* Medications */}
            <div className="app-card p-4">
              <div
                onClick={() => setMedsOpen(!medsOpen)}
                className="flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center text-xl shrink-0">
                    🩺
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>Приём препаратов</span>
                      {dueCnt > 0 && (
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                          · Пора ({dueCnt})
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {scheduledSlots.length
                        ? `Принято ${takenCnt} из ${scheduledSlots.length}${dueCnt ? ` · Ожидает ${dueCnt}` : ''}`
                        : sosMeds.length
                          ? `Препараты по ситуации (SOS): ${sosMeds.length}`
                          : 'Настройте препараты, дозу и расписание'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenMedsModal();
                  }}
                  className="min-w-[44px] min-h-[44px] rounded-full app-surface-subtle hover:opacity-80 text-slate-800 dark:text-white flex items-center justify-center shrink-0 active:scale-90 transition"
                  title="Настроить препараты"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>

              {medsOpen && (
                <div className="pt-3.5 mt-3.5 border-t border-slate-200/70 dark:border-white/10 space-y-2.5">
                  {notifStatus !== 'granted' && notifStatus !== 'unsupported' && (
                    <button
                      onClick={onEnableNotifications}
                      className="w-full py-2 px-3 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold flex items-center justify-center gap-1.5"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>Включить push-уведомления на телефоне</span>
                    </button>
                  )}

                  {!scheduledSlots.length && !sosMeds.length ? (
                    <div className="text-center py-3 space-y-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        На эту дату запланированных препаратов нет
                      </div>
                      <button
                        onClick={onOpenMedsModal}
                        className="px-4 py-2 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-[#69e761] text-xs font-extrabold"
                      >
                        + Настроить препараты
                      </button>
                    </div>
                  ) : (
                    <>
                      {scheduledSlots.map((s) => {
                        const st = s.log ? s.log.status : 'pending';
                        return (
                          <div
                            key={`${s.med.id}_${s.scheduled_time}`}
                            className={`p-3 rounded-2xl flex items-center justify-between gap-2.5 ${
                              s.isDue
                                ? 'bg-amber-500/10 border border-amber-400/40'
                                : 'app-surface-subtle'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap text-xs">
                                <span className="font-extrabold text-emerald-600 dark:text-[#69e761] font-num">
                                  {s.scheduled_time}
                                </span>
                                <span className="font-bold text-slate-900 dark:text-white truncate">
                                  {s.med.name}
                                </span>
                                {st === 'taken' && (
                                  <span className="text-[11px] font-bold text-emerald-600 dark:text-[#69e761]">
                                    · Принят {s.log?.actual_time}
                                  </span>
                                )}
                                {st === 'skipped' && (
                                  <span className="text-[11px] font-bold text-rose-500">
                                    · Пропущен
                                  </span>
                                )}
                                {st === 'pending' && s.isDue && (
                                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                    · Пора принять
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate font-num">
                                {s.med.dosage || '1 доза'} · Норма:{' '}
                                {s.med.daily_norm || `${s.totalPlanned} р/д`} ({s.takenCount}/
                                {s.totalPlanned})
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {st === 'pending' ? (
                                <>
                                  <button
                                    onClick={() =>
                                      onMarkMedStatus(s.med.id, s.scheduled_time, 'taken')
                                    }
                                    className="min-h-[36px] px-3 rounded-xl bg-[#69e761] text-black font-extrabold text-[11px] active:scale-95 transition"
                                  >
                                    Принят
                                  </button>
                                  <button
                                    onClick={() =>
                                      onMarkMedStatus(s.med.id, s.scheduled_time, 'skipped')
                                    }
                                    className="min-w-[36px] min-h-[36px] rounded-xl app-surface-subtle text-slate-600 dark:text-slate-300 font-bold text-xs hover:text-rose-500 transition"
                                    title="Пропущен"
                                  >
                                    ✕
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => s.log && onClearMedLog(s.log.id)}
                                  className="min-h-[36px] px-2.5 rounded-xl app-surface-subtle text-slate-600 dark:text-slate-300 font-bold text-[11px]"
                                >
                                  Сбросить
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {sosMeds.map((item) => (
                        <div
                          key={item.med.id}
                          className="p-3 rounded-2xl app-surface-subtle flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              <span className="text-sky-600 dark:text-sky-400">SOS</span> ·{' '}
                              {item.med.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-num">
                              {item.med.dosage || '1 доза'} · Принято: {item.logs.length}
                            </div>
                          </div>
                          <button
                            onClick={() => onLogSosMed(item.med.id)}
                            className="min-h-[36px] px-3 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-[#69e761] font-extrabold text-[11px] shrink-0"
                          >
                            + Принять
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Water */}
            <div className="app-card p-4">
              <div
                onClick={() => setWaterOpen(!waterOpen)}
                className="flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-500 flex items-center justify-center text-xl shrink-0">
                    💧
                  </div>
                  <div>
                    <div className="text-[15px] font-bold text-slate-900 dark:text-white">Вода</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-num">
                      {water} / {gWater} мл ·{' '}
                      <span className="text-sky-600 dark:text-sky-400 font-semibold">
                        {filledGlasses} из {totalGlasses} стаканов
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddWater(250);
                  }}
                  className="min-w-[44px] min-h-[44px] rounded-full app-surface-subtle text-slate-900 dark:text-white flex items-center justify-center active:scale-90 transition"
                  title="+250 мл воды"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              {waterOpen && (
                <div className="pt-3.5 mt-3.5 border-t border-slate-200/70 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Нажмите на стакан (+250 мл):</span>
                    <button
                      onClick={() => onAddWater(100)}
                      className="text-sky-600 dark:text-sky-400 font-bold"
                    >
                      +100 мл
                    </button>
                  </div>
                  <div className="grid grid-cols-5 sm:grid-cols-8 gap-2">
                    {Array.from({length: waterSlots}).map((_, idx) => {
                      const filled = idx < filledGlasses;
                      return (
                        <button
                          key={idx}
                          onClick={() => (filled ? onRemoveLastWater() : onAddWater(GLASS_ML))}
                          className={`flex flex-col items-center justify-center py-2 rounded-xl border transition active:scale-90 ${
                            filled
                              ? 'bg-sky-500/20 border-sky-400/50 text-sky-600 dark:text-sky-400'
                              : 'app-surface-subtle border-dashed border-slate-300 dark:border-white/15 text-slate-400'
                          }`}
                        >
                          <span className="text-[11px] font-bold font-num">
                            {filled ? '250' : '+'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Vitamins & Micronutrients */}
            <div className="app-card p-4">
              <div
                onClick={() => setVitaminsOpen(!vitaminsOpen)}
                className="flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-violet-500/15 text-violet-500 flex items-center justify-center text-xl shrink-0">
                    💊
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-slate-900 dark:text-white">
                      Витамины и добавки
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 font-num">
                      {foodItems.length || vitItems.length
                        ? `Из еды: C ${vitCFood}мг, D ${vitDFood}мкг · Добавки: ${vitItems.length}`
                        : 'Баланс 19 микронутриентов'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenVitaminModal();
                  }}
                  className="min-w-[44px] min-h-[44px] rounded-full app-surface-subtle text-slate-900 dark:text-white flex items-center justify-center shrink-0 active:scale-90 transition"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              {vitaminsOpen && (
                <div className="pt-3.5 mt-3.5 border-t border-slate-200/70 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      Учитываются продукты и добавки
                    </span>
                    <button
                      onClick={() => setShowAllMicros(!showAllMicros)}
                      className="font-bold text-emerald-600 dark:text-[#69e761]"
                    >
                      {showAllMicros ? 'Свернуть' : `Показать все ${MICRO_GOALS.length}`}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-num">
                    <div className="app-surface-subtle rounded-xl p-2.5 flex justify-between items-center">
                      <span className="text-slate-700 dark:text-slate-300 font-semibold">
                        Сахар
                      </span>
                      <span
                        className={`font-extrabold ${
                          sugarVal > 50
                            ? 'text-amber-500'
                            : 'text-emerald-600 dark:text-[#69e761]'
                        }`}
                      >
                        {sugarVal} / 50 г
                      </span>
                    </div>
                    <div className="app-surface-subtle rounded-xl p-2.5 flex justify-between items-center">
                      <span className="text-slate-700 dark:text-slate-300 font-semibold">
                        Натрий
                      </span>
                      <span
                        className={`font-extrabold ${
                          sodiumVal > 2300
                            ? 'text-amber-500'
                            : 'text-emerald-600 dark:text-[#69e761]'
                        }`}
                      >
                        {sodiumVal} / 2300 мг
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-num">
                    {visibleMicros.map((m) => {
                      const fromFood = Number(sumDiary(m.key, foodItems).toFixed(1));
                      const fromSupp = Number(sumDiary(m.key, vitItems).toFixed(1));
                      const totalVal = Number((fromFood + fromSupp).toFixed(1));
                      const mPct = Math.min(100, Math.round((totalVal / m.goal) * 100));
                      return (
                        <div key={m.key} className="app-surface-subtle rounded-xl p-2.5">
                          <div className="flex justify-between mb-0.5 gap-1">
                            <span className="text-slate-700 dark:text-slate-300 font-semibold truncate">
                              {m.label}
                            </span>
                            <span className="font-extrabold text-emerald-600 dark:text-[#69e761]">
                              {mPct}%
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                            {totalVal} / {m.goal} {m.unit}
                          </div>
                          <div className="w-full h-1 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#69e761]"
                              style={{width: `${mPct}%`}}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {vitItems.length > 0 && (
                    <div className="space-y-1.5">
                      {vitItems.map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-xl app-surface-subtle"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {v.name}
                            </span>
                            {v.notes && (
                              <span className="text-[11px] text-violet-600 dark:text-violet-300 ml-1.5">
                                · {v.notes}
                              </span>
                            )}
                          </div>
                          <button
                            onClick={() => onDeleteDiaryItem(v.id)}
                            className="min-w-[32px] min-h-[32px] text-slate-400 hover:text-rose-500 text-base"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
