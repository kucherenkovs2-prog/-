import React, {useRef, useState} from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Moon,
  RefreshCw,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  ALL_MICRO_KEYS,
  DAYS_ORDER,
  DAYS_SHORT,
  MEALS_ORDER,
  PEVZNER_DIETS_LIST,
} from '../constants';
import {
  AppState,
  DiaryEntry,
  MainTab,
  MealPlanItem,
  MicroValues,
  PlanSubtab,
  ProductItem,
  ProfileData,
  RecipeItem,
  ShoppingItem,
} from '../types';
import {enrichFoodImages, findFoodImage, queryAiJson} from '../utils/api';
import {
  compressImageToBase64,
  getEmptyMicros,
  getPevznerObj,
  nowTime,
  safeParseJsonObj,
  uid,
} from '../utils/storage';

interface Props {
  state: AppState;
  activeDate: string;
  onToggleTheme: () => void;
  onSwitchTab: (tab: MainTab) => void;
  onUpdateProfile: (patch: Partial<ProfileData>) => void;
  onSetMealPlan: (items: MealPlanItem[]) => void;
  onUpdateMealPlanItem: (id: string, patch: Partial<MealPlanItem>) => void;
  onAddShoppingItems: (items: ShoppingItem[], replaceUnchecked?: boolean) => void;
  onAddRecipe: (recipe: RecipeItem) => void;
  onUpdateRecipe: (id: string, patch: Partial<RecipeItem>) => void;
  onDeleteRecipe: (id: string) => void;
  onAddProduct: (product: ProductItem) => void;
  onDeleteProduct: (id: string) => void;
  onLogDiaryItem: (entry: DiaryEntry) => void;
  onShowToast: (msg: string, type?: 'info' | 'error') => void;
}

interface PlanIngredient {
  name: string;
  amount: string;
  category?: string;
}

export const PlanTab: React.FC<Props> = ({
  state,
  activeDate,
  onToggleTheme,
  onSwitchTab,
  onUpdateProfile,
  onSetMealPlan,
  onUpdateMealPlanItem,
  onAddShoppingItems,
  onAddRecipe,
  onUpdateRecipe,
  onDeleteRecipe,
  onAddProduct,
  onDeleteProduct,
  onLogDiaryItem,
  onShowToast,
}) => {
  const [subtab, setSubtab] = useState<PlanSubtab>('week');
  const [dayIdx, setDayIdx] = useState<number>(() => {
    const jsDay = new Date().getDay();
    return jsDay === 0 ? 6 : jsDay - 1;
  });
  const [showSettings, setShowSettings] = useState(false);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [regenTarget, setRegenTarget] = useState<MealPlanItem | null>(null);
  const [regenComment, setRegenComment] = useState('');
  const [regenLoading, setRegenLoading] = useState(false);

  // Swipe tracking
  const touchStartX = useRef<number | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);

  // Recipes state
  const [recipeText, setRecipeText] = useState('');
  const [parsingRecipe, setParsingRecipe] = useState(false);
  const [imgLoadingId, setImgLoadingId] = useState<string | null>(null);

  // Products state
  const [productInput, setProductInput] = useState('');
  const [productPhotoPreview, setProductPhotoPreview] = useState('');
  const [productPhotoBase64, setProductPhotoBase64] = useState('');
  const [scanningProduct, setScanningProduct] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [gramsPickerProduct, setGramsPickerProduct] = useState<ProductItem | null>(null);
  const [gramsValue, setGramsValue] = useState('100');

  const p = state.profile;
  const dietObj = getPevznerObj(p.pevzner_diet);
  const unboughtCount = state.shoppingList.filter(
    (i) => String(i.checked).toUpperCase() !== 'TRUE',
  ).length;

  const currentDayName = DAYS_ORDER[dayIdx] || DAYS_ORDER[0];
  const dayMeals = state.mealPlan.filter((m) => m.day === currentDayName);

  const handleGenerateWeekPlan = async () => {
    setGeneratingPlan(true);
    try {
      const prompt = `Составь сбалансированный план питания на 7 дней (${DAYS_ORDER.join(', ')}) для семьи из ${p.family_size || 1} человек.
Пожелания: ${p.family_preferences || 'простые домашние блюда'}.
Целевая калорийность на 1 человека в день: ~${p.kcal_goal} ккал (Б ${p.protein_goal}г, Ж ${p.fat_goal}г, У ${p.carbs_goal}г).
Лечебная диета (Певзнер): ${dietObj.id !== 'none' ? `${dietObj.title} — строго соблюдай правила: ${dietObj.desc}` : 'стандартный рацион'}.
Верни строго JSON объект:
{
  "plan": [
    {
      "day": "Понедельник",
      "meal_type": "Завтрак",
      "dish_name": "Овсяная каша с ягодами и орехами",
      "portions": ${p.family_size || 1},
      "kcal_per_portion": 420,
      "ingredients": [{"name": "Овсяные хлопья", "amount": "180 г", "category": "Бакалея"}],
      "image_query": "oatmeal porridge berries"
    }
  ]
}
Для каждого из 7 дней сгенерируй 4 приёма пищи: ${MEALS_ORDER.join(', ')}. Всего 28 элементов. Ингредиенты указывай на всю семью (${p.family_size || 1} порц.). "image_query" пиши коротким запросом на английском (2-3 слова).`;

      const res = await queryAiJson<{
        plan?: Array<{
          day: string;
          meal_type: string;
          dish_name: string;
          portions?: number;
          kcal_per_portion?: number;
          ingredients?: PlanIngredient[];
          image_query?: string;
        }>;
      }>({prompt});

      const items = Array.isArray(res.plan) ? res.plan : [];
      if (!items.length) throw new Error('ИИ не вернул список блюд');

      const queries = items.map((i) => i.image_query || i.dish_name || '');
      let urls: string[] = [];
      try {
        urls = await enrichFoodImages(queries);
      } catch {
        urls = [];
      }

      const mapped: MealPlanItem[] = items.map((item, idx) => ({
        id: uid(),
        day: DAYS_ORDER.includes(item.day) ? item.day : DAYS_ORDER[Math.floor(idx / 4) % 7],
        meal_type: MEALS_ORDER.includes(item.meal_type)
          ? item.meal_type
          : MEALS_ORDER[idx % 4],
        dish_name: String(item.dish_name || 'Домашнее блюдо'),
        portions: Number(item.portions) || p.family_size || 1,
        kcal_per_portion: Math.round(Number(item.kcal_per_portion) || 400),
        ingredients_json: JSON.stringify(Array.isArray(item.ingredients) ? item.ingredients : []),
        image_url: urls[idx] || '',
      }));

      onSetMealPlan(mapped);
      onShowToast(`План на 7 дней готов (${mapped.length} блюд)`);
    } catch (e: unknown) {
      onShowToast(e instanceof Error ? e.message : 'Ошибка генерации плана', 'error');
    } finally {
      setGeneratingPlan(false);
    }
  };

  const handleRegenMeal = async () => {
    if (!regenTarget) return;
    setRegenLoading(true);
    try {
      const prompt = `Замени одно блюдо в плане питания на ${regenTarget.day}, приём пищи: ${regenTarget.meal_type}.
Текущее блюдо: "${regenTarget.dish_name}".
Пожелание пользователя к замене: "${regenComment.trim() || 'предложи другое вкусное и полезное блюдо'}".
Порций: ${regenTarget.portions}. Целевая калорийность порции ~${regenTarget.kcal_per_portion || 450} ккал.
Диета Певзнера: ${dietObj.id !== 'none' ? dietObj.title : 'обычный рацион'}.
Верни строго JSON:
{"dish_name":"...","kcal_per_portion":450,"ingredients":[{"name":"...","amount":"...","category":"..."}],"image_query":"english food photo query"}`;

      const res = await queryAiJson<{
        dish_name?: string;
        kcal_per_portion?: number;
        ingredients?: PlanIngredient[];
        image_query?: string;
      }>({prompt});

      const imgUrl = await findFoodImage(res.image_query || res.dish_name || '');
      onUpdateMealPlanItem(regenTarget.id, {
        dish_name: String(res.dish_name || regenTarget.dish_name),
        kcal_per_portion: Math.round(Number(res.kcal_per_portion) || regenTarget.kcal_per_portion),
        ingredients_json: JSON.stringify(Array.isArray(res.ingredients) ? res.ingredients : []),
        image_url: imgUrl || '',
      });
      onShowToast('Блюдо обновлено');
      setRegenTarget(null);
      setRegenComment('');
    } catch (e: unknown) {
      onShowToast(e instanceof Error ? e.message : 'Ошибка замены блюда', 'error');
    } finally {
      setRegenLoading(false);
    }
  };

  const handleGenerateShoppingFromPlan = () => {
    if (!state.mealPlan.length) {
      return onShowToast('Сначала соберите план питания на неделю', 'error');
    }
    const itemsMap = new Map<string, ShoppingItem>();
    for (const meal of state.mealPlan) {
      const ings = safeParseJsonObj<PlanIngredient[]>(meal.ingredients_json, []);
      for (const ing of ings) {
        const name = String(ing.name || '').trim();
        if (!name) continue;
        const key = name.toLowerCase();
        const prev = itemsMap.get(key);
        if (prev) {
          prev.amount = prev.amount && ing.amount ? `${prev.amount} + ${ing.amount}` : prev.amount || ing.amount || '';
        } else {
          itemsMap.set(key, {
            id: uid(),
            name,
            amount: String(ing.amount || ''),
            category: String(ing.category || 'Прочее'),
            checked: 'FALSE',
          });
        }
      }
    }
    const list = Array.from(itemsMap.values());
    if (!list.length) return onShowToast('Ингредиенты в плане не найдены', 'error');
    onAddShoppingItems(list, false);
    onShowToast(`Добавлено в покупки: ${list.length} поз.`);
    onSwitchTab('shopping');
  };

  const handleEatPlanMeal = (meal: MealPlanItem) => {
    const kcal = Math.round(Number(meal.kcal_per_portion) || 400);
    const estProt = Math.round((kcal * 0.25) / 4);
    const estFat = Math.round((kcal * 0.3) / 9);
    const estCarbs = Math.round((kcal * 0.45) / 4);
    onLogDiaryItem({
      id: uid(),
      date: activeDate,
      time: nowTime(),
      meal_type: meal.meal_type || 'Обед',
      name: meal.dish_name,
      grams: 300,
      kcal,
      protein: estProt,
      fat: estFat,
      carbs: estCarbs,
      entry_kind: 'food',
      notes: 'Из плана питания',
      ...getEmptyMicros(),
    });
    onShowToast(`Добавлено в ${meal.meal_type}: ${meal.dish_name}`);
  };

  const handleParseRecipe = async () => {
    const raw = recipeText.trim();
    if (!raw) return onShowToast('Введите описание или текст рецепта', 'error');
    setParsingRecipe(true);
    try {
      const prompt = `Разбери рецепт или идею блюда и рассчитай КБЖУ и 21 микронутриент на 1 порцию.
Текст: "${raw}"
Верни строго JSON:
{
  "title": "Название блюда",
  "servings": 2,
  "kcal": 450,
  "protein": 28,
  "fat": 16,
  "carbs": 45,
  "ingredients": ["Курица 300г", "Гречка 150г"],
  "instructions": "Пошаговый способ приготовления...",
  "tags": "Обед, Высокий белок",
  "image_query": "chicken buckwheat bowl",
  "micros": {${ALL_MICRO_KEYS.map((k) => `"${k}": 0`).join(', ')}}
}`;
      const r = await queryAiJson<{
        title?: string;
        servings?: number;
        kcal?: number;
        protein?: number;
        fat?: number;
        carbs?: number;
        ingredients?: string[];
        instructions?: string;
        tags?: string;
        image_query?: string;
        micros?: Partial<MicroValues>;
      }>({prompt});

      const imgUrl = await findFoodImage(r.image_query || r.title || raw);
      onAddRecipe({
        id: uid(),
        title: String(r.title || 'Новый рецепт'),
        servings: Math.max(1, Math.round(Number(r.servings) || 1)),
        kcal: Math.round(Number(r.kcal) || 0),
        protein: Math.round(Number(r.protein) || 0),
        fat: Math.round(Number(r.fat) || 0),
        carbs: Math.round(Number(r.carbs) || 0),
        ingredients_json: JSON.stringify(Array.isArray(r.ingredients) ? r.ingredients : []),
        instructions: String(r.instructions || ''),
        micros_json: JSON.stringify({...getEmptyMicros(), ...(r.micros || {})}),
        tags: String(r.tags || ''),
        image_url: imgUrl || '',
      });
      setRecipeText('');
      onShowToast('Рецепт сохранён');
    } catch (e: unknown) {
      onShowToast(e instanceof Error ? e.message : 'Ошибка разбора рецепта', 'error');
    } finally {
      setParsingRecipe(false);
    }
  };

  const handleFindRecipePhoto = async (rec: RecipeItem) => {
    setImgLoadingId(rec.id);
    try {
      const url = await findFoodImage(rec.title);
      if (url) {
        onUpdateRecipe(rec.id, {image_url: url});
        onShowToast('Фото подобрано');
      } else {
        onShowToast('Не удалось найти фото для этого блюда', 'error');
      }
    } finally {
      setImgLoadingId(null);
    }
  };

  const handleEatRecipe = (rec: RecipeItem) => {
    const micros = safeParseJsonObj<Partial<MicroValues>>(rec.micros_json, {});
    onLogDiaryItem({
      id: uid(),
      date: activeDate,
      time: nowTime(),
      meal_type: 'Обед',
      name: rec.title,
      grams: 300,
      kcal: Math.round(Number(rec.kcal) || 0),
      protein: Math.round(Number(rec.protein) || 0),
      fat: Math.round(Number(rec.fat) || 0),
      carbs: Math.round(Number(rec.carbs) || 0),
      entry_kind: 'food',
      notes: 'Из книги рецептов (1 порц.)',
      ...getEmptyMicros(),
      ...micros,
    });
    onShowToast(`Рецепт «${rec.title}» добавлен в дневник`);
  };

  const handleProductPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const {dataUrl, base64} = await compressImageToBase64(file);
      setProductPhotoPreview(dataUrl);
      setProductPhotoBase64(base64);
    } catch {
      onShowToast('Не удалось обработать фото этикетки', 'error');
    }
    e.target.value = '';
  };

  const handleScanProduct = async () => {
    if (!productInput.trim() && !productPhotoBase64) {
      return onShowToast('Введите состав продукта или загрузите фото этикетки', 'error');
    }
    setScanningProduct(true);
    try {
      const prompt = `Проанализируй продукт (по фото этикетки/упаковки и/или описанию: "${productInput.trim()}").
Рассчитай пищевую ценность на 100 г продукта и дай экспертную оценку состава (добавки, сахара, трансжиры, польза) с учётом диеты: ${dietObj.title}.
Верни строго JSON:
{
  "name": "Название продукта",
  "brand": "Бренд (если виден)",
  "category": "Молочные / Мясо / Крупы / Напитки / Прочее",
  "kcal_100": 150,
  "protein_100": 12,
  "fat_100": 5,
  "carbs_100": 14,
  "fiber_100": 1.2,
  "ingredients": "Состав продукта...",
  "ai_verdict": "Краткая оценка качества и пользы состава",
  "micros": {${ALL_MICRO_KEYS.map((k) => `"${k}": 0`).join(', ')}}
}`;

      const r = await queryAiJson<{
        name?: string;
        brand?: string;
        category?: string;
        kcal_100?: number;
        protein_100?: number;
        fat_100?: number;
        carbs_100?: number;
        fiber_100?: number;
        ingredients?: string;
        ai_verdict?: string;
        micros?: Partial<MicroValues>;
      }>({
        prompt,
        imageBase64: productPhotoBase64 || null,
        mimeType: productPhotoBase64 ? 'image/jpeg' : null,
      });

      onAddProduct({
        id: uid(),
        name: String(r.name || 'Продукт'),
        brand: String(r.brand || ''),
        category: String(r.category || 'Прочее'),
        kcal_100: Number(r.kcal_100) || 0,
        protein_100: Number(r.protein_100) || 0,
        fat_100: Number(r.fat_100) || 0,
        carbs_100: Number(r.carbs_100) || 0,
        fiber_100: Number(r.fiber_100) || 0,
        ingredients: String(r.ingredients || ''),
        ai_verdict: String(r.ai_verdict || ''),
        micros_json: JSON.stringify({...getEmptyMicros(), ...(r.micros || {})}),
      });
      setProductInput('');
      setProductPhotoPreview('');
      setProductPhotoBase64('');
      onShowToast('Продукт добавлен в базу');
    } catch (e: unknown) {
      onShowToast(e instanceof Error ? e.message : 'Ошибка анализа продукта', 'error');
    } finally {
      setScanningProduct(false);
    }
  };

  const handleConfirmEatProduct = () => {
    if (!gramsPickerProduct) return;
    const g = Math.max(1, Number(gramsValue) || 100);
    const mult = g / 100;
    const baseMicros = safeParseJsonObj<Partial<MicroValues>>(gramsPickerProduct.micros_json, {});
    const scaledMicros = getEmptyMicros();
    for (const k of ALL_MICRO_KEYS) {
      const base = Number(baseMicros[k]) || (k === 'fiber' ? Number(gramsPickerProduct.fiber_100) || 0 : 0);
      scaledMicros[k] = Number((base * mult).toFixed(2));
    }

    onLogDiaryItem({
      id: uid(),
      date: activeDate,
      time: nowTime(),
      meal_type: 'Перекус',
      name: gramsPickerProduct.brand
        ? `${gramsPickerProduct.name} (${gramsPickerProduct.brand})`
        : gramsPickerProduct.name,
      grams: g,
      kcal: Math.round(gramsPickerProduct.kcal_100 * mult),
      protein: Math.round(gramsPickerProduct.protein_100 * mult),
      fat: Math.round(gramsPickerProduct.fat_100 * mult),
      carbs: Math.round(gramsPickerProduct.carbs_100 * mult),
      entry_kind: 'food',
      notes: 'Из каталога продуктов',
      ...scaledMicros,
    });
    onShowToast(`Добавлено: ${gramsPickerProduct.name} (${g} г)`);
    setGramsPickerProduct(null);
  };

  const filteredProducts = state.products.filter((pr) => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      pr.name.toLowerCase().includes(q) ||
      pr.brand.toLowerCase().includes(q) ||
      pr.category.toLowerCase().includes(q)
    );
  });

  return (
    <section className="max-w-5xl mx-auto w-full px-4 safe-top space-y-4 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between pt-2 gap-2">
        <div>
          <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            План и рецепты
          </h1>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Меню на неделю · рецепты · разбор этикеток
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onSwitchTab('shopping')}
            className="relative min-w-[40px] min-h-[40px] rounded-full app-card flex items-center justify-center text-slate-700 dark:text-white"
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
            onClick={onToggleTheme}
            className="min-w-[40px] min-h-[40px] rounded-full app-card flex items-center justify-center text-slate-700 dark:text-white"
          >
            {p.theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Subtabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 app-card text-xs font-bold">
        {[
          {id: 'week' as PlanSubtab, label: '📅 План'},
          {id: 'recipes' as PlanSubtab, label: '📖 Рецепты'},
          {id: 'products' as PlanSubtab, label: '🏷️ Продукты'},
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

      {/* SUBTAB 1: WEEK PLAN */}
      {subtab === 'week' && (
        <div className="space-y-4">
          {/* Action & Settings Card */}
          <div className="app-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1 text-xs">
                <div className="font-extrabold text-slate-900 dark:text-white">
                  Семья: {p.family_size || 1} чел. · {dietObj.short}
                </div>
                <div className="max-w-md break-words text-[11px] text-slate-500 dark:text-slate-400">
                  {p.family_preferences}
                </div>
              </div>
              <button
                onClick={() => setShowSettings(!showSettings)}
                className="min-h-[38px] px-3 rounded-xl app-surface-subtle text-xs font-bold flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Настроить</span>
              </button>
            </div>

            {showSettings && (
              <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="text-slate-500 dark:text-slate-400">
                    Диета (стол Певзнера)
                    <select
                      value={p.pevzner_diet}
                      onChange={(e) => onUpdateProfile({pevzner_diet: e.target.value})}
                      className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold text-slate-900 dark:text-white outline-none"
                    >
                      {PEVZNER_DIETS_LIST.map((d) => (
                        <option key={d.id} value={d.id} className="bg-white dark:bg-[#1b1e1d]">
                          {d.short}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-slate-500 dark:text-slate-400">
                    Порций (человек в семье)
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={p.family_size}
                      onChange={(e) =>
                        onUpdateProfile({family_size: Math.max(1, Number(e.target.value) || 1)})
                      }
                      className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 font-bold text-slate-900 dark:text-white outline-none"
                    />
                  </label>
                </div>
                <label className="block text-slate-500 dark:text-slate-400">
                  Пожелания, аллергии и продукты
                  <textarea
                    rows={2}
                    value={p.family_preferences}
                    onChange={(e) => onUpdateProfile({family_preferences: e.target.value})}
                    className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-2.5 text-slate-900 dark:text-white outline-none"
                  />
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                onClick={handleGenerateWeekPlan}
                disabled={generatingPlan}
                className="min-h-[44px] rounded-2xl bg-[#69e761] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60 active:scale-[0.99] transition"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {generatingPlan ? 'Собираю рацион на 7 дней...' : 'Собрать план на 7 дней'}
                </span>
              </button>
              <button
                onClick={handleGenerateShoppingFromPlan}
                className="min-h-[44px] rounded-2xl app-surface-subtle text-slate-900 dark:text-white font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-[0.99] transition"
              >
                <ShoppingCart className="w-4 h-4 text-emerald-500" />
                <span>В покупки (из плана)</span>
              </button>
            </div>
          </div>

          {/* 7-Day Selector */}
          <div className="grid grid-cols-7 gap-1.5">
            {DAYS_SHORT.map((short, idx) => (
              <button
                key={short}
                onClick={() => setDayIdx(idx)}
                className={`min-h-[40px] rounded-xl text-xs font-extrabold transition ${
                  dayIdx === idx
                    ? 'bg-[#69e761] text-black shadow-sm'
                    : 'app-card text-slate-500 dark:text-slate-400'
                }`}
              >
                {short}
              </button>
            ))}
          </div>

          {/* Swipeable Stacked Day Card */}
          <div
            className="plan-stack-wrap select-none"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0].clientX;
            }}
            onTouchMove={(e) => {
              if (touchStartX.current === null) return;
              const dx = e.touches[0].clientX - touchStartX.current;
              setDragOffsetX(Math.max(-90, Math.min(90, dx)));
            }}
            onTouchEnd={() => {
              if (dragOffsetX < -45) setDayIdx((i) => (i + 1) % 7);
              else if (dragOffsetX > 45) setDayIdx((i) => (i + 6) % 7);
              touchStartX.current = null;
              setDragOffsetX(0);
            }}
          >
            <div className="plan-stack-back-2" />
            <div className="plan-stack-back-1" />
            <div
              className="plan-stack-front app-card p-4 space-y-3"
              style={{
                transform: `translateX(${dragOffsetX}px) rotate(${dragOffsetX * 0.03}deg)`,
              }}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    {currentDayName}
                  </h2>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-num">
                    {dayMeals.length
                      ? `Всего ~${dayMeals.reduce((s, m) => s + (Number(m.kcal_per_portion) || 0), 0)} ккал/чел · Свайп ← →`
                      : 'План на этот день ещё не сформирован'}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setDayIdx((i) => (i + 6) % 7)}
                    className="min-w-[40px] min-h-[40px] rounded-full app-surface-subtle flex items-center justify-center"
                    aria-label="Предыдущий день недели"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDayIdx((i) => (i + 1) % 7)}
                    className="min-w-[40px] min-h-[40px] rounded-full app-surface-subtle flex items-center justify-center"
                    aria-label="Следующий день недели"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {!dayMeals.length ? (
                <div className="py-8 text-center space-y-3">
                  <Utensils className="w-8 h-8 mx-auto text-slate-400 opacity-60" />
                  <div className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                    Нажмите «Собрать план на 7 дней», чтобы ИИ составил меню под ваши цели и диету.
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {MEALS_ORDER.map((mType) => {
                    const item = dayMeals.find((m) => m.meal_type === mType);
                    if (!item) return null;
                    const ings = safeParseJsonObj<PlanIngredient[]>(item.ingredients_json, []);
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl app-surface-subtle overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          {item.image_url ? (
                            <img
                              src={item.image_url}
                              alt={item.dish_name}
                              referrerPolicy="no-referrer"
                              className="w-full h-36 object-cover"
                            />
                          ) : (
                            <div className="w-full h-24 bg-emerald-500/10 flex items-center justify-center text-xs font-bold text-emerald-700 dark:text-[#69e761]">
                              {mType}
                            </div>
                          )}
                          <div className="p-3.5 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-600 dark:text-[#69e761]">
                              <span>{item.meal_type}</span>
                              <span className="font-num">
                                {item.kcal_per_portion} ккал · {item.portions} порц.
                              </span>
                            </div>
                            <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                              {item.dish_name}
                            </div>
                            {ings.length > 0 && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                                {ings.map((i) => `${i.name}${i.amount ? ` (${i.amount})` : ''}`).join(' · ')}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="px-3.5 pb-3.5 flex items-center gap-2">
                          <button
                            onClick={() => handleEatPlanMeal(item)}
                            className="flex-1 min-h-[38px] rounded-xl bg-[#69e761] text-black font-extrabold text-xs active:scale-95 transition"
                          >
                            Съел
                          </button>
                          <button
                            onClick={() => {
                              setRegenTarget(item);
                              setRegenComment('');
                            }}
                            className="min-h-[38px] px-3 rounded-xl bg-white/70 dark:bg-white/10 text-slate-800 dark:text-white font-bold text-xs flex items-center gap-1"
                            title="Заменить блюдо"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Заменить</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: RECIPES */}
      {subtab === 'recipes' && (
        <div className="space-y-4">
          <div className="app-card p-4 space-y-3">
            <div className="text-xs font-extrabold text-emerald-600 dark:text-[#69e761]">
              Добавить рецепт с авторасчётом КБЖУ и витаминов
            </div>
            <textarea
              rows={3}
              value={recipeText}
              onChange={(e) => setRecipeText(e.target.value)}
              placeholder="Вставьте текст, список ингредиентов или просто название блюда (например: Сырники из творога 5% с бананом и овсяной мукой на 2 порции)..."
              className="w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs outline-none"
            />
            <button
              onClick={handleParseRecipe}
              disabled={parsingRecipe}
              className="w-full min-h-[44px] rounded-2xl bg-[#69e761] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{parsingRecipe ? 'Анализирую рецепт...' : 'Разобрать и сохранить рецепт'}</span>
            </button>
          </div>

          {!state.recipes.length ? (
            <div className="app-card p-8 text-center text-xs text-slate-400">
              Книга рецептов пока пуста. Добавьте любой рецепт выше!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[...state.recipes].reverse().map((rec) => {
                const ings = safeParseJsonObj<string[]>(rec.ingredients_json, []);
                return (
                  <div key={rec.id} className="app-card overflow-hidden flex flex-col justify-between">
                    <div>
                      {rec.image_url ? (
                        <img
                          src={rec.image_url}
                          alt={rec.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-40 object-cover"
                        />
                      ) : (
                        <div className="w-full h-24 bg-emerald-500/10 flex items-center justify-between px-4">
                          <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
                            Нет фото блюда
                          </span>
                          <button
                            onClick={() => handleFindRecipePhoto(rec)}
                            disabled={imgLoadingId === rec.id}
                            className="px-3 py-1.5 rounded-xl bg-[#69e761] text-black text-xs font-extrabold flex items-center gap-1"
                          >
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>{imgLoadingId === rec.id ? 'Поиск...' : 'Подобрать фото'}</span>
                          </button>
                        </div>
                      )}
                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {rec.title}
                            </h3>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-num mt-0.5">
                              1 порц.: {rec.kcal} ккал · Б {rec.protein} · Ж {rec.fat} · У {rec.carbs}
                            </div>
                          </div>
                          <button
                            onClick={() => onDeleteRecipe(rec.id)}
                            className="min-w-[36px] min-h-[36px] rounded-xl text-slate-400 hover:text-rose-500 flex items-center justify-center shrink-0"
                            aria-label="Удалить рецепт"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <details className="text-xs">
                          <summary className="cursor-pointer font-bold text-emerald-600 dark:text-[#69e761] py-1">
                            Ингредиенты и приготовление ({rec.servings} порц.)
                          </summary>
                          <div className="pt-2 space-y-2 text-slate-600 dark:text-slate-300">
                            {ings.length > 0 && (
                              <ul className="list-disc pl-4 space-y-0.5">
                                {ings.map((ing, i) => (
                                  <li key={i}>{ing}</li>
                                ))}
                              </ul>
                            )}
                            {rec.instructions && (
                              <p className="leading-relaxed whitespace-pre-line">{rec.instructions}</p>
                            )}
                          </div>
                        </details>
                      </div>
                    </div>

                    <div className="px-4 pb-4">
                      <button
                        onClick={() => handleEatRecipe(rec)}
                        className="w-full min-h-[40px] rounded-xl bg-[#69e761] text-black font-extrabold text-xs active:scale-[0.99] transition"
                      >
                        Съел 1 порцию (+ в дневник)
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: PRODUCTS & LABEL SCANNER */}
      {subtab === 'products' && (
        <div className="space-y-4">
          <div className="app-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-emerald-600 dark:text-[#69e761]">
                Сканер этикеток и состава (ИИ)
              </div>
              <label className="min-h-[36px] px-3 rounded-xl app-surface-subtle text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5 text-emerald-500" />
                <span>Фото этикетки</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleProductPhotoSelect}
                  className="hidden"
                />
              </label>
            </div>

            {productPhotoPreview && (
              <div className="relative w-32 h-32 rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10">
                <img
                  src={productPhotoPreview}
                  alt="Этикетка"
                  className="w-full h-full object-cover"
                />
                <button
                  onClick={() => {
                    setProductPhotoPreview('');
                    setProductPhotoBase64('');
                  }}
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white text-xs font-bold"
                >
                  ×
                </button>
              </div>
            )}

            <textarea
              rows={2}
              value={productInput}
              onChange={(e) => setProductInput(e.target.value)}
              placeholder="Название продукта, состав с упаковки или комментарий (необязательно, если прикрепили фото)..."
              className="w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs outline-none"
            />

            <button
              onClick={handleScanProduct}
              disabled={scanningProduct}
              className="w-full min-h-[44px] rounded-2xl bg-[#69e761] text-black font-extrabold text-xs disabled:opacity-60"
            >
              {scanningProduct ? 'Разбираю состав...' : 'Проверить состав и сохранить'}
            </button>
          </div>

          {/* Search */}
          <div className="app-card px-3.5 py-2 flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Поиск по моим продуктам..."
              className="w-full bg-transparent text-xs py-1.5 outline-none"
            />
          </div>

          {!filteredProducts.length ? (
            <div className="app-card p-8 text-center text-xs text-slate-400">
              Сохранённых продуктов пока нет. Отсканируйте этикетку выше.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[...filteredProducts].reverse().map((pr) => (
                <div key={pr.id} className="app-card p-4 space-y-2.5 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {pr.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {pr.brand ? `${pr.brand} · ` : ''}
                          {pr.category || 'Продукт'}
                        </div>
                      </div>
                      <button
                        onClick={() => onDeleteProduct(pr.id)}
                        className="min-w-[34px] min-h-[34px] text-slate-400 hover:text-rose-500 flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="text-xs font-bold text-emerald-600 dark:text-[#69e761] font-num">
                      На 100 г: {pr.kcal_100} ккал · Б {pr.protein_100} · Ж {pr.fat_100} · У{' '}
                      {pr.carbs_100}
                    </div>
                    {pr.ai_verdict && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed app-surface-subtle p-2.5 rounded-xl">
                        {pr.ai_verdict}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      setGramsPickerProduct(pr);
                      setGramsValue('100');
                    }}
                    className="w-full min-h-[40px] rounded-xl bg-[#69e761] text-black font-extrabold text-xs"
                  >
                    + В дневник
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal: Replace Meal in Plan */}
      {regenTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setRegenTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1b1e1d] border border-slate-200 dark:border-white/10 p-5 space-y-3.5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-sm font-extrabold">
              Заменить: {regenTarget.dish_name}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {regenTarget.day} · {regenTarget.meal_type}
            </div>
            <input
              type="text"
              value={regenComment}
              onChange={(e) => setRegenComment(e.target.value)}
              placeholder="Пожелание (например: без рыбы, быстрее готовить)..."
              className="w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-3 text-xs outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setRegenTarget(null)}
                className="min-h-[42px] rounded-xl app-surface-subtle text-xs font-bold"
              >
                Отмена
              </button>
              <button
                onClick={handleRegenMeal}
                disabled={regenLoading}
                className="min-h-[42px] rounded-xl bg-[#69e761] text-black text-xs font-extrabold disabled:opacity-60"
              >
                {regenLoading ? 'Подбираю...' : 'Заменить'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Inline Grams Picker for Product */}
      {gramsPickerProduct && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setGramsPickerProduct(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#1b1e1d] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="text-sm font-extrabold">{gramsPickerProduct.name}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-num">
                {gramsPickerProduct.kcal_100} ккал / 100 г
              </div>
            </div>

            <div className="flex items-center gap-2">
              {['50', '100', '150', '200'].map((preset) => (
                <button
                  key={preset}
                  onClick={() => setGramsValue(preset)}
                  className={`flex-1 py-2 rounded-xl text-xs font-extrabold font-num ${
                    gramsValue === preset
                      ? 'bg-[#69e761] text-black'
                      : 'app-surface-subtle text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {preset} г
                </button>
              ))}
            </div>

            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Точный вес (г)
              <input
                type="number"
                inputMode="numeric"
                value={gramsValue}
                onChange={(e) => setGramsValue(e.target.value)}
                className="mt-1 w-full app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl p-3 text-base font-extrabold text-center font-num outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setGramsPickerProduct(null)}
                className="min-h-[42px] rounded-xl app-surface-subtle text-xs font-bold"
              >
                Отмена
              </button>
              <button
                onClick={handleConfirmEatProduct}
                className="min-h-[42px] rounded-xl bg-[#69e761] text-black text-xs font-extrabold"
              >
                Добавить
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
