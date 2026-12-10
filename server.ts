import 'dotenv/config';
import express from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const imageCache = new Map<string, {url: string; expiresAt: number}>();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function parseGeminiJsonSafe(rawText: string | undefined): unknown {
  const cleaned = String(rawText || '{}')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch (e: unknown) {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    const firstBracket = cleaned.indexOf('[');
    const lastBracket = cleaned.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
    }
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error('Некорректный JSON от ИИ: ' + msg);
  }
}

async function lookupFoodImage(rawQuery: string): Promise<string> {
  const q = String(rawQuery || '').trim();
  if (!q) return '';
  const key = q.toLowerCase();
  const cached = imageCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  let found = '';

  // 1. TheMealDB
  try {
    const term = q.split(/\s+/).filter(Boolean).slice(0, 2).join(' ');
    const r = await fetch(
      `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(term)}`,
    );
    if (r.ok) {
      const json = (await r.json()) as {meals?: Array<{strMealThumb?: string}>};
      const thumb = json.meals?.[0]?.strMealThumb;
      if (thumb) found = thumb;
    }
  } catch {
    // ignore upstream lookup failures
  }

  // 2. Wikipedia fallback
  if (!found) {
    try {
      const lang = /[а-яА-ЯёЁ]/.test(q) ? 'ru' : 'en';
      const r = await fetch(
        `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=640&format=json`,
        {headers: {'User-Agent': 'NutriCalcAI/4.0'}},
      );
      if (r.ok) {
        const json = (await r.json()) as {
          query?: {pages?: Record<string, {thumbnail?: {source?: string}}>};
        };
        const pages = json.query?.pages ? Object.values(json.query.pages) : [];
        for (const p of pages) {
          const thumb = p.thumbnail?.source;
          if (thumb && !/\.svg/i.test(thumb)) {
            found = thumb;
            break;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // 3. Wikimedia Commons fallback
  if (!found) {
    try {
      const r = await fetch(
        `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent('filetype:bitmap ' + q)}&gsrlimit=4&prop=imageinfo&iiprop=url|mime&iiurlwidth=640&format=json`,
        {headers: {'User-Agent': 'NutriCalcAI/4.0'}},
      );
      if (r.ok) {
        const json = (await r.json()) as {
          query?: {
            pages?: Record<
              string,
              {imageinfo?: Array<{mime?: string; thumburl?: string; url?: string}>}
            >;
          };
        };
        const pages = json.query?.pages ? Object.values(json.query.pages) : [];
        for (const p of pages) {
          const info = p.imageinfo?.[0];
          if (info && (info.mime === 'image/jpeg' || info.mime === 'image/png')) {
            found = info.thumburl || info.url || '';
            break;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  if (found) {
    imageCache.set(key, {url: found, expiresAt: Date.now() + CACHE_TTL_MS});
  }
  return found;
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '15mb'}));

  app.post('/api/ai', async (req, res) => {
    try {
      const {prompt, imageBase64, mimeType} = req.body as {
        prompt?: string;
        imageBase64?: string;
        mimeType?: string;
      };
      if (!prompt || typeof prompt !== 'string') {
        return res.status(400).json({status: 'error', message: 'Missing prompt'});
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          status: 'error',
          message: 'GEMINI_API_KEY не настроен на сервере.',
        });
      }

      const parts: Array<
        {text: string} | {inlineData: {mimeType: string; data: string}}
      > = [{text: prompt}];

      if (imageBase64) {
        parts.push({
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: imageBase64,
          },
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {parts},
        config: {
          responseMimeType: 'application/json',
        },
      });

      const data = parseGeminiJsonSafe(response.text);
      return res.json({status: 'ok', data, model: 'gemini-4-hydrogen'});
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Gemini API error:', message);
      return res.status(500).json({status: 'error', message});
    }
  });

  app.post('/api/food-image', async (req, res) => {
    try {
      const {query} = req.body as {query?: string};
      const image_url = await lookupFoodImage(query || '');
      return res.json({status: 'ok', data: {image_url}});
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return res.status(500).json({status: 'error', message});
    }
  });

  app.post('/api/enrich-food-images', async (req, res) => {
    try {
      const {queries} = req.body as {queries?: string[]};
      const list = Array.isArray(queries) ? queries : [];
      const urls = await Promise.all(list.map((q) => lookupFoodImage(q)));
      return res.json({status: 'ok', data: {urls}});
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return res.status(500).json({status: 'error', message});
    }
  });

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NutriCalc server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
