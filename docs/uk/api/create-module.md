# createModule

Щоб завантажити плагін за потреби, а потім закрити його, використовуйте `createModule(parent?)` з `@xmob/core/modules`. Для спільного доступу до сервісів передайте [інжектор](create-injector.md) застосунку як `parent`.

```ts
import { createModule } from '@xmob/core/modules';

const host = createModule();
const panel = host.connect('review', () => ({
  mount() {
    console.log('Opened');
    return () => console.log('Closed');
  },
}));

console.log(await panel.ready); // true
host.disconnect('review'); // Closed
host.destroy();
```

У прикладі `mount` виводить `Opened` і повертає функцію очищення. Коли ви викликаєте `host.disconnect('review')`, ця функція виводить `Closed`.

## Під’єднання й від’єднання модулів {#host-methods}

- `connect(id, load, providers?)` одразу повертає `ModuleConnection`. Доки модуль завантажується або працює, виклики з тим самим рядковим `id` повертають одне підключення.
- `disconnect(id)` закриває з’єднання з цим ідентифікатором, якщо воно відкрите.
- `destroy()` зупиняє хост і закриває всі з’єднання.

## ModuleLoader та Module {#moduleloader-and-module}

Функція `load(signal)` має повернути `Module` або проміс із цим модулем. Спочатку xmob реєструє провайдери, передані в `connect`, а потім — `providers` модуля, якщо вони є. Далі запускає `mount(context)` в інжекторі з’єднання. Поверніть із `mount` функцію очищення напряму або через проміс.

У `ModuleContext` використовуйте `injector` для пошуку сервісів, `signal` для скасування асинхронних операцій і `onDestroy(fn)` для реєстрації функції очищення.

## ModuleConnection

`ModuleConnection` містить усі поля контексту, метод `disconnect()` і проміс `ready: Promise<boolean>`. Щоб дізнатися результат запуску, дочекайтеся `connection.ready`.

- `true` означає, що модуль змонтовано.
- `false` означає, що модуль від’єднали до завершення запуску.
- Якщо запуск не вдався, xmob закриває підключення, а `await connection.ready` викидає виняток.

Якщо `mount` повертає функцію очищення після закриття з’єднання, xmob викликає її негайно.

Приклад динамічного імпорту є в розділі [Завантаження функції за потреби](/uk/modules.md#load-a-feature-on-demand).
