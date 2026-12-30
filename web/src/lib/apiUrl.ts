export function joinApiUrl(apiBase: string, url: string): string {
  if (!url || /^(?:https?:\/\/|data:|\/\/)/i.test(url)) return url;

  const base = apiBase.replace(/\/+$/, '');
  return url.startsWith('/') ? base + url : base + '/' + url;
}
