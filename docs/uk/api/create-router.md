# createRouter

Функція `createRouter(options?)` з `@xmob/routing` повертає `Router`. Зареєструйте маршрути й дочекайтеся завершення `start()`, перш ніж відкривати маршрут. Якщо ви використовуєте [впровадження залежностей](create-injector.md), `inject.get(ROUTER)` надає один маршрутизатор на кореневий інжектор.

У прикладі `/users/42` відкривається в пам’яті. Вміст адресного рядка браузера не змінюється.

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

| Параметр  | Поведінка                                                                                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `history` | Якщо є `window`, використовується історія браузера, інакше — історія в пам’яті. Якщо ви передали власну [історію](/uk/routing.md#choose-and-block-a-history), викличте її метод `destroy()` самостійно. |
| `baseUrl` | Додає префікс до шляхів маршрутів. За замовчуванням це порожній рядок.                                                                                                                                  |
| `signal`  | Сигнал скасування знищує маршрутизатор.                                                                                                                                                                 |
| `onError` | Обробляє помилки у фонових операціях. За замовчуванням використовує `console.error`.                                                                                                                    |

## Як визначити маршрути й групи {#routes}

- `route(path, options?)` повертає `Route`. Тип `InputParams` описує параметри, які приймають `open` й `createUrl`. Тип `PathParams` описує рядки, отримані з URL. Для [вкладених шляхів використовуйте `extend`](/uk/routing.md#matching-and-nested-paths).
- Щоб створити [`VirtualRoute`](/uk/routing.md#virtual-routes) для панелі чи діалогового вікна, скористайтеся `virtual(options?)`.
- `group(routes, options?)` створює `RouteGroup`. Щоб вибрати маршрут, який відкриватиметься за замовчуванням, передайте `{ index: route }`.

## Як перейти на іншу сторінку й перевірити результат {#navigation}

У компоненті або реакції читайте `location`, `matches`, `isNotFound` й [`query`](/uk/routing.md#work-with-query-parameters). Передайте об’єкт `Navigation` у `navigate({ url, ...options })`. Для переміщення історією викликайте `back()`, `forward()` чи `go(delta)`.

Дочекайтеся результату промісу навігації. Якщо маршрут відкрився, ви отримаєте `true`. Якщо перехід заблоковано, скасовано чи замінено новим, результатом буде `false`. У разі помилки проміс відхиляється. [Перевірки маршруту](/uk/routing.md#guard-a-transition) можуть заблокувати перехід або переспрямувати його.

Коли ви викликаєте `destroy()`, маршрутизатор також закриває історію, яку створив сам.
