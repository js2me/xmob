# createModule

Щоб завантажити плагін за потреби, а потім закрити його, використовуйте `createModule(parent?)` з `@xmob/core/modules`. Для спільного доступу до сервісів передайте [інжектор](create-injector.md) застосунку як `parent`. У прикладі панель перевірки виводить у консоль `Opened` під час монтування й `Closed` під час від’єднання.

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

## Під’єднання й від’єднання модулів {#host-methods}

- `connect(id, load, providers?)` відразу повертає `ModuleConnection`. Повторний виклик із тим самим рядковим ідентифікатором поверне те саме з’єднання, поки воно активне.
- `disconnect(id)` закриває з’єднання з цим ідентифікатором, якщо воно відкрите.
- `destroy()` зупиняє хост і закриває всі з’єднання.

## ModuleLoader та Module {#moduleloader-and-module}

Функція `load(signal)` має повернути `Module` або проміс із цим модулем. Спочатку xmob реєструє провайдери, передані в `connect`, а потім — `providers` модуля, якщо вони є. Далі запускає `mount(context)` в інжекторі з’єднання. Поверніть із `mount` функцію очищення напряму або через проміс.

У `ModuleContext` використовуйте `injector` для пошуку сервісів, `signal` для скасування асинхронних операцій і `onDestroy(fn)` для реєстрації функції очищення.

## ModuleConnection

З’єднання містить контекст, `disconnect()` і `ready: Promise<boolean>`. Дочекайтеся `ready`, щоб дізнатися, чи завершився запуск.

- `true` означає, що модуль змонтовано.
- `false` означає, що модуль від’єднали до завершення запуску.
- Якщо запуск не вдався, xmob закриває з’єднання, а проміс `ready` відхиляється з цією помилкою.

Якщо `mount` повертає функцію очищення після закриття з’єднання, xmob викликає її негайно.

Приклад динамічного імпорту є в розділі [Завантаження функції за потреби](/uk/modules.md#load-a-feature-on-demand).
