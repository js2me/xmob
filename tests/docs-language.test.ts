import { runInNewContext } from 'node:vm';
import { expect, test, vi } from 'vitest';
import { languageKey, languageScript } from '../docs/language';
import { translations } from '../docs/locales';

// Exercise the standalone script that runs before VitePress loads.
const script = languageScript('/xmob/', Object.keys(translations));

function open(path: string, languages: string[], saved?: string | null) {
  const url = new URL(path, 'https://js2me.github.io/xmob/');
  const replace = vi.fn();
  runInNewContext(script, {
    location: { pathname: url.pathname, search: url.search, hash: url.hash, replace },
    navigator: { languages, language: 'uk-UA' },
    localStorage: {
      getItem(key: string) {
        if (saved === undefined) throw new Error('Storage disabled');
        return key === languageKey ? saved : null;
      },
    },
  });
  return replace;
}

test('uses the first supported browser language and keeps the page, query and section', () => {
  expect(
    open('api/action.html?q=1#usage', ['de', 'fr-CA', 'ja'], null),
  ).toHaveBeenCalledExactlyOnceWith('/xmob/fr/api/action.html?q=1#usage');
  expect(open('', ['en-US', 'ru'], null)).not.toHaveBeenCalled();
  expect(open('', ['de', 'it'], null)).not.toHaveBeenCalled();
});

test('explicit links take priority over the menu choice and browser languages', () => {
  expect(open('ja/', ['ru'], 'fr')).not.toHaveBeenCalled();
  expect(open('', ['ru'], 'en')).not.toHaveBeenCalled();
  expect(open('', ['ru'], 'ja')).toHaveBeenCalledExactlyOnceWith('/xmob/ja/');
});

test('ignores obsolete preferences and works without storage or a language list', () => {
  expect(open('', ['RU-ru'], 'de')).toHaveBeenCalledExactlyOnceWith('/xmob/ru/');
  expect(open('', [])).toHaveBeenCalledExactlyOnceWith('/xmob/uk/');
});
