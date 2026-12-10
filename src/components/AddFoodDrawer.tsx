import React, {useState} from 'react';
import {Camera, Check, Plus, RefreshCw, Sparkles, X} from 'lucide-react';
import {ALL_MICRO_KEYS, MEAL_CONFIG} from '../constants';
import {AppState, DiaryEntry, MicroValues, ProductItem} from '../types';
import {queryAiJson} from '../utils/api';
import {
  compressImageToBase64,
  getEmptyMicros,
  getPevznerObj,
  normalizeDateStr,
  nowTime,
  safeParseJsonObj,
  uid,
} from '../utils/storage';

interface Props {
  isOpen: boolean;
  initialMealType: string;
  initialTab?: 'recent' | 'recipes' | 'products' | 'ai';
  activeDate: string;
  state: AppState;
  onClose: () => void;
  onAddFoodItems: (entries: DiaryEntry[]) => void;
  onShowToast: (msg: string, type?: 'info' | 'error') => void;
}

interface ParsedFoodCandidate {
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  micros?: Partial<MicroValues>;
}

interface AiMealIdea {
  dish_name: string;
  grams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  reason: string;
  micros?: Partial<MicroValues>;
}

export const AddFoodDrawer: React.FC<Props> = ({
  isOpen,
  initialMealType,
  initialTab = 'recent',
  activeDate,
  state,
  onClose,
  onAddFoodItems,
  onShowToast,
}) => {
  const [mealType, setMealType] = useState(initialMealType || 'Завтрак');
  const [drawerTab, setDrawerTab] = useState<'recent' | 'recipes' | 'products' | 'ai'>(initialTab);
  const [queryText, setQueryText] = useState('');
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoBase64, setPhotoBase64] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [parsedList, setParsedList] = useState<ParsedFoodCandidate[]>([]);

  // Product grams picker
  const [selectedProd, setSelectedProd] = useState<ProductItem | null>(null);
  const [prodGrams, setProdGrams] = useState('100');

  // "What to eat?" AI ideas
  const [aiIdeas, setAiIdeas] = useState<AiMealIdea[]>([]);
  const [loadingIdeas, setLoadingIdeas] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  React.useEffect(() => {
    if (isOpen) {
      setMealType(initialMealType || 'Завтрак');
      setDrawerTab(initialTab || 'recent');
      setParsedList([]);
      setSelectedProd(null);
    }
  }, [isOpen, initialMealType, initialTab]);

  if (!isOpen) return null;

  const dayDiary = state.diary.filter((d) => normalizeDateStr(d.date) === activeDate);
  const eatenKcal = Math.round(dayDiary.reduce((s, d) => s + (Number(d.kcal) || 0), 0));
  const eatenP = Math.round(dayDiary.reduce((s, d) => s + (Number(d.protein) || 0), 0));
  const eatenF = Math.round(dayDiary.reduce((s, d) => s + (Number(d.fat) || 0), 0));
  const eatenC = Math.round(dayDiary.reduce((s, d) => s + (Number(d.carbs) || 0), 0));

  const p = state.profile;
  const remKcal = Math.max(0, (Number(p.kcal_goal) || 2365) - eatenKcal);
  const dietObj = getPevznerObj(p.pevzner_diet);

  // Unique recent food entries
  const recentFoods: DiaryEntry[] = [];
  const seenNames = new Set<string>();
  for (let i = state.diary.length - 1; i >= 0; i--) {
    const it = state.diary[i];
    if (it.entry_kind === 'vitamin' || it.meal_type === 'Витамины') continue;
    const key = it.name.trim().toLowerCase();
    if (key && !seenNames.has(key)) {
      seenNames.add(key);
      recentFoods.push(it);
      if (recentFoods.length >= 20) break;
    }
  }

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const {dataUrl, base64} = await compressImageToBase64(file);
      setPhotoPreview(dataUrl);
      setPhotoBase64(base64);
    } catch {
      onShowToast('Не удалось обработать фото блюда', 'error');
    }
    e.target.value = '';
  };

  const handleAnalyzeFood = async () => {
    if (!queryText.trim() && !photoBase64) {
      return onShowToast('Введите описание еды или сфотографируйте блюдо', 'error');
    }
    setAnalyzing(true);
    try {
      const prompt = `Распознай продукты или блюда (из текста "${queryText.trim()}" и/или прикреплённого фото) и рассчитай точное КБЖУ и 21 микронутриент для указанных порций.
Верни строго JSON:
{
  "items": [
    {
      "name": "Название блюда/продукта",
      "grams": 150,
      "kcal": 240,
      "protein": 22,
      "fat": 8,
      "carbs": 18,
      "micros": {${ALL_MICRO_KEYS.map((k) => `"${k}": 0`).join(', ')}}
    }
  ]
}`;

      const res = await queryAiJson<{items?: ParsedFoodCandidate[]}>({
        prompt,
        imageBase64: photoBase64 || null,
        mimeType: photoBase64 ? 'image/jpeg' : null,
      });

      const items = Array.isArray(res.items) ? res.items : [];
      if (!items.length) throw new Error('Не удалось распознать блюда');
      setParsedList(items);
    } catch (e: unknown) {
      onShowToast(e instanceof Error ? e.message : 'Ошибка расчёта еды', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmParsed = () => {
    if (!parsedList.length) return;
    const t = nowTime();
    const entries: DiaryEntry[] = parsedList.map((item) => ({
      id: uid(),
      date: activeDate,
      time: t,
      meal_type: mealType,
      name: item.name,
      grams: Math.round(Number(item.grams) || 100),
      kcal: Math.round(Number(item.kcal) || 0),
      protein: Math.round(Number(item.protein) || 0),
      fat: Math.round(Number(item.fat) || 0),
      carbs: Math.round(Number(item.carbs) || 0),
      entry_kind: 'food',
      notes: photoBase64 ? 'Фотоанализ ИИ' : 'Расчёт ИИ',
      ...getEmptyMicros(),
      ...(item.micros || {}),
    }));
    onAddFoodItems(entries);
    onShowToast(`Добавлено в ${mealType}: ${entries.length} поз.`);
    setParsedList([]);
    setQueryText('');
    setPhotoPreview('');
    setPhotoBase64('');
    onClose();
  };

  const handleQuickAddDiary = (src: DiaryEntry) => {
    onAddFoodItems([
      {
        ...src,
        id: uid(),
        date: activeDate,
        time: nowTime(),
        meal_type: mealType,
      },
    ]);
    onShowToast(`Добавлено в ${mealType}: ${src.name}`);
    onClose();
  };

  const handleFetchWhatToEat = async (feedback = '') => {
    setLoadingIdeas(true);
    try {
      const prompt = `Посоветуй 3 конкретных блюда на ${mealType}.
Осталось на сегодня: ${remKcal} ккал, Б ${Math.max(0, p.protein_goal - eatenP)}г, Ж ${Math.max(0, p.fat_goal - eatenF)}г, У ${Math.max(0, p.carbs_goal - eatenC)}г.
Диета Певзнера: ${dietObj.title}. Пожелания: ${p.family_preferences}.
${feedback ? `Пользователь отклонил прошлые варианты с комментарием: "${feedback}". Учти это обязательно.` : ''}
Верни строго JSON:
{"suggestions":[{"dish_name":"...","grams":280,"kcal":410,"protein":32,"fat":14,"carbs":38,"reason":"Почему подходит под остаток КБЖУ","micros":{${ALL_MICRO_KEYS.map((k) => `"${k}": 0`).join(', ')}}}]}`;

      const res = await queryAiJson<{suggestions?: AiMealIdea[]}>({prompt});
      setAiIdeas(Array.isArray(res.suggestions) ? res.suggestions : []);
      setRejectReason('');
    } catch (e: unknown) {
      onShowToast(e instanceof Error ? e.message : 'Ошибка подбора блюд', 'error');
    } finally {
      setLoadingIdeas(false);
    }
  };

  const handleAcceptIdea = (idea: AiMealIdea) => {
    onAddFoodItems([
      {
        id: uid(),
        date: activeDate,
        time: nowTime(),
        meal_type: mealType,
        name: idea.dish_name,
        grams: Math.round(Number(idea.grams) || 250),
        kcal: Math.round(Number(idea.kcal) || 0),
        protein: Math.round(Number(idea.protein) || 0),
        fat: Math.round(Number(idea.fat) || 0),
        carbs: Math.round(Number(idea.carbs) || 0),
        entry_kind: 'food',
        notes: 'Совет ИИ-диетолога',
        ...getEmptyMicros(),
        ...(idea.micros || {}),
      },
    ]);
    onShowToast(`Добавлено в ${mealType}: ${idea.dish_name}`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 dark:bg-[#111312] text-slate-900 dark:text-white flex flex-col overflow-hidden">
      {/* Header */}
      <div className="safe-top px-4 pb-3 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#1b1e1d]">
        <div className="max-w-3xl mx-auto space-y-3">
          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] rounded-full app-surface-subtle flex items-center justify-center"
              aria-label="Закрыть"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="font-display text-base font-extrabold">Добавить еду</h2>
            <div className="text-xs font-extrabold text-emerald-600 dark:text-[#69e761] font-num">
              Осталось {remKcal} ккал
            </div>
          </div>

          {/* Meal Selector */}
          <div className="grid grid-cols-4 gap-1.5 text-xs font-bold">
            {MEAL_CONFIG.map((m) => (
              <button
                key={m.key}
                onClick={() => setMealType(m.key)}
                className={`py-2 rounded-xl transition ${
                  mealType === m.key
                    ? 'bg-[#69e761] text-black font-extrabold'
                    : 'app-surface-subtle text-slate-500 dark:text-slate-400'
                }`}
              >
                {m.title}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="max-w-3xl mx-auto space-y-4 pb-10">
          {/* AI Input / Camera Food Analyzer */}
          <div className="app-card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAnalyzeFood()}
                placeholder="Что вы съели? Например: омлет из 3 яиц и тост..."
                className="flex-1 app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs outline-none"
              />
              <label
                className="min-w-[44px] min-h-[44px] rounded-xl app-surface-subtle flex items-center justify-center cursor-pointer shrink-0"
                title="Распознать по фото"
              >
                <Camera className="w-5 h-5 text-emerald-500" />
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>
            </div>

            {photoPreview && (
              <div className="relative w-28 h-28 rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10">
                <img src={photoPreview} alt="Блюдо" className="w-full h-full object-cover" />
                <button
                  onClick={() => {
                    setPhotoPreview('');
                    setPhotoBase64('');
                  }}
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white text-xs font-bold"
                >
                  ×
                </button>
              </div>
            )}

            <button
              onClick={handleAnalyzeFood}
              disabled={analyzing}
              className="w-full min-h-[42px] rounded-xl bg-[#69e761] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{analyzing ? 'ИИ считает КБЖУ и витамины...' : 'Рассчитать через ИИ'}</span>
            </button>

            {parsedList.length > 0 && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                {parsedList.map((it, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl app-surface-subtle flex items-center justify-between gap-2 text-xs font-num"
                  >
                    <div>
                      <div className="font-bold">
                        {it.name} · {Math.round(it.grams)} г
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {Math.round(it.kcal)} ккал · Б {Math.round(it.protein)} · Ж{' '}
                        {Math.round(it.fat)} · У {Math.round(it.carbs)}
                      </div>
                    </div>
                  </div>
                ))}
                <button
                  onClick={handleConfirmParsed}
                  className="w-full min-h-[42px] rounded-xl bg-emerald-600 text-white font-extrabold text-xs flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Записать в {mealType}</span>
                </button>
              </div>
            )}
          </div>

          {/* Subtabs */}
          <div className="grid grid-cols-4 gap-1 p-1 app-card text-[11px] font-bold">
            {[
              {id: 'recent' as const, label: 'Недавние'},
              {id: 'recipes' as const, label: 'Рецепты'},
              {id: 'products' as const, label: 'Продукты'},
              {id: 'ai' as const, label: '✨ ИИ-совет'},
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setDrawerTab(t.id);
                  if (t.id === 'ai' && !aiIdeas.length) handleFetchWhatToEat();
                }}
                className={`min-h-[38px] rounded-xl transition ${
                  drawerTab === t.id
                    ? 'bg-[#69e761] text-black font-extrabold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* RECENT */}
          {drawerTab === 'recent' && (
            <div className="space-y-2">
              {!recentFoods.length ? (
                <div className="app-card p-6 text-center text-xs text-slate-400">
                  Пока нет недавних блюд. Используйте расчёт выше или выберите рецепт.
                </div>
              ) : (
                recentFoods.map((it) => (
                  <div
                    key={it.id}
                    className="app-card p-3.5 flex items-center justify-between gap-2 text-xs font-num"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">
                        {it.name} · {it.grams} г
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {Math.round(it.kcal)} ккал · Б {Math.round(it.protein)} · Ж{' '}
                        {Math.round(it.fat)} · У {Math.round(it.carbs)}
                      </div>
                    </div>
                    <button
                      onClick={() => handleQuickAddDiary(it)}
                      className="min-w-[40px] min-h-[40px] rounded-xl bg-[#69e761] text-black flex items-center justify-center shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* RECIPES */}
          {drawerTab === 'recipes' && (
            <div className="space-y-2">
              {!state.recipes.length ? (
                <div className="app-card p-6 text-center text-xs text-slate-400">
                  В вашей книге пока нет рецептов. Добавьте их во вкладке «План».
                </div>
              ) : (
                state.recipes.map((rec) => (
                  <div
                    key={rec.id}
                    className="app-card p-3.5 flex items-center justify-between gap-2 text-xs font-num"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{rec.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rec.kcal} ккал · Б {rec.protein} · Ж {rec.fat} · У {rec.carbs}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        const micros = safeParseJsonObj<Partial<MicroValues>>(rec.micros_json, {});
                        onAddFoodItems([
                          {
                            id: uid(),
                            date: activeDate,
                            time: nowTime(),
                            meal_type: mealType,
                            name: rec.title,
                            grams: 300,
                            kcal: rec.kcal,
                            protein: rec.protein,
                            fat: rec.fat,
                            carbs: rec.carbs,
                            entry_kind: 'food',
                            notes: 'Рецепт (1 порц.)',
                            ...getEmptyMicros(),
                            ...micros,
                          },
                        ]);
                        onShowToast(`Добавлено в ${mealType}: ${rec.title}`);
                        onClose();
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-[#69e761] text-black font-extrabold shrink-0"
                    >
                      + Порция
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* PRODUCTS */}
          {drawerTab === 'products' && (
            <div className="space-y-2.5">
              {selectedProd && (
                <div className="app-card p-4 border-2 border-[#69e761] space-y-3">
                  <div className="text-xs font-extrabold">{selectedProd.name}</div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      inputMode="numeric"
                      value={prodGrams}
                      onChange={(e) => setProdGrams(e.target.value)}
                      className="w-24 app-surface-subtle rounded-xl p-2 text-center font-extrabold text-sm font-num outline-none"
                    />
                    <span className="text-xs text-slate-500">грамм</span>
                    <button
                      onClick={() => {
                        const g = Math.max(1, Number(prodGrams) || 100);
                        const mult = g / 100;
                        const baseMicros = safeParseJsonObj<Partial<MicroValues>>(
                          selectedProd.micros_json,
                          {},
                        );
                        onAddFoodItems([
                          {
                            id: uid(),
                            date: activeDate,
                            time: nowTime(),
                            meal_type: mealType,
                            name: selectedProd.name,
                            grams: g,
                            kcal: Math.round(selectedProd.kcal_100 * mult),
                            protein: Math.round(selectedProd.protein_100 * mult),
                            fat: Math.round(selectedProd.fat_100 * mult),
                            carbs: Math.round(selectedProd.carbs_100 * mult),
                            entry_kind: 'food',
                            notes: 'Из продуктов',
                            ...getEmptyMicros(),
                            ...baseMicros,
                          },
                        ]);
                        onShowToast(`Добавлено: ${selectedProd.name} (${g} г)`);
                        onClose();
                      }}
                      className="ml-auto px-4 py-2 rounded-xl bg-[#69e761] text-black text-xs font-extrabold"
                    >
                      Добавить
                    </button>
                  </div>
                </div>
              )}

              {!state.products.length ? (
                <div className="app-card p-6 text-center text-xs text-slate-400">
                  База продуктов пуста. Отсканируйте этикетки во вкладке «План → Продукты».
                </div>
              ) : (
                state.products.map((pr) => (
                  <div
                    key={pr.id}
                    className="app-card p-3.5 flex items-center justify-between gap-2 text-xs font-num"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{pr.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {pr.kcal_100} ккал / 100 г · Б {pr.protein_100} · Ж {pr.fat_100} · У{' '}
                        {pr.carbs_100}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedProd(pr);
                        setProdGrams('100');
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-[#69e761] text-black font-extrabold shrink-0"
                    >
                      Выбрать
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* AI SUGGESTIONS ("Что съесть?") */}
          {drawerTab === 'ai' && (
            <div className="space-y-3">
              {loadingIdeas ? (
                <div className="app-card p-6 text-center text-xs font-bold text-emerald-600 dark:text-[#69e761]">
                  Подбираю лучшие блюда под ваш остаток КБЖУ...
                </div>
              ) : (
                <>
                  {aiIdeas.map((idea, i) => (
                    <div key={i} className="app-card p-4 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-extrabold">{idea.dish_name}</div>
                          <div className="text-[11px] text-emerald-600 dark:text-[#69e761] font-bold font-num mt-0.5">
                            {idea.grams} г · {idea.kcal} ккал · Б {idea.protein} · Ж {idea.fat} · У{' '}
                            {idea.carbs}
                          </div>
                        </div>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 leading-relaxed">
                        {idea.reason}
                      </div>
                      <button
                        onClick={() => handleAcceptIdea(idea)}
                        className="w-full min-h-[38px] rounded-xl bg-[#69e761] text-black font-extrabold text-xs"
                      >
                        Принять и добавить в {mealType}
                      </button>
                    </div>
                  ))}

                  <div className="app-card p-3.5 space-y-2">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Если не подходит, напишите почему (например: хочу сладкое / без молочки)..."
                      className="w-full app-surface-subtle rounded-xl p-2.5 text-xs outline-none"
                    />
                    <button
                      onClick={() => handleFetchWhatToEat(rejectReason)}
                      className="w-full min-h-[40px] rounded-xl app-surface-subtle text-xs font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Предложить другие варианты</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
