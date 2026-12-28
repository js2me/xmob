# createModule

С помощью `createModule(parent?)` из `@xmob/core/modules` можно загрузить плагин по запросу и отключить его позже. Для доступа к общим сервисам передайте [инжектор](create-injector.md) приложения в `parent`. В примере панель проверки выводит `Opened` при подключении и `Closed` при отключении.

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

## Как подключать и отключать модули {#host-methods}

- `connect(id, load, providers?)` сразу возвращает `ModuleConnection`. Пока подключение активно, повторный вызов с тем же строковым `id` вернёт его же.
- `disconnect(id)` закрывает подключение с этим идентификатором, если оно ещё открыто.
- `destroy()` останавливает работу со всеми модулями и закрывает все подключения.

## ModuleLoader и Module {#moduleloader-and-module}

Верните из `load(signal)` объект `Module` или промис с ним. Если в модуле есть `providers`, xmob зарегистрирует их после провайдеров из `connect`. Затем вызовет `mount(context)` в инжекторе подключения. Из `mount` можно вернуть функцию очистки или промис с ней.

В `ModuleContext` есть `injector` для поиска сервисов, `signal` для отмены асинхронной работы и `onDestroy(fn)` для регистрации функций очистки.

## ModuleConnection

У подключения есть все поля контекста, метод `disconnect()` и промис `ready: Promise<boolean>`. Дождитесь `ready`, чтобы узнать, чем закончился запуск.

- `true` — модуль смонтирован.
- `false` — модуль отключили до завершения запуска.
- При ошибке запуска xmob закрывает подключение, а `ready` завершается с этой ошибкой.

Если `mount` вернёт функцию очистки уже после отключения, xmob сразу её вызовет.

В разделе [о загрузке модуля по требованию](/ru/modules.md#load-a-feature-on-demand) есть пример с динамическим импортом.
