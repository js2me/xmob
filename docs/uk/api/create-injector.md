# createInjector

`createInjector(providers?, parent?)` повертає `Injector`. Пропустіть `parent`, щоб створити незалежний кореневий інжектор. Інжектор створює кожен сервіс під час першого звернення та зберігає його до свого знищення.

У цьому прикладі вкладка першою запитує `Session`. Сервіс зареєстрований у кореневому інжекторі, тому сеанс триває після закриття вкладки й завершується зі знищенням кореневого інжектора.

```ts
import { createInjector, Injector, inject } from '@xmob/core';

class Session {
  lifetime = inject.get(Injector);
}

const root = createInjector([Session]);
const tab = root.createChild();
const session = tab.get(Session);
console.log(session === root.get(Session)); // true

tab.destroy();
console.log(session.lifetime.destroyed); // false
root.destroy();
console.log(session.lifetime.destroyed); // true
```

## Як зареєструвати сервіс {#providers}

Передайте `readonly Provider[]`. Екземпляром, який створює провайдер, керує той інжектор, де ви його зареєстрували. Дочірній інжектор може зареєструвати власний провайдер для того самого `Token<T>`.

| Реєстрація                                            | Результат                                                                         |
| ----------------------------------------------------- | --------------------------------------------------------------------------------- |
| `Service` або `{ provide: Token, useClass: Service }` | Викликає конструктор `Type<T>` без аргументів в інжекторі, де його зареєстровано. |
| `{ provide: Token, useFactory: fn }`                  | Викликає `fn()` у цьому інжекторі й кешує результат.                              |
| `{ provide: Token, useValue: value }`                 | Повертає `value` без змін. Ви самі відповідаєте за очищення.                      |
| `{ provide: Token, useExisting: Other }`              | Для `Token` повертає той самий екземпляр, що й для `Other`.                       |

Завершіть реєстрацію до першого пошуку. Спроба замінити провайдер після цього спричинить помилку [xmob 9](/uk/errors/9.md).

## Методи інжектора {#injector-methods}

- `get(token, options?)` шукає сервіс і приймає [ті самі параметри, що й `inject.get`](inject.md#parameters-and-return-value).
- `run(fn)` робить цей інжектор поточним на час синхронного виконання `fn` і повертає результат `fn`.
- `provide(providers)` додає провайдери до цього інжектора. `createChild(providers?)` створює дочірній інжектор із власними реєстраціями.
- `destroy()` закриває інжектор лише раз. Подальший пошук спричиняє помилку [xmob 7](/uk/errors/7.md). `Symbol.dispose` також викликає `destroy()`.

## signal · onDestroy {#lifetime}

Щоб дізнатися, коли сервіс має припинити роботу, викличте `inject.get(Injector)`. На початку закриття спрацьовує `signal` типу `AbortSignal`, а `destroyed` набуває значення `true`.

Зареєструйте функцію очищення через `onDestroy(fn)`. Повернена функція дозволяє скасувати реєстрацію `fn`. Якщо закриття вже почалося, `onDestroy` одразу виконає `fn`.

Інжектор спочатку закриває дочірні інжектори, а потім виконує функції очищення у зворотному порядку реєстрації. Сервіс, створений класом або фабрикою, може реалізувати `[Symbol.dispose]()` чи `ngOnDestroy()`. Інжектор також зупиняє свої [підписки](autorun.md), якщо ви не вибрали ручне очищення.
