import {gasPostAction, getSavedGasUrl} from './gasSync';

export async function queryAiJson<T = Record<string, unknown>>(params: {
  prompt: string;
  imageBase64?: string | null;
  mimeType?: string | null;
}): Promise<T> {
  let localBackendMissing = false;

  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(params),
    });

    if (res.ok) {
      const json = (await res.json()) as {status: string; data: T; message?: string};
      if (json.status !== 'ok') {
        throw new Error(json.message || 'Ошибка ИИ-сервиса');
      }
      return json.data;
    }

    if (res.status === 404 || res.status === 405) {
      localBackendMissing = true;
    } else {
      let msg = `Ошибка сервера (${res.status})`;
      try {
        const errBody = (await res.json()) as {message?: string};
        if (errBody.message) msg = errBody.message;
      } catch {
        // ignore
      }
      // If local server returned 500 (e.g. missing GEMINI_API_KEY) and GAS is configured, try GAS fallback
      if (getSavedGasUrl()) {
        localBackendMissing = true;
      } else {
        throw new Error(msg);
      }
    }
  } catch (err) {
    if (getSavedGasUrl()) {
      localBackendMissing = true;
    } else if (err instanceof Error) {
      throw err;
    }
  }

  const gasUrl = getSavedGasUrl();
  if (localBackendMissing && gasUrl) {
    return gasPostAction<T>(gasUrl, {
      action: 'aiQuery',
      prompt: params.prompt,
      imageBase64: params.imageBase64 || null,
      mimeType: params.mimeType || null,
    });
  }

  throw new Error(
    'ИИ-анализ недоступен на статическом GitHub Pages без подключённого Google Apps Script. Вставьте ссылку вашего скрипта в Профиле.',
  );
}

async function lookupFoodImageClientFallback(query: string): Promise<string> {
  const q = query.trim();
  if (!q) return '';
  try {
    const term = q.split(/\s+/).filter(Boolean).slice(0, 2).join(' ');
    const r = await fetch(
      `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(term)}`,
    );
    if (r.ok) {
      const data = (await r.json()) as {meals?: Array<{strMealThumb?: string}>};
      if (data.meals?.[0]?.strMealThumb) return data.meals[0].strMealThumb;
    }
  } catch {
    // ignore
  }
  try {
    const lang = /[а-яА-ЯёЁ]/.test(q) ? 'ru' : 'en';
    const r = await fetch(
      `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=640&format=json&origin=*`,
    );
    if (r.ok) {
      const data = (await r.json()) as {
        query?: {pages?: Record<string, {thumbnail?: {source?: string}}>};
      };
      const pages = data.query?.pages ? Object.values(data.query.pages) : [];
      for (const p of pages) {
        if (p.thumbnail?.source && !/\.svg/i.test(p.thumbnail.source)) {
          return p.thumbnail.source;
        }
      }
    }
  } catch {
    // ignore
  }
  return '';
}

export async function findFoodImage(query: string): Promise<string> {
  if (!query.trim()) return '';
  try {
    const res = await fetch('/api/food-image', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query}),
    });
    if (res.ok) {
      const json = (await res.json()) as {status: string; data?: {image_url?: string}};
      if (json.status === 'ok' && json.data?.image_url) return json.data.image_url;
    }
  } catch {
    // fallback
  }
  const gasUrl = getSavedGasUrl();
  if (gasUrl) {
    try {
      const res = await gasPostAction<{image_url?: string}>(gasUrl, {
        action: 'findFoodImage',
        query,
      });
      if (res?.image_url) return res.image_url;
    } catch {
      // fallback
    }
  }
  return lookupFoodImageClientFallback(query);
}

export async function enrichFoodImages(queries: string[]): Promise<string[]> {
  if (!queries.length) return [];
  try {
    const res = await fetch('/api/enrich-food-images', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({queries}),
    });
    if (res.ok) {
      const json = (await res.json()) as {status: string; data?: {urls?: string[]}};
      if (json.status === 'ok' && Array.isArray(json.data?.urls)) return json.data.urls;
    }
  } catch {
    // fallback
  }
  const gasUrl = getSavedGasUrl();
  if (gasUrl) {
    try {
      const res = await gasPostAction<{urls?: string[]}>(gasUrl, {
        action: 'enrichFoodImages',
        queries,
      });
      if (Array.isArray(res?.urls)) return res.urls;
    } catch {
      // fallback
    }
  }
  return Promise.all(queries.map((q) => lookupFoodImageClientFallback(q)));
}
