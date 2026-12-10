import React, {useState} from 'react';
import {ArrowLeft, Check, Moon, Plus, Sun, Trash2} from 'lucide-react';
import {MainTab, ShoppingItem, ThemeMode} from '../types';
import {uid} from '../utils/storage';

interface Props {
  items: ShoppingItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSwitchTab: (tab: MainTab) => void;
  onToggleItem: (id: string) => void;
  onAddItem: (item: ShoppingItem) => void;
  onDeleteItem: (id: string) => void;
  onClearChecked: () => void;
}

export const ShoppingTab: React.FC<Props> = ({
  items,
  theme,
  onToggleTheme,
  onSwitchTab,
  onToggleItem,
  onAddItem,
  onDeleteItem,
  onClearChecked,
}) => {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Прочее');

  const unbought = items.filter((i) => String(i.checked).toUpperCase() !== 'TRUE');
  const bought = items.filter((i) => String(i.checked).toUpperCase() === 'TRUE');

  const categoriesMap = new Map<string, ShoppingItem[]>();
  for (const item of unbought) {
    const cat = item.category || 'Прочее';
    if (!categoriesMap.has(cat)) categoriesMap.set(cat, []);
    categoriesMap.get(cat)!.push(item);
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddItem({
      id: uid(),
      name: name.trim(),
      amount: amount.trim(),
      category,
      checked: 'FALSE',
    });
    setName('');
    setAmount('');
  };

  return (
    <section className="max-w-3xl mx-auto w-full px-4 safe-top space-y-4 pb-6">
      <div className="flex items-center justify-between pt-2 gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => onSwitchTab('plan')}
            className="min-w-[40px] min-h-[40px] rounded-full app-card flex items-center justify-center"
            aria-label="Назад к плану"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              Список покупок
            </h1>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-num">
              Осталось купить: {unbought.length} · Куплено: {bought.length}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {bought.length > 0 && (
            <button
              onClick={onClearChecked}
              className="min-h-[40px] px-3 rounded-full app-card text-xs font-bold text-rose-500 flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Очистить</span>
            </button>
          )}
          <button
            onClick={onToggleTheme}
            className="min-w-[40px] min-h-[40px] rounded-full app-card flex items-center justify-center"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Add Bar */}
      <form onSubmit={handleAdd} className="app-card p-3.5 space-y-2.5">
        <div className="grid grid-cols-12 gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Что купить? (например: Авокадо)"
            className="col-span-7 app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2.5 text-xs outline-none"
          />
          <input
            type="text"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="2 шт"
            className="col-span-3 app-surface-subtle border border-slate-200 dark:border-white/10 rounded-xl px-2.5 py-2.5 text-xs outline-none"
          />
          <button
            type="submit"
            className="col-span-2 min-h-[40px] rounded-xl bg-[#69e761] text-black font-extrabold flex items-center justify-center"
            aria-label="Добавить в покупки"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 text-[11px] font-bold">
          {['Овощи и фрукты', 'Молочное', 'Мясо и рыба', 'Бакалея', 'Прочее'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-xl whitespace-nowrap ${
                category === cat
                  ? 'bg-[#69e761] text-black'
                  : 'app-surface-subtle text-slate-500 dark:text-slate-400'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </form>

      {/* Unbought Categories */}
      {!unbought.length && !bought.length ? (
        <div className="app-card p-8 text-center text-xs text-slate-400">
          Список покупок пуст. Добавьте позиции вручную или сформируйте из плана питания.
        </div>
      ) : (
        <div className="space-y-3">
          {Array.from(categoriesMap.entries()).map(([cat, list]) => (
            <div key={cat} className="app-card p-4 space-y-2">
              <div className="text-xs font-extrabold text-emerald-600 dark:text-[#69e761]">
                {cat}
              </div>
              <div className="space-y-1.5">
                {list.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-xl app-surface-subtle"
                  >
                    <button
                      onClick={() => onToggleItem(item.id)}
                      className="flex items-center gap-3 flex-1 text-left min-w-0"
                    >
                      <span className="w-5 h-5 rounded-lg border-2 border-slate-300 dark:border-white/25 shrink-0" />
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </span>
                      {item.amount && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-num shrink-0">
                          · {item.amount}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={() => onDeleteItem(item.id)}
                      className="min-w-[32px] min-h-[32px] text-slate-400 hover:text-rose-500 text-base shrink-0"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {bought.length > 0 && (
            <div className="app-card p-4 space-y-2 opacity-75">
              <div className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                Куплено ({bought.length})
              </div>
              <div className="space-y-1.5">
                {bought.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-xl app-surface-subtle"
                  >
                    <button
                      onClick={() => onToggleItem(item.id)}
                      className="flex items-center gap-3 flex-1 text-left min-w-0"
                    >
                      <span className="w-5 h-5 rounded-lg bg-[#69e761] text-black flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-xs line-through text-slate-500 truncate">
                        {item.name}
                        {item.amount ? ` · ${item.amount}` : ''}
                      </span>
                    </button>
                    <button
                      onClick={() => onDeleteItem(item.id)}
                      className="min-w-[32px] min-h-[32px] text-slate-400 hover:text-rose-500 text-base shrink-0"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
