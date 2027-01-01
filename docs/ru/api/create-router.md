# createRouter

`createRouter(options?)` из `@xmob/routing` возвращает `Router`. Зарегистрируйте маршруты и дождитесь `router.start()`, чтобы определить текущую страницу по URL. Через `inject.get(ROUTER)` модели с общим [корневым инжектором](create-injector.md) получают один роутер.

Для тестов используйте историю в памяти, чтобы не менять адрес в браузере.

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

После `user.open` адрес в истории меняется на `/users/42`. В `user.params.id` роутер сохраняет строку `'42'`.

## RouterOptions

| Параметр  | Поведение                                                                                                                                                                                                         |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `history` | Если доступен `window`, роутер использует историю браузера. Иначе он хранит её в памяти. Если вы передали свою [историю](/ru/routing.md#choose-and-block-a-history), вызовите `history.destroy()` самостоятельно. |
| `baseUrl` | Общий префикс путей. По умолчанию пустая строка.                                                                                                                                                                  |
| `signal`  | Когда роутер получает сигнал отмены, он завершает работу.                                                                                                                                                         |
| `onError` | Обработчик фоновых ошибок. По умолчанию `console.error`.                                                                                                                                                          |

## Маршруты и группы {#routes}

- `route(path, options?)` возвращает `Route`. Тип `InputParams` описывает параметры пути в `open` и `createUrl`, а `PathParams` — строки и массивы строк из URL. Для [дочерних маршрутов](/ru/routing.md#matching-and-nested-paths) используйте `extend`.
- `virtual(options?)` создаёт [`VirtualRoute`](/ru/routing.md#virtual-routes) без собственного пути.
- `group(routes, options?)` создаёт `RouteGroup`. Передайте `{ index: route }`, чтобы выбрать маршрут по умолчанию.

## Как перейти на страницу и проверить результат {#navigation}

В `location` хранится текущий адрес, в `matches` — открытые маршруты, в `query.data` — [параметры строки запроса](/ru/routing.md#work-with-query-parameters). Если после обработки URL нет открытых маршрутов с путём, `isNotFound` равно `true`.

Чтобы перейти по адресу, передайте объект `Navigation` в `router.navigate({ url, ...options })`. Для перемещения по истории используйте `back()`, `forward()` и `go(delta)`.

При успешном переходе `await` вернёт `true`, при отмене или замене другим переходом — `false`. При ошибке `await` выбросит исключение. [Проверки перед переходом](/ru/routing.md#guard-a-transition) могут запретить переход или изменить адрес.

Вызов `router.destroy()` освобождает маршруты и историю, которую роутер создал сам.
