import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Activity,
  BarChart3,
  BellRing,
  BookOpen,
  CalendarDays,
  Plus,
  Undo2,
  X,
} from 'lucide-react';
import {AddFoodDrawer} from './components/AddFoodDrawer';
import {AnalyticsTab} from './components/AnalyticsTab';
import {DoctorPrintArea} from './components/DoctorPrintArea';
import {HealthTab} from './components/HealthTab';
import {MedsModal} from './components/MedsModal';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PlanTab} from './components/PlanTab';
import {ProfileModal} from './components/ProfileModal';
import {ShoppingTab} from './components/ShoppingTab';
import {TodayTab} from './components/TodayTab';
import {VitaminModal} from './components/VitaminModal';
import {
  AppState,
  DiaryEntry,
  HealthEntry,
  MainTab,
  MealPlanItem,
  MedicationConfig,
  MedicationLog,
  NutritionistReport,
  ProductItem,
  ProfileData,
  RecipeItem,
  ShoppingItem,
} from './types';
import {
  enqueueGasOps,
  flushGasQueue,
  gasGetFullData,
  GasMutationOp,
  gasPushFullState,
  getPendingGasQueue,
  getSavedGasUrl,
  saveGasUrl,
} from './utils/gasSync';
import {mergeHealthEntries, parseHealthExportText} from './utils/healthSync';
import {buildDayMedSlots} from './utils/meds';
import {
  markNotificationSentToday,
  requestNotificationPermission,
  sendPhoneNotification,
  wasNotificationSentToday,
} from './utils/notifications';
import {
  getDateByOffset,
  getInitialState,
  getTodayStr,
  normalizeDateStr,
  nowTime,
  persistState,
  uid,
} from './utils/storage';

interface ToastState {
  id: number;
  message: string;
  type: 'info' | 'error';
  onUndo?: () => void;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => getInitialState());
  const [activeTab, setActiveTab] = useState<MainTab>('today');
  const [selectedDateOffset, setSelectedDateOffset] = useState(0);

  // Google Apps Script Cloud Sync state (persisted on phone in localStorage)
  const [gasUrl, setGasUrl] = useState<string>(() => getSavedGasUrl());
  const [isSyncingGas, setIsSyncingGas] = useState(false);
  const [pendingOpsCount, setPendingOpsCount] = useState<number>(
    () => getPendingGasQueue().length,
  );

  // Modals & Drawers
  const [foodDrawerOpen, setFoodDrawerOpen] = useState(false);
  const [foodDrawerMeal, setFoodDrawerMeal] = useState('Завтрак');
  const [foodDrawerAiTab, setFoodDrawerAiTab] = useState<'recent' | 'ai'>('recent');
  const [profileOpen, setProfileOpen] = useState(false);
  const [medsOpen, setMedsOpen] = useState(false);
  const [vitaminOpen, setVitaminOpen] = useState(false);

  // Medication Reminder Banner Snooze
  const [snoozedUntil, setSnoozedUntil] = useState<number>(0);

  // Toast with optional 5-second Undo
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  const activeDate = getDateByOffset(selectedDateOffset);

  // Persist to localStorage on every state update
  useEffect(() => {
    persistState(state);
  }, [state]);

  // Apply Dark/Light theme & theme-color meta tag
  useEffect(() => {
    const isDark = state.profile.theme !== 'light';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#111312' : '#27a440');
    }
  }, [state.profile.theme]);

  const showToast = useCallback(
    (message: string, type: 'info' | 'error' = 'info', onUndo?: () => void) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      const id = Date.now();
      setToast({id, message, type, onUndo});
      toastTimerRef.current = window.setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, onUndo ? 5000 : 3200);
    },
    [],
  );

  const handlePrintDoctorReport = useCallback(() => {
    if (!document.getElementById('doctorPrintArea')) {
      showToast('Не удалось подготовить отчёт для печати', 'error');
      return;
    }
    if (typeof window.print !== 'function') {
      showToast('Этот браузер не поддерживает печать', 'error');
      return;
    }

    const previousTitle = document.title;
    const restoreTitle = () => {
      document.title = previousTitle;
    };
    document.title = 'Медицинский дневник пациента';
    window.addEventListener('afterprint', restoreTitle, {once: true});
    try {
      window.print();
    } catch (error: unknown) {
      window.removeEventListener('afterprint', restoreTitle);
      restoreTitle();
      showToast(
        error instanceof Error ? error.message : 'Не удалось открыть окно печати',
        'error',
      );
    }
  }, [showToast]);

  const queueAndSync = useCallback(
    (ops: GasMutationOp[]) => {
      if (!gasUrl || !ops.length) return;
      enqueueGasOps(ops);
      setPendingOpsCount(getPendingGasQueue().length);
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        void flushGasQueue(gasUrl).then(({remaining}) => {
          setPendingOpsCount(remaining);
        });
      }
    },
    [gasUrl],
  );

  const syncWithGas = useCallback(
    async (targetUrl: string, showSuccessToast = false) => {
      if (!targetUrl) return;
      setIsSyncingGas(true);
      try {
        const {remaining} = await flushGasQueue(targetUrl);
        setPendingOpsCount(remaining);
        const remoteState = await gasGetFullData(targetUrl, stateRef.current.profile, 90);
        setState((prev) => ({
          ...remoteState,
          profile: {
            ...prev.profile,
            ...remoteState.profile,
            notifications_enabled: prev.profile.notifications_enabled,
            water_reminder_enabled: prev.profile.water_reminder_enabled,
          },
          lastHealthSyncAt: prev.lastHealthSyncAt,
        }));
        if (showSuccessToast) {
          showToast('Данные синхронизированы с Google Таблицей');
        }
      } catch (err: unknown) {
        if (showSuccessToast) {
          showToast(
            err instanceof Error ? err.message : 'Ошибка синхронизации с Google Таблицей',
            'error',
          );
        }
      } finally {
        setIsSyncingGas(false);
      }
    },
    [showToast],
  );

  // Auto-sync on initial load and when device comes back online
  useEffect(() => {
    if (!gasUrl) return;
    if (navigator.onLine) {
      void syncWithGas(gasUrl, false);
    }
    const handleOnline = () => {
      void syncWithGas(gasUrl, false);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [gasUrl, syncWithGas]);

  const handleConnectAndPullGas = async (url: string) => {
    const clean = url.trim();
    saveGasUrl(clean);
    setGasUrl(clean);
    await syncWithGas(clean, true);
  };

  const handlePushAllToGas = async () => {
    if (!gasUrl) return;
    setIsSyncingGas(true);
    try {
      await gasPushFullState(gasUrl, stateRef.current);
      setPendingOpsCount(0);
      showToast('Все данные выгружены в Google Таблицу');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Ошибка выгрузки в таблицу', 'error');
    } finally {
      setIsSyncingGas(false);
    }
  };

  const handleDisconnectGas = () => {
    saveGasUrl('');
    setGasUrl('');
    setPendingOpsCount(0);
    showToast('Синхронизация с Google Таблицей отключена');
  };

  // Parse ?health_sync=... from iOS Shortcuts / Android Automation links on mount
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const rawSync = params.get('health_sync');
      if (!rawSync) return;
      const decoded = decodeURIComponent(rawSync);
      const {entries} = parseHealthExportText(decoded, 'shortcut');
      if (entries.length) {
        setState((prev) => {
          const {merged} = mergeHealthEntries(prev.health, entries);
          return {
            ...prev,
            health: merged,
            lastHealthSyncAt: new Date().toISOString(),
          };
        });
        queueAndSync([
          {
            action: 'addRows',
            sheet: 'Health',
            items: entries as unknown as Record<string, unknown>[],
          },
        ]);
        showToast(`Импортировано из «Здоровье»: ${entries.length} зап.`);
      }
      params.delete('health_sync');
      const nextUrl =
        window.location.pathname +
        (params.toString() ? `?${params.toString()}` : '') +
        window.location.hash;
      window.history.replaceState({}, '', nextUrl);
    } catch {
      // ignore malformed URL sync params
    }
  }, [showToast, queueAndSync]);

  // Phone Notifications & Due Medications Loop
  const todayStr = getTodayStr();
  const {scheduledSlots: todayMedSlots} = buildDayMedSlots(
    state.medications,
    state.medicationLogs,
    todayStr,
  );
  const dueMedSlots = todayMedSlots.filter((s) => s.isDue);

  useEffect(() => {
    const checkAndNotify = () => {
      const today = getTodayStr();
      const {scheduledSlots} = buildDayMedSlots(
        state.medications,
        state.medicationLogs,
        today,
      );
      const due = scheduledSlots.filter((s) => s.isDue);
      for (const slot of due) {
        const key = `${today}_${slot.med.id}_${slot.scheduled_time}`;
        if (!wasNotificationSentToday(key)) {
          markNotificationSentToday(key);
          void sendPhoneNotification(
            `Пора принять: ${slot.med.name}`,
            `${slot.med.dosage || '1 доза'} · по расписанию на ${slot.scheduled_time}`,
            key,
          );
        }
      }
    };

    checkAndNotify();
    const timer = window.setInterval(checkAndNotify, 30000);
    return () => window.clearInterval(timer);
  }, [state.medications, state.medicationLogs]);

  const handleEnableNotifications = async () => {
    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      setState((prev) => {
        const nextProfile = {...prev.profile, notifications_enabled: true};
        queueAndSync([
          {action: 'saveProfile', profile: nextProfile as unknown as Record<string, unknown>},
        ]);
        return {...prev, profile: nextProfile};
      });
      showToast('Уведомления на телефоне включены');
      void sendPhoneNotification(
        'NutriCalc AI',
        'Напоминания о приёме препаратов успешно подключены!',
        'nutricalc-welcome',
      );
    } else if (perm === 'denied') {
      showToast('Уведомления заблокированы в настройках браузера', 'error');
    } else if (perm === 'unsupported') {
      showToast('Браузер не поддерживает push-уведомления (установите PWA на экран)', 'error');
    }
  };

  const handleSendTestNotification = async () => {
    const ok = await sendPhoneNotification(
      'Напоминание NutriCalc AI',
      'Так будут приходить напоминания о препаратах и воде.',
      `test-${Date.now()}`,
    );
    if (ok) showToast('Тестовое уведомление отправлено');
    else showToast('Разрешите уведомления в браузере', 'error');
  };

  const handleToggleTheme = () => {
    setState((prev) => {
      const nextProfile: ProfileData = {
        ...prev.profile,
        theme: prev.profile.theme === 'light' ? 'dark' : 'light',
      };
      queueAndSync([
        {action: 'saveProfile', profile: nextProfile as unknown as Record<string, unknown>},
      ]);
      return {...prev, profile: nextProfile};
    });
  };

  // Diary Handlers
  const handleAddDiaryItems = (entries: DiaryEntry[]) => {
    setState((prev) => ({...prev, diary: [...prev.diary, ...entries]}));
    queueAndSync([
      {
        action: 'addRows',
        sheet: 'Diary',
        items: entries as unknown as Record<string, unknown>[],
      },
    ]);
  };

  const handleDeleteDiaryItem = (id: string) => {
    const target = state.diary.find((d) => d.id === id);
    if (!target) return;
    setState((prev) => ({...prev, diary: prev.diary.filter((d) => d.id !== id)}));
    queueAndSync([{action: 'deleteRow', sheet: 'Diary', id}]);
    showToast(`Удалено: ${target.name}`, 'info', () => {
      setState((prev) => ({...prev, diary: [...prev.diary, target]}));
      queueAndSync([
        {action: 'addRow', sheet: 'Diary', item: target as unknown as Record<string, unknown>},
      ]);
    });
  };

  // Water Handlers
  const handleAddWater = (ml: number) => {
    const item = {id: uid(), date: activeDate, time: nowTime(), ml, drink_type: 'Вода'};
    setState((prev) => ({...prev, water: [...prev.water, item]}));
    queueAndSync([
      {action: 'addRow', sheet: 'Water', item: item as unknown as Record<string, unknown>},
    ]);
    showToast(`+${ml} мл воды`);
  };

  const handleRemoveLastWater = () => {
    const idx = [...state.water]
      .reverse()
      .findIndex((w) => normalizeDateStr(w.date) === activeDate);
    if (idx === -1) return;
    const realIdx = state.water.length - 1 - idx;
    const removed = state.water[realIdx];
    setState((prev) => ({
      ...prev,
      water: prev.water.filter((_, i) => i !== realIdx),
    }));
    queueAndSync([{action: 'deleteRow', sheet: 'Water', id: removed.id}]);
    showToast(`Убрано ${removed.ml} мл воды`, 'info', () => {
      setState((prev) => ({...prev, water: [...prev.water, removed]}));
      queueAndSync([
        {action: 'addRow', sheet: 'Water', item: removed as unknown as Record<string, unknown>},
      ]);
    });
  };

  // Medication Handlers
  const handleMarkMedStatus = (
    medId: string,
    scheduledTime: string,
    status: 'taken' | 'skipped',
    explicitDate?: string,
  ) => {
    const med = state.medications.find((m) => String(m.id) === String(medId));
    if (!med) return;
    const dStr = explicitDate || activeDate;
    const log: MedicationLog = {
      id: uid(),
      med_id: med.id,
      med_name: med.name,
      dosage: med.dosage,
      date: dStr,
      scheduled_time: scheduledTime,
      actual_time: nowTime(),
      status,
      notes: '',
    };
    setState((prev) => ({
      ...prev,
      medicationLogs: [...prev.medicationLogs, log],
    }));
    queueAndSync([
      {
        action: 'addRow',
        sheet: 'MedicationLogs',
        item: log as unknown as Record<string, unknown>,
      },
    ]);
    showToast(status === 'taken' ? `${med.name}: принято` : `${med.name}: пропущено`);
  };

  const handleClearMedLog = (logId: string) => {
    const target = state.medicationLogs.find((l) => l.id === logId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      medicationLogs: prev.medicationLogs.filter((l) => l.id !== logId),
    }));
    queueAndSync([{action: 'deleteRow', sheet: 'MedicationLogs', id: logId}]);
    showToast('Отметка приёма сброшена', 'info', () => {
      setState((prev) => ({...prev, medicationLogs: [...prev.medicationLogs, target]}));
      queueAndSync([
        {
          action: 'addRow',
          sheet: 'MedicationLogs',
          item: target as unknown as Record<string, unknown>,
        },
      ]);
    });
  };

  const handleLogSosMed = (medId: string) => {
    const med = state.medications.find((m) => String(m.id) === String(medId));
    if (!med) return;
    const t = nowTime();
    const log: MedicationLog = {
      id: uid(),
      med_id: med.id,
      med_name: med.name,
      dosage: med.dosage,
      date: activeDate,
      scheduled_time: t,
      actual_time: t,
      status: 'taken',
      notes: 'SOS',
    };
    setState((prev) => ({
      ...prev,
      medicationLogs: [...prev.medicationLogs, log],
    }));
    queueAndSync([
      {
        action: 'addRow',
        sheet: 'MedicationLogs',
        item: log as unknown as Record<string, unknown>,
      },
    ]);
    showToast(`${med.name}: SOS приём записан`);
  };

  const handleSaveMed = (med: MedicationConfig) => {
    const exists = state.medications.some((m) => m.id === med.id);
    setState((prev) => ({
      ...prev,
      medications: exists
        ? prev.medications.map((m) => (m.id === med.id ? med : m))
        : [...prev.medications, med],
    }));
    queueAndSync([
      {
        action: exists ? 'updateRow' : 'addRow',
        sheet: 'Medications',
        item: med as unknown as Record<string, unknown>,
        upsert: true,
      },
    ]);
  };

  const handleDeleteMed = (id: string) => {
    const target = state.medications.find((m) => m.id === id);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      medications: prev.medications.filter((m) => m.id !== id),
    }));
    queueAndSync([{action: 'deleteRow', sheet: 'Medications', id}]);
    showToast(`Удалён препарат: ${target.name}`, 'info', () => {
      setState((prev) => ({...prev, medications: [...prev.medications, target]}));
      queueAndSync([
        {
          action: 'addRow',
          sheet: 'Medications',
          item: target as unknown as Record<string, unknown>,
        },
      ]);
    });
  };

  // Health Handlers
  const handleAddHealthEntry = (entry: HealthEntry) => {
    setState((prev) => {
      const nextProfile =
        Number(entry.weight) > 0
          ? {...prev.profile, weight: Number(entry.weight)}
          : prev.profile;
      const ops: GasMutationOp[] = [
        {action: 'addRow', sheet: 'Health', item: entry as unknown as Record<string, unknown>},
      ];
      if (Number(entry.weight) > 0) {
        ops.push({
          action: 'saveProfile',
          profile: nextProfile as unknown as Record<string, unknown>,
        });
      }
      queueAndSync(ops);
      return {
        ...prev,
        health: [...prev.health, entry],
        profile: nextProfile,
      };
    });
    showToast('Замер сохранён');
  };

  const handleImportHealthEntries = (entries: HealthEntry[], summaryText: string) => {
    setState((prev) => {
      const existingKeys = new Set(prev.health.map((h) => h.id));
      const {merged, addedCount} = mergeHealthEntries(prev.health, entries);
      const newlyAdded = merged.filter((m) => !existingKeys.has(m.id));
      if (newlyAdded.length) {
        queueAndSync([
          {
            action: 'addRows',
            sheet: 'Health',
            items: newlyAdded as unknown as Record<string, unknown>[],
          },
        ]);
      }
      showToast(
        addedCount > 0
          ? `Синхронизировано ${addedCount} зап. (${summaryText})`
          : 'Все записи из файла уже были импортированы ранее',
      );
      return {
        ...prev,
        health: merged,
        lastHealthSyncAt: new Date().toISOString(),
      };
    });
  };

  const handleDeleteHealthEntry = (id: string) => {
    const target = state.health.find((h) => h.id === id);
    if (!target) return;
    setState((prev) => ({...prev, health: prev.health.filter((h) => h.id !== id)}));
    queueAndSync([{action: 'deleteRow', sheet: 'Health', id}]);
    showToast('Запись здоровья удалена', 'info', () => {
      setState((prev) => ({...prev, health: [...prev.health, target]}));
      queueAndSync([
        {action: 'addRow', sheet: 'Health', item: target as unknown as Record<string, unknown>},
      ]);
    });
  };

  // Plan, Recipes, Products, Shopping Handlers
  const handleUpdateProfile = (patch: Partial<ProfileData>) => {
    setState((prev) => {
      const nextProfile = {...prev.profile, ...patch};
      queueAndSync([
        {action: 'saveProfile', profile: nextProfile as unknown as Record<string, unknown>},
      ]);
      return {...prev, profile: nextProfile};
    });
  };

  const handleSetMealPlan = (items: MealPlanItem[]) => {
    setState((prev) => ({...prev, mealPlan: items}));
    queueAndSync([
      {
        action: 'replaceSheet',
        sheet: 'MealPlan',
        items: items as unknown as Record<string, unknown>[],
      },
    ]);
  };

  const handleUpdateMealPlanItem = (id: string, patch: Partial<MealPlanItem>) => {
    setState((prev) => {
      const updatedList = prev.mealPlan.map((m) => (m.id === id ? {...m, ...patch} : m));
      const updated = updatedList.find((m) => m.id === id);
      if (updated) {
        queueAndSync([
          {
            action: 'updateRow',
            sheet: 'MealPlan',
            item: updated as unknown as Record<string, unknown>,
            upsert: true,
          },
        ]);
      }
      return {...prev, mealPlan: updatedList};
    });
  };

  const handleAddShoppingItems = (items: ShoppingItem[], replaceUnchecked = false) => {
    setState((prev) => {
      const base = replaceUnchecked
        ? prev.shoppingList.filter((i) => String(i.checked).toUpperCase() === 'TRUE')
        : prev.shoppingList;
      const next = [...base, ...items];
      if (replaceUnchecked) {
        queueAndSync([
          {
            action: 'replaceSheet',
            sheet: 'ShoppingList',
            items: next as unknown as Record<string, unknown>[],
          },
        ]);
      } else {
        queueAndSync([
          {
            action: 'addRows',
            sheet: 'ShoppingList',
            items: items as unknown as Record<string, unknown>[],
          },
        ]);
      }
      return {...prev, shoppingList: next};
    });
  };

  const handleToggleShoppingItem = (id: string) => {
    setState((prev) => {
      const target = prev.shoppingList.find((i) => i.id === id);
      const nextChecked = target ? String(target.checked).toUpperCase() !== 'TRUE' : true;
      queueAndSync([{action: 'toggleShopping', id, checked: nextChecked}]);
      return {
        ...prev,
        shoppingList: prev.shoppingList.map((i) =>
          i.id === id ? {...i, checked: nextChecked ? 'TRUE' : 'FALSE'} : i,
        ),
      };
    });
  };

  const handleDeleteShoppingItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      shoppingList: prev.shoppingList.filter((i) => i.id !== id),
    }));
    queueAndSync([{action: 'deleteRow', sheet: 'ShoppingList', id}]);
  };

  const handleClearCheckedShopping = () => {
    setState((prev) => ({
      ...prev,
      shoppingList: prev.shoppingList.filter((i) => String(i.checked).toUpperCase() !== 'TRUE'),
    }));
    queueAndSync([{action: 'clearCheckedShopping'}]);
    showToast('Купленные позиции очищены');
  };

  const handleAddRecipe = (recipe: RecipeItem) => {
    setState((prev) => ({...prev, recipes: [...prev.recipes, recipe]}));
    queueAndSync([
      {action: 'addRow', sheet: 'Recipes', item: recipe as unknown as Record<string, unknown>},
    ]);
  };

  const handleUpdateRecipe = (id: string, patch: Partial<RecipeItem>) => {
    setState((prev) => {
      const nextList = prev.recipes.map((r) => (r.id === id ? {...r, ...patch} : r));
      const updated = nextList.find((r) => r.id === id);
      if (updated) {
        queueAndSync([
          {
            action: 'updateRow',
            sheet: 'Recipes',
            item: updated as unknown as Record<string, unknown>,
            upsert: true,
          },
        ]);
      }
      return {...prev, recipes: nextList};
    });
  };

  const handleDeleteRecipe = (id: string) => {
    setState((prev) => ({
      ...prev,
      recipes: prev.recipes.filter((r) => r.id !== id),
    }));
    queueAndSync([{action: 'deleteRow', sheet: 'Recipes', id}]);
    showToast('Рецепт удалён');
  };

  const handleAddProduct = (product: ProductItem) => {
    setState((prev) => ({...prev, products: [...prev.products, product]}));
    queueAndSync([
      {action: 'addRow', sheet: 'Products', item: product as unknown as Record<string, unknown>},
    ]);
  };

  const handleDeleteProduct = (id: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
    queueAndSync([{action: 'deleteRow', sheet: 'Products', id}]);
    showToast('Продукт удалён');
  };

  const handleAddReport = (report: NutritionistReport) => {
    setState((prev) => ({...prev, reports: [...prev.reports, report]}));
    queueAndSync([
      {action: 'addRow', sheet: 'Reports', item: report as unknown as Record<string, unknown>},
    ]);
  };

  const showMedReminderBanner = dueMedSlots.length > 0 && Date.now() > snoozedUntil;

  return (
    <>
      <DoctorPrintArea state={state} />

      <div className="min-h-screen flex flex-col pb-28">
        <OfflineIndicator />

        {/* Sticky Medication Reminder Banner */}
        {showMedReminderBanner && (
          <div className="sticky top-0 z-40 px-3 pt-2">
            <div className="max-w-3xl mx-auto rounded-2xl bg-amber-500 text-black px-4 py-2.5 shadow-lg flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 text-xs">
                <BellRing className="w-4 h-4 shrink-0" />
                <div className="truncate font-extrabold">
                  Пора принять: {dueMedSlots[0].med.name} ({dueMedSlots[0].scheduled_time})
                  {dueMedSlots.length > 1 ? ` +${dueMedSlots.length - 1}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() =>
                    handleMarkMedStatus(
                      dueMedSlots[0].med.id,
                      dueMedSlots[0].scheduled_time,
                      'taken',
                      todayStr,
                    )
                  }
                  className="px-2.5 py-1 rounded-xl bg-black text-white text-[11px] font-extrabold"
                >
                  Принял
                </button>
                <button
                  onClick={() => setSnoozedUntil(Date.now() + 30 * 60 * 1000)}
                  className="p-1 rounded-lg hover:bg-black/10"
                  title="Напомнить позже"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active View */}
        {activeTab === 'today' && (
          <TodayTab
            state={state}
            activeDate={activeDate}
            selectedDateOffset={selectedDateOffset}
            onChangeDate={(delta) => setSelectedDateOffset((prev) => prev + delta)}
            onToggleTheme={handleToggleTheme}
            onSwitchTab={setActiveTab}
            onOpenProfile={() => setProfileOpen(true)}
            onOpenAddFood={(meal, openAi) => {
              setFoodDrawerMeal(meal);
              setFoodDrawerAiTab(openAi ? 'ai' : 'recent');
              setFoodDrawerOpen(true);
            }}
            onOpenMedsModal={() => setMedsOpen(true)}
            onOpenVitaminModal={() => setVitaminOpen(true)}
            onAddWater={handleAddWater}
            onRemoveLastWater={handleRemoveLastWater}
            onDeleteDiaryItem={handleDeleteDiaryItem}
            onMarkMedStatus={handleMarkMedStatus}
            onClearMedLog={handleClearMedLog}
            onLogSosMed={handleLogSosMed}
            onEnableNotifications={handleEnableNotifications}
            gasConnected={!!gasUrl}
            isSyncingGas={isSyncingGas}
            onCloudSync={() => {
              if (gasUrl) void syncWithGas(gasUrl, true);
              else setProfileOpen(true);
            }}
          />
        )}

        {activeTab === 'health' && (
          <HealthTab
            state={state}
            activeDate={activeDate}
            selectedDateOffset={selectedDateOffset}
            onChangeDate={(delta) => setSelectedDateOffset((prev) => prev + delta)}
            onToggleTheme={handleToggleTheme}
            onAddHealthEntry={handleAddHealthEntry}
            onImportHealthEntries={handleImportHealthEntries}
            onDeleteHealthEntry={handleDeleteHealthEntry}
            onPrintDoctorReport={handlePrintDoctorReport}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsTab
            state={state}
            onToggleTheme={handleToggleTheme}
            onPrintDoctorReport={handlePrintDoctorReport}
            onAddReport={handleAddReport}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'plan' && (
          <PlanTab
            state={state}
            activeDate={activeDate}
            onToggleTheme={handleToggleTheme}
            onSwitchTab={setActiveTab}
            onUpdateProfile={handleUpdateProfile}
            onSetMealPlan={handleSetMealPlan}
            onUpdateMealPlanItem={handleUpdateMealPlanItem}
            onAddShoppingItems={handleAddShoppingItems}
            onAddRecipe={handleAddRecipe}
            onUpdateRecipe={handleUpdateRecipe}
            onDeleteRecipe={handleDeleteRecipe}
            onAddProduct={handleAddProduct}
            onDeleteProduct={handleDeleteProduct}
            onLogDiaryItem={(entry) => handleAddDiaryItems([entry])}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'shopping' && (
          <ShoppingTab
            items={state.shoppingList}
            theme={state.profile.theme}
            onToggleTheme={handleToggleTheme}
            onSwitchTab={setActiveTab}
            onToggleItem={handleToggleShoppingItem}
            onAddItem={(item) => handleAddShoppingItems([item], false)}
            onDeleteItem={handleDeleteShoppingItem}
            onClearChecked={handleClearCheckedShopping}
          />
        )}

        {/* Toast Notification with Undo */}
        {toast && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md">
            <div
              className={`rounded-2xl px-4 py-3 shadow-2xl flex items-center justify-between gap-3 text-xs font-bold ${
                toast.type === 'error'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
              }`}
            >
              <span className="truncate">{toast.message}</span>
              {toast.onUndo && (
                <button
                  onClick={() => {
                    toast.onUndo?.();
                    setToast(null);
                  }}
                  className="px-2.5 py-1 rounded-xl bg-[#69e761] text-black font-extrabold flex items-center gap-1 shrink-0"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Отменить</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Fixed Native Mobile Bottom Dock */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 px-3 pb-3 safe-bottom pointer-events-none">
          <div className="max-w-lg mx-auto dock-bar rounded-3xl px-2 py-1.5 grid grid-cols-5 items-center pointer-events-auto">
            <button
              onClick={() => setActiveTab('today')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition ${
                activeTab === 'today'
                  ? 'text-emerald-600 dark:text-[#69e761]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <BookOpen className="w-5 h-5" />
              <span className="text-[10px] font-extrabold">Дневник</span>
            </button>

            <button
              onClick={() => setActiveTab('health')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition ${
                activeTab === 'health'
                  ? 'text-emerald-600 dark:text-[#69e761]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Activity className="w-5 h-5" />
              <span className="text-[10px] font-extrabold">Здоровье</span>
            </button>

            <div className="flex items-center justify-center">
              <button
                onClick={() => {
                  setFoodDrawerMeal('Обед');
                  setFoodDrawerAiTab('recent');
                  setFoodDrawerOpen(true);
                }}
                className="w-12 h-12 -mt-5 rounded-full bg-[#69e761] text-black shadow-lg shadow-emerald-500/30 flex items-center justify-center active:scale-90 transition"
                aria-label="Добавить еду"
              >
                <Plus className="w-6 h-6 stroke-[2.75]" />
              </button>
            </div>

            <button
              onClick={() => setActiveTab('analytics')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition ${
                activeTab === 'analytics'
                  ? 'text-emerald-600 dark:text-[#69e761]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <BarChart3 className="w-5 h-5" />
              <span className="text-[10px] font-extrabold">Прогресс</span>
            </button>

            <button
              onClick={() => setActiveTab('plan')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition ${
                activeTab === 'plan' || activeTab === 'shopping'
                  ? 'text-emerald-600 dark:text-[#69e761]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <CalendarDays className="w-5 h-5" />
              <span className="text-[10px] font-extrabold">План</span>
            </button>
          </div>
        </nav>

        {/* Modals & Drawers */}
        <AddFoodDrawer
          isOpen={foodDrawerOpen}
          initialMealType={foodDrawerMeal}
          initialTab={foodDrawerAiTab}
          activeDate={activeDate}
          state={state}
          onClose={() => setFoodDrawerOpen(false)}
          onAddFoodItems={handleAddDiaryItems}
          onShowToast={showToast}
        />

        <ProfileModal
          isOpen={profileOpen}
          state={state}
          gasUrl={gasUrl}
          isSyncingGas={isSyncingGas}
          pendingOpsCount={pendingOpsCount}
          onClose={() => setProfileOpen(false)}
          onSaveProfile={(profile) => {
            setState((prev) => ({...prev, profile}));
            queueAndSync([
              {action: 'saveProfile', profile: profile as unknown as Record<string, unknown>},
            ]);
            showToast('Профиль обновлён');
          }}
          onImportBackup={(imported) => {
            setState(imported);
            showToast('Резервная копия применена');
          }}
          onConnectAndPullGas={handleConnectAndPullGas}
          onPushAllToGas={handlePushAllToGas}
          onDisconnectGas={handleDisconnectGas}
          onEnableNotifications={handleEnableNotifications}
          onSendTestNotification={handleSendTestNotification}
          onShowToast={showToast}
        />

        <MedsModal
          isOpen={medsOpen}
          medications={state.medications}
          onClose={() => setMedsOpen(false)}
          onSaveMed={handleSaveMed}
          onDeleteMed={handleDeleteMed}
          onShowToast={showToast}
        />

        <VitaminModal
          isOpen={vitaminOpen}
          activeDate={activeDate}
          onClose={() => setVitaminOpen(false)}
          onAddVitamin={(entry) => handleAddDiaryItems([entry])}
          onShowToast={showToast}
        />
      </div>
    </>
  );
}
