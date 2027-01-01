const messages = {
  en: {
    title: 'Files in a pull request',
    pendingOnly: 'Pending only',
    remaining: (n: number, total: number) => n + ' of ' + total + ' remaining',
    done: 'All files reviewed.',
    marked: 'Checked files in the model',
    mark: 'Check a file to see its name here.',
    hide: 'Select “Pending only” to hide checked files.',
    reveal: 'The model keeps these names. Turn off the filter to see the checkmarks again.',
    counters: 'Click counters',
    app: 'Application',
    module: 'Module',
    total: 'All clicks',
    since: 'Since connection',
    offline: 'Disconnected',
    connect: 'Connect module',
    disconnect: 'Disconnect module',
    loading: 'Connecting…',
  },
  ru: {
    title: 'Файлы в пул-реквесте',
    pendingOnly: 'Только непроверенные',
    remaining: (n: number, total: number) => 'Осталось проверить ' + n + ' из ' + total,
    done: 'Все файлы проверены.',
    marked: 'Отметки в модели',
    mark: 'Отметьте файл в списке. Здесь появится его имя.',
    hide: 'Включите фильтр «Только непроверенные». Эти файлы исчезнут из списка.',
    reveal:
      'Имена скрытых файлов остались в модели. Выключите фильтр, и галочки появятся снова.',
    counters: 'Счётчики нажатий',
    app: 'Приложение',
    module: 'Модуль',
    total: 'Всего нажатий',
    since: 'После подключения',
    offline: 'Отключён',
    connect: 'Подключить модуль',
    disconnect: 'Отключить модуль',
    loading: 'Подключение…',
  },
  ja: {
    title: 'プルリクエストのファイル',
    pendingOnly: '未確認のみ',
    remaining: (n: number, total: number) => total + ' 件中、残り ' + n + ' 件',
    done: 'すべてのファイルを確認しました。',
    marked: 'モデルに記録したファイル',
    mark: 'ファイルにチェックを入れると、ここに名前が表示されます。',
    hide: '「未確認のみ」を押すと、確認済みのファイルが非表示になります。',
    reveal:
      '非表示にしてもモデルに名前が残ります。絞り込みを解除するとチェックを確認できます。',
    counters: 'クリックカウンター',
    app: 'アプリ',
    module: 'モジュール',
    total: 'クリック総数',
    since: '接続後のクリック数',
    offline: '未接続',
    connect: 'モジュールを接続',
    disconnect: 'モジュールを切断',
    loading: '接続中…',
  },
  fr: {
    title: 'Fichiers de la pull request',
    pendingOnly: 'À vérifier uniquement',
    remaining: (n: number, total: number) => n + ' sur ' + total + ' à vérifier',
    done: 'Tous les fichiers ont été vérifiés.',
    marked: 'Fichiers cochés dans le modèle',
    mark: 'Cochez un fichier pour voir son nom ici.',
    hide: 'Cliquez sur « À vérifier uniquement » pour masquer les fichiers cochés.',
    reveal: 'Le modèle conserve ces noms. Désactivez le filtre pour revoir les coches.',
    counters: 'Compteurs de clics',
    app: 'Application',
    module: 'Module',
    total: 'Total des clics',
    since: 'Depuis la connexion',
    offline: 'Déconnecté',
    connect: 'Connecter le module',
    disconnect: 'Déconnecter le module',
    loading: 'Connexion…',
  },
  uk: {
    title: 'Файли в пул-реквесті',
    pendingOnly: 'Лише неперевірені',
    remaining: (n: number, total: number) => 'Залишилося перевірити ' + n + ' із ' + total,
    done: 'Усі файли перевірено.',
    marked: 'Позначки в моделі',
    mark: 'Позначте файл у списку. Тут з’явиться його назва.',
    hide: 'Натисніть «Лише неперевірені», щоб приховати позначені файли.',
    reveal: 'Модель зберігає назви прихованих файлів. Вимкніть фільтр, щоб побачити позначки.',
    counters: 'Лічильники натискань',
    app: 'Застосунок',
    module: 'Модуль',
    total: 'Усього натискань',
    since: 'Після підключення',
    offline: 'Відключено',
    connect: 'Підключити модуль',
    disconnect: 'Відключити модуль',
    loading: 'Підключення…',
  },
};

// The documentation passes its language to the embedded example.
const lang =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('lang');
export const ui =
  lang && Object.hasOwn(messages, lang) ? messages[lang as keyof typeof messages] : messages.en;

if (typeof window !== 'undefined') {
  if (lang && ui !== messages.en) {
    document.documentElement.lang = lang;
    document.title = 'xmob · ' + ui.title;
  }
  if (window.parent !== window) document.documentElement.classList.add('embedded');
}
