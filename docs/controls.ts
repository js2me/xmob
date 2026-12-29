import { useData, type EnhanceAppContext } from 'vitepress';
import { watch } from 'vue';
import { languageKey } from './language';

// VitePress 1.x hardcodes these labels in the theme and Markdown renderer.
const labels = {
  en: {
    copy: 'Copy code',
    prompt: 'Copy prompt',
    section: 'Link to',
    nav: 'Main navigation',
    more: 'More options',
    sidebar: 'Documentation navigation',
    toggle: 'Toggle section',
    pager: 'Previous and next pages',
  },
  ru: {
    copy: 'Скопировать код',
    prompt: 'Скопировать промпт',
    section: 'Ссылка на раздел',
    nav: 'Главное меню',
    more: 'Дополнительные настройки',
    sidebar: 'Навигация по документации',
    toggle: 'Свернуть или развернуть раздел',
    pager: 'Предыдущая и следующая страницы',
  },
  ja: {
    copy: 'コードをコピー',
    prompt: 'プロンプトをコピー',
    section: 'セクションへのリンク',
    nav: 'メインメニュー',
    more: 'その他の設定',
    sidebar: 'ドキュメントのメニュー',
    toggle: 'セクションを開閉',
    pager: '前後のページ',
  },
  fr: {
    copy: 'Copier le code',
    prompt: 'Copier le prompt',
    section: 'Lien vers la section',
    nav: 'Menu principal',
    more: 'Autres options',
    sidebar: 'Navigation dans la documentation',
    toggle: 'Afficher ou masquer la section',
    pager: 'Pages précédente et suivante',
  },
  uk: {
    copy: 'Скопіювати код',
    prompt: 'Скопіювати промпт',
    section: 'Посилання на розділ',
    nav: 'Головне меню',
    more: 'Додаткові налаштування',
    sidebar: 'Навігація документацією',
    toggle: 'Згорнути чи розгорнути розділ',
    pager: 'Попередня й наступна сторінки',
  },
};

export function localizeControls(app: EnhanceAppContext['app']) {
  const { page, lang } = app.runWithContext(() => useData());
  // Only a switch between loaded pages is a choice. Opening a translated URL isn't.
  watch([page, lang], ([next, language], [previous, oldLanguage]) => {
    if (previous.isNotFound || next.isNotFound || language === oldLanguage) return;
    try {
      localStorage.setItem(languageKey, language);
    } catch {
      // The language menu also works without storage.
    }
  });

  function update() {
    const ui = labels[lang.value as keyof typeof labels] ?? labels.en;
    for (const button of document.querySelectorAll<HTMLButtonElement>('.vp-doc button.copy')) {
      button.title = button.closest('.vp-code-group .language-text') ? ui.prompt : ui.copy;
    }
    for (const link of document.querySelectorAll('.vp-doc .header-anchor')) {
      const heading = link.parentElement?.textContent?.replaceAll('\u200b', '').trim();
      link.setAttribute('aria-label', ui.section + ' ' + heading);
    }
    document.querySelector('.VPNavBarHamburger')?.setAttribute('aria-label', ui.nav);
    document.querySelector('.VPNavBarExtra button')?.setAttribute('aria-label', ui.more);
    for (const caret of document.querySelectorAll('.VPSidebarItem .caret')) {
      caret.setAttribute('aria-label', ui.toggle);
    }
    for (const [id, text] of Object.entries({
      'main-nav-aria-label': ui.nav,
      'sidebar-aria-label': ui.sidebar,
      'doc-footer-aria-label': ui.pager,
    })) {
      const label = document.getElementById(id);
      if (label) label.textContent = text;
    }
  }

  // In dev mode VitePress sets the first page before mounting the app.
  watch(page, () => requestAnimationFrame(update), { immediate: true });
}
