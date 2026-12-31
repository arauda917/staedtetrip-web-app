import type { Photo } from '../_shared/api.ts';

const TIMEOUT = 5_000;
const HEADERS = { 'User-Agent': 'city-trip-planner/1.0', 'Accept-Language': 'de' };

/** Titelbild des Wikipedia-Artikels zur Stadt. Ohne Treffer bleibt die Kachel ohne Foto. */
export async function cityPhoto(name: string, get: typeof fetch): Promise<Photo | null> {
  const query = new URLSearchParams({
    action: 'query',
    prop: 'pageimages',
    piprop: 'thumbnail|name',
    pithumbsize: '1280',
    pilicense: 'free',
    redirects: '1',
    format: 'json',
    formatversion: '2',
    titles: name,
  });
  try {
    const response = await get(`https://de.wikipedia.org/w/api.php?${query}`, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT) });
    const page = (await response.json())?.query?.pages?.[0];
    const url = webImage(page?.thumbnail?.source);
    if (!url || typeof page.pageimage !== 'string') return null;
    return { url, credit: 'Wikimedia Commons', link: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(page.pageimage)}` };
  } catch {
    return null;
  }
}

/** Vorschaubild, das eine Seite für geteilte Links anbietet (og:image). */
export async function linkImage(link: string, get: typeof fetch): Promise<string | null> {
  // Nur richtige Domainnamen, keine IP-Adressen und keine internen Dienste.
  if (!/\.[a-z][a-z0-9-]+$/i.test(new URL(link).hostname) || /\.(internal|local|localhost)$/i.test(new URL(link).hostname)) return null;
  try {
    const response = await get(link, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT) });
    if (!response.ok || !response.body || !response.headers.get('Content-Type')?.includes('text/html')) return null;
    const html = await start(response.body, 400_000);
    for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
      if (!/(?:property|name)\s*=\s*["'](?:og:image(?::secure_url)?|twitter:image)["']/i.test(tag)) continue;
      const content = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
      const image = webImage((content?.[1] ?? content?.[2])?.replaceAll('&amp;', '&'), response.url || link);
      if (image) return image;
    }
  } catch {
    // Nicht erreichbar oder zu langsam: Der Vorschlag funktioniert auch ohne Bild.
  }
  return null;
}

async function start(body: ReadableStream<Uint8Array>, max: number): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  while (text.length < max) {
    const { done, value } = await reader.read();
    if (done) return text;
    text += decoder.decode(value, { stream: true });
  }
  await reader.cancel();
  return text;
}

function webImage(value: unknown, base?: string): string | null {
  if (typeof value !== 'string' || !value || value.length > 2_000) return null;
  try {
    const url = new URL(value, base);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
