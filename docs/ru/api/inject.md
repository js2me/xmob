# inject

`inject(token, options?)` ищет ближайший провайдер, начиная с [текущего инжектора](create-injector.md). Функцию можно импортировать из `@xmob/core` или `@xmob/core/di`.

В примере у страницы свой язык. Вызов `inject(Locale)` вернёт `fr`. С `skipSelf: true` поиск пропустит страницу и вернёт `en` из корневого инжектора.

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Locale = new InjectionToken<string>('locale');
const root = createInjector([{ provide: Locale, useValue: 'en' }]);
const page = root.createChild([{ provide: Locale, useValue: 'fr' }]);

page.run(() => {
  console.log(inject(Locale)); // fr
  console.log(inject(Locale, { skipSelf: true })); // en
});
root.destroy();
```

## Где искать провайдер {#parameters-and-return-value}

Для `Token<T>` подойдёт класс, типизированный токен или общий символ. По умолчанию `inject` возвращает `T`, а все три параметра `InjectOptions` равны `false`.

| Параметр   | Назначение                                                                  |
| ---------- | --------------------------------------------------------------------------- |
| `optional` | Если провайдер не найден, вернётся `null`. Тип результата — `T \| null`.    |
| `self`     | Ограничивает поиск тем инжектором, с которого он начался.                   |
| `skipSelf` | Начинает поиск с родителя. Вместе с `self` проверяет только этого родителя. |

Даже с `optional: true` нужен активный инжектор. Без него возникнет ошибка [xmob 8](/ru/errors/8.md). Если обязательный провайдер не найден, вы увидите [xmob 11](/ru/errors/11.md), а при цикле зависимостей — [xmob 10](/ru/errors/10.md).

## InjectionToken и Injectable {#injectiontoken-and-injectable}

- `new InjectionToken<T>(description, { factory })` задаёт типизированный токен со значением по умолчанию. Корневой инжектор создаст его при первом запросе. Без второго аргумента понадобится провайдер. Два токена с одинаковым описанием остаются разными.
- `InjectionToken.shared<T>(id)` возвращает [общий символ для независимых сборок](/ru/modules.md#independent-bundles) с одним и тем же `id`.
- С `@Injectable({ providedIn: 'root' })` у каждого корневого инжектора при первом запросе появится свой экземпляр класса. Ближайший локальный провайдер может его переопределить.

## Где можно вызвать inject {#injection-context}

`getCurrentInjector()` возвращает активный `Injector` или `undefined`. Чтобы выполнить `fn` с нужным инжектором, используйте `runInInjectionContext(injector, fn)` или `injector.run(fn)`. Оба вызова возвращают результат `fn` и восстанавливают прежний инжектор после завершения синхронного вызова.

Вызывайте `inject` при инициализации поля модели или сервиса, в конструкторе или во [вложенном JSX-компоненте](/ru/models.md#inject-a-parent-model). Получите зависимость до `await`. Если она понадобится позже, вызовите `injector.get(token)`, пока инжектор ещё активен.
