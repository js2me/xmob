# createRouter

`createRouter(options?)` из `@xmob/routing` возвращает `Router`. Сначала зарегистрируйте маршруты, затем дождитесь `start()` и откройте нужный маршрут. При использовании [DI](create-injector.md) вызов `inject.get(ROUTER)` даёт один роутер на корневой инжектор.

В примере маршрут `/users/42` открывается в памяти. Адрес в браузере останется прежним.

```ts
import { createMemoryHistory, createRouter } from '@xmob/routing';

const history = createMemoryHistory();
const router = createRouter({ history });
const user = router.route('/users/:id');

try {
  await router.start();
  await user.open({ params: { id: 42 } });
  console.log(user.isOpened, user.params?.id); // true 42
} finally {
  router.destroy();
  history.destroy();
}
```

## RouterOptions

| Параметр  | Поведение                                                                                                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `history` | Если доступен `window`, роутер использует историю браузера. Иначе хранит её в памяти. Если вы передали свою [историю](/ru/routing.md#choose-and-block-a-history), вызовите у неё `destroy()` самостоятельно. |
| `baseUrl` | Общий префикс путей. По умолчанию пустая строка.                                                                                                                                                             |
| `signal`  | При срабатывании сигнала отмены роутер завершает работу.                                                                                                                                                     |
| `onError` | Обработчик фоновых ошибок. По умолчанию `console.error`.                                                                                                                                                     |

## Маршруты и группы {#routes}

- `route(path, options?)` возвращает `Route`. Тип `InputParams` описывает аргументы `open` и `createUrl`. Тип `PathParams` описывает строки, полученные при разборе URL. Для [вложенных путей есть `extend`](/ru/routing.md#matching-and-nested-paths).
- `virtual(options?)` создаёт [`VirtualRoute`](/ru/routing.md#virtual-routes) для панели или диалога.
- `group(routes, options?)` создаёт `RouteGroup`. Передайте `{ index: route }`, чтобы выбрать маршрут по умолчанию.

## Как перейти на страницу и проверить результат {#navigation}

В компоненте или реакции читайте `location`, `matches`, `isNotFound` и [`query`](/ru/routing.md#work-with-query-parameters). Для перехода передайте объект `Navigation` в `navigate({ url, ...options })`. По истории можно перемещаться через `back()`, `forward()` и `go(delta)`.

Дождитесь промиса перехода. Если маршрут открылся, результат будет `true`. Если переход запретили, отменили или заменили новым, вы получите `false`. При ошибке промис завершится с исключением. [Проверки перед переходом](/ru/routing.md#guard-a-transition) могут остановить переход или перенаправить пользователя.

При вызове `destroy()` роутер также освобождает историю, которую создал сам.
