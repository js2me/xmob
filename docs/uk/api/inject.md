# inject

`inject(token, options?)` шукає найближчий провайдер, починаючи з [поточного інжектора](create-injector.md). Імпортуйте функцію з `@xmob/core` або `@xmob/core/di`.

У прикладі сторінка задає власну мову замість мови застосунку. `inject(Locale)` повертає мову сторінки `fr`. З `skipSelf: true` пошук пропускає сторінку й отримує `en` з кореневого інжектора.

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

## Де починається й закінчується пошук {#parameters-and-return-value}

Як `Token<T>` можна використати клас, типізований токен або спільний символ. За замовчуванням `inject` повертає значення типу `T`, а всі три прапорці в `InjectOptions` мають значення `false`.

| Параметр   | Дія                                                                                   |
| ---------- | ------------------------------------------------------------------------------------- |
| `optional` | Повертає `null`, якщо відповідного провайдера немає. Тип результату стає `T \| null`. |
| `self`     | Шукає лише в інжекторі, з якого почався пошук.                                        |
| `skipSelf` | Починає з батьківського інжектора. Якщо також вказано `self`, перевіряє лише його.    |

Навіть із `optional: true` потрібен активний інжектор. Без нього виникає помилка [xmob 8](/uk/errors/8.md). Якщо немає обов’язкового провайдера, ви отримаєте [xmob 11](/uk/errors/11.md), а в разі циклу між провайдерами — [xmob 10](/uk/errors/10.md).

## InjectionToken та Injectable {#injectiontoken-and-injectable}

- `new InjectionToken<T>(description, { factory })` задає для типізованого токена значення за замовчуванням, яке кореневий інжектор створює під час першого звернення. Щоб зробити провайдер обов’язковим, пропустіть об’єкт параметрів із `factory`. Опис слугує підписом. Два різні токени можуть мати однаковий опис.
- За однаковим ідентифікатором `InjectionToken.shared<T>(id)` надає [незалежним збіркам спільний символ](/uk/modules.md#independent-bundles).
- `@Injectable({ providedIn: 'root' })` створює по одному екземпляру на кореневий інжектор під час першого звернення. Ближчий провайдер може його замінити.

## Коли можна викликати inject {#injection-context}

`getCurrentInjector()` повертає активний `Injector` або `undefined`. Використовуйте `runInInjectionContext(injector, fn)` чи `injector.run(fn)`, щоб виконати `fn` з цим інжектором. Обидва виклики повертають результат `fn` і відновлюють попередній інжектор після завершення синхронного виклику.

Викликайте `inject` в ініціалізаторі поля моделі чи сервісу, у конструкторі або у [вкладеному компоненті JSX](/uk/models.md#inject-a-parent-model). Отримайте сервіс до `await`. Якщо він знадобиться пізніше, викличте `injector.get(token)`, поки інжектор ще активний.
