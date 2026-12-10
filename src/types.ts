export type ThemeMode = 'dark' | 'light';
export type Gender = 'male' | 'female';
export type GoalType = 'lose' | 'maintain' | 'gain';
export type MainTab = 'today' | 'health' | 'analytics' | 'plan' | 'shopping';
export type HealthSubtab = 'pressure' | 'sugar' | 'body';
export type PlanSubtab = 'week' | 'recipes' | 'products';
export type ChartPeriod = 'week' | 'month' | 'year';
export type AnalyticsPeriod = 'day' | 'week' | 'month';
export type BodyMetricKey = 'weight' | 'steps' | 'waist' | 'shoulders' | 'hips';

export interface MicroValues {
  fiber: number;
  vit_c: number;
  vit_d: number;
  vit_b12: number;
  iron: number;
  magnesium: number;
  calcium: number;
  potassium: number;
  omega3: number;
  vit_a: number;
  vit_e: number;
  vit_k: number;
  vit_b1: number;
  vit_b2: number;
  vit_b6: number;
  vit_b9: number;
  zinc: number;
  selenium: number;
  iodine: number;
  sodium: number;
  sugar: number;
}

export interface ProfileData {
  gender: Gender;
  age: number;
  height: number;
  weight: number;
  activity: number;
  goal: GoalType;
  kcal_goal: number;
  protein_goal: number;
  fat_goal: number;
  carbs_goal: number;
  water_goal: number;
  family_size: number;
  family_preferences: string;
  pevzner_diet: string;
  theme: ThemeMode;
  notifications_enabled?: boolean;
  water_reminder_enabled?: boolean;
}

export interface DiaryEntry extends MicroValues {
  id: string;
  date: string;
  time: string;
  meal_type: string;
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  entry_kind: 'food' | 'vitamin';
  notes: string;
}

export interface WaterEntry {
  id: string;
  date: string;
  time: string;
  ml: number;
  drink_type: string;
}

export interface HealthEntry {
  id: string;
  date: string;
  time: string;
  steps: number | '';
  blood_sugar: number | '';
  sugar_context: string;
  bp_sys: number | '';
  bp_dia: number | '';
  pulse: number | '';
  arm: string;
  weight: number | '';
  shoulders: number | '';
  waist: number | '';
  hips: number | '';
  notes: string;
  source?: 'manual' | 'apple_health' | 'health_connect' | 'shortcut';
}

export interface MedicationConfig {
  id: string;
  name: string;
  dosage: string;
  daily_norm: string;
  times_json: string;
  form: string;
  active: string;
  schedule_type: 'daily' | 'weekdays' | 'as_needed';
  days_of_week: string;
  start_date: string;
  end_date: string;
  notes: string;
}

export interface MedicationLog {
  id: string;
  med_id: string;
  med_name: string;
  dosage: string;
  date: string;
  scheduled_time: string;
  actual_time: string;
  status: 'taken' | 'skipped';
  notes: string;
}

export interface RecipeItem {
  id: string;
  title: string;
  servings: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  ingredients_json: string;
  instructions: string;
  micros_json: string;
  tags: string;
  image_url: string;
}

export interface MealPlanItem {
  id: string;
  day: string;
  meal_type: string;
  dish_name: string;
  portions: number;
  kcal_per_portion: number;
  ingredients_json: string;
  image_url: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  amount: string;
  category: string;
  checked: string;
}

export interface ProductItem {
  id: string;
  name: string;
  brand: string;
  category: string;
  kcal_100: number;
  protein_100: number;
  fat_100: number;
  carbs_100: number;
  fiber_100: number;
  ingredients: string;
  ai_verdict: string;
  micros_json: string;
}

export interface NutritionistReport {
  id: string;
  date: string;
  period: 'week' | 'month';
  score: number;
  title: string;
  summary_text: string;
  recommendations_json: string;
  deficits_json: string;
}

export interface AppState {
  profile: ProfileData;
  diary: DiaryEntry[];
  water: WaterEntry[];
  health: HealthEntry[];
  medications: MedicationConfig[];
  medicationLogs: MedicationLog[];
  recipes: RecipeItem[];
  mealPlan: MealPlanItem[];
  shoppingList: ShoppingItem[];
  products: ProductItem[];
  reports: NutritionistReport[];
  lastHealthSyncAt?: string;
}
