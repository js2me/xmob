const messages = {
  en: {
    title: 'File review',
    pendingOnly: 'Pending only',
    remaining: (n: number) => n + ' remaining',
    modules: 'Modules',
    session: 'Review session',
    next: 'Review next file',
    connect: 'Connect progress panel',
    reviewed: 'Files reviewed: ',
    since: 'Since connecting: ',
  },
  ru: {
    title: 'Проверка файлов',
    pendingOnly: 'Только непроверенные',
    remaining: (n: number) => 'Осталось: ' + n,
    modules: 'Модули',
    session: 'Проверка файлов',
    next: 'Проверить следующий файл',
    connect: 'Подключить панель прогресса',
    reviewed: 'Проверено файлов: ',
    since: 'С момента подключения: ',
  },
  ja: {
    title: 'ファイルの確認',
    pendingOnly: '未確認のみ',
    remaining: (n: number) => '残り ' + n + ' 件',
    modules: 'モジュール',
    session: 'ファイルの確認',
    next: '次のファイルを確認',
    connect: '進捗パネルを接続',
    reviewed: '確認済みのファイル数：',
    since: '接続後の確認数：',
  },
  fr: {
    title: 'Revue des fichiers',
    pendingOnly: 'À vérifier uniquement',
    remaining: (n: number) => n + ' à vérifier',
    modules: 'Modules',
    session: 'Revue des fichiers',
    next: 'Vérifier le fichier suivant',
    connect: 'Connecter le panneau de suivi',
    reviewed: 'Fichiers vérifiés : ',
    since: 'Depuis la connexion : ',
  },
  uk: {
    title: 'Перевірка файлів',
    pendingOnly: 'Лише неперевірені',
    remaining: (n: number) => 'Залишилося: ' + n,
    modules: 'Модулі',
    session: 'Перевірка файлів',
    next: 'Перевірити наступний файл',
    connect: 'Підключити панель прогресу',
    reviewed: 'Перевірено файлів: ',
    since: 'Після підключення: ',
  },
};

// The documentation passes its language to the embedded example.
const lang =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('lang');
export const ui =
  lang && Object.hasOwn(messages, lang) ? messages[lang as keyof typeof messages] : messages.en;

if (lang && ui !== messages.en) {
  document.documentElement.lang = lang;
  document.title = 'xmob · ' + ui.title;
}
