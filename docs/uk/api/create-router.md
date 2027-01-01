# createRouter

`createRouter(options?)` з `@xmob/routing` повертає `Router`. Зареєструйте маршрути й дочекайтеся завершення `router.start()`, щоб визначити поточну сторінку за URL-адресою. Через `inject.get(ROUTER)` моделі зі спільним [кореневим інжектором](create-injector.md) отримують один роутер.

У тестах використовуйте історію в пам’яті, щоб не змінювати адресу в браузері.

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

Після `user.open` адреса в історії змінюється на `/users/42`. У `user.params.id` роутер зберігає рядок `'42'`.

## RouterOptions

| Параметр  | Поведінка                                                                                                                                                                                                               |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `history` | Якщо доступний `window`, роутер використовує історію браузера. Інакше він зберігає її в пам’яті. Якщо ви передали власну [історію](/uk/routing.md#choose-and-block-a-history), викличте `history.destroy()` самостійно. |
| `baseUrl` | Додає префікс до шляхів маршрутів. За замовчуванням це порожній рядок.                                                                                                                                                  |
| `signal`  | Сигнал скасування знищує маршрутизатор.                                                                                                                                                                                 |
| `onError` | Обробляє помилки у фонових операціях. За замовчуванням використовує `console.error`.                                                                                                                                    |

## Як визначити маршрути й групи {#routes}

- `route(path, options?)` повертає `Route`. Тип `InputParams` описує параметри, які приймають `open` й `createUrl`. Тип `PathParams` описує рядки, отримані з URL. Для [вкладених шляхів використовуйте `extend`](/uk/routing.md#matching-and-nested-paths).
- `virtual(options?)` створює [`VirtualRoute`](/uk/routing.md#virtual-routes) без власного шляху.
- `group(routes, options?)` створює `RouteGroup`. Щоб вибрати маршрут, який відкриватиметься за замовчуванням, передайте `{ index: route }`.

## Як перейти на іншу сторінку й перевірити результат {#navigation}

У `location` зберігається поточна адреса, у `matches` — відкриті маршрути, у `query.data` — [параметри рядка запиту](/uk/routing.md#work-with-query-parameters). Якщо після обробки URL-адреси немає відкритих маршрутів зі шляхом, `isNotFound` дорівнює `true`.

Щоб перейти за адресою, передайте об’єкт `Navigation` у `router.navigate({ url, ...options })`. Для переміщення історією використовуйте `back()`, `forward()` і `go(delta)`.

Якщо перехід успішний, `await` поверне `true`. Якщо перехід скасовано чи замінено іншим — `false`. У разі помилки `await` викине виняток. [Перевірки перед переходом](/uk/routing.md#guard-a-transition) можуть заборонити перехід або змінити адресу.

Виклик `router.destroy()` звільняє маршрути й історію, яку роутер створив сам.
