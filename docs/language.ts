export const languageKey = 'xmob-docs-language';

export function languageScript(base: string, translations: string[]) {
  const args = JSON.stringify([base, translations, languageKey]);
  return `(${redirectToPreferredLanguage})(...${args})`;
}

// Inlined in <head>, so all configuration must come from the arguments.
function redirectToPreferredLanguage(base: string, translations: string[], key: string) {
  const { pathname, search, hash } = location;
  if (!pathname.startsWith(base)) return;
  const page = pathname.slice(base.length);
  if (translations.includes(page.split('/')[0])) return;

  let saved: string | null = null;
  try {
    saved = localStorage.getItem(key);
  } catch {
    // Storage may be disabled. Browser preferences still work.
  }

  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of [saved, ...languages]) {
    const lang = tag?.split('-')[0].toLowerCase();
    if (lang === 'en') return;
    if (lang && translations.includes(lang)) {
      location.replace(base + lang + '/' + page + search + hash);
      return;
    }
  }
}
