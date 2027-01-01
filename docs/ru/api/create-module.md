# createModule

`createModule(parent?)` из `@xmob/core/modules` возвращает объект с методами для подключения и отключения модулей. Чтобы модули могли получать общие сервисы, передайте [инжектор](create-injector.md) приложения в `parent`.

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

В примере `mount` выводит `Opened` и возвращает функцию очистки. При вызове `host.disconnect('review')` эта функция выводит `Closed`.

## Как подключать и отключать модули {#host-methods}

- `connect(id, load, providers?)` сразу возвращает `ModuleConnection`. Пока модуль загружается или работает, вызовы с тем же строковым `id` возвращают одно подключение.
- `disconnect(id)` закрывает подключение с указанным идентификатором, если оно ещё открыто.
- `destroy()` закрывает все подключения и запрещает новые. Родительский инжектор остаётся доступным.

## ModuleLoader и Module {#moduleloader-and-module}

Функция `load(signal)` возвращает объект `Module` или промис с ним. Сначала xmob регистрирует провайдеры из `connect`, а после загрузки — `providers` модуля.

Запрашивайте сервис через `connection.injector.get(Token)`, когда `await connection.ready` вернёт `true`. До первого обращения к токену модуль может заменить провайдер из `connect` своим. Если во время загрузки этот провайдер уже вернул значение, попытка замены вызовет [ошибку xmob 9](/ru/errors/9.md), а `await connection.ready` выбросит исключение.

После успешной регистрации провайдеров xmob вызывает `mount(context)` в инжекторе подключения. Из `mount` можно вернуть функцию очистки или промис с ней. В `ModuleContext` доступны `injector` для поиска сервисов, `signal` для отмены операций и `onDestroy(fn)` для регистрации обработчиков очистки.

## ModuleConnection

`ModuleConnection` содержит все поля контекста, метод `disconnect()` и промис `ready: Promise<boolean>`. Чтобы узнать результат запуска, дождитесь `connection.ready`.

- Если модуль запустился, вы получите `true`.
- Если модуль отключили до завершения запуска, вы получите `false`.
- При ошибке запуска xmob закрывает подключение, а `await connection.ready` выбрасывает исключение.

Если `mount` вернёт функцию очистки уже после отключения, xmob сразу её вызовет.

В разделе [о загрузке модуля по требованию](/ru/modules.md#load-a-feature-on-demand) есть пример с динамическим импортом.
