# Початок роботи {#getting-started}

xmob відстежує, які поля читає ваш код. Коли ви змінюєте поле, xmob знає, які компоненти оновити.

Для проєкту на TypeScript без UI-фреймворку достатньо [`@xmob/core`](https://www.npmjs.com/package/@xmob/core). Після встановлення спробуйте [перший приклад сховища](stores.md). Якщо ви використовуєте React або Solid, перейдіть одразу до інструкцій для свого фреймворку нижче.

```sh
npm install @xmob/core
```

## Налаштування React або Solid у Vite {#add-xmob-to-an-existing-app}

Установіть пакети для свого фреймворку. У `vite.config.ts` додайте `xmob()` перед наявним плагіном React або Solid. За цим плагіном xmob визначить, який адаптер завантажити.

### React

```sh
npm install @xmob/core @xmob/react
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), react()] });
```

### Solid

```sh
npm install @xmob/core @xmob/solid
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), solid()] });
```

## Спробуйте два лічильники {#create-a-counter}

Збережіть цей код у файлі `CounterButton.tsx`. Він працює і з React, і з Solid.

```tsx
import { component, makeAutoObservable } from '@xmob/core';

class Counter {
  count = 0;

  constructor() {
    makeAutoObservable(this);
  }
}

export const CounterButton = component(Counter, (counter) => (
  <button onClick={() => counter.count++}>{counter.count}</button>
));
```

Імпортуйте `CounterButton` і виведіть два `<CounterButton />` поруч. Кілька разів натисніть одну кнопку. Число на ній зросте, а на другій залишиться нуль.

Кожна кнопка отримує власний екземпляр `Counter`. Завдяки виклику `makeAutoObservable(this)` xmob відстежує поле `count`. Кнопка читає його в JSX і змінює в обробнику натискання.

Щоб обидві кнопки показували однакове число, зберігайте його в спільному батьківському компоненті й [отримайте його модель через inject](models.md#inject-a-parent-model). Якщо у вас уже є сховище MobX, перегляньте [інструкції з переходу](migration.md).

## Як запустити приклад перевірки файлів локально {#run-the-repository-examples}

У репозиторії є невеликий застосунок, де можна позначати перевірені файли. Установіть Node.js 24 та Corepack і виконайте ці команди в корені репозиторію, щоб запустити версію для React.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev:react
```

Позначте файл. Лічильник неперевірених файлів зменшиться на одиницю. Натисніть **Pending only**, щоб приховати цей файл. Команда `pnpm dev:solid` запустить той самий [JSX](../examples/file-list.tsx) із тими самими [моделями](../examples/review.ts) в Solid.

## Що далі {#choose-the-next-step}

- В [інтерактивних прикладах](examples.md) можна спробувати обидва фреймворки без встановлення.
- [Сховища](stores.md) зберігають дані, потрібні кільком компонентам. Їх можна використовувати й у звичайному TypeScript.
- [Моделі компонентів](models.md) зберігають локальний стан компонента й дають доступ до нього дочірнім компонентам.
- [Запити й мутації](queries.md) кешують відповіді й оновлюють кеш після збереження.
- [Модулі](modules.md) дають змогу за потреби завантажити плагін або панель, а потім відключити їх.
- У розділі [про маршрутизацію](routing.md) ви побачите, як записати фільтри в URL і прочитати їх як типізовані значення.
- Розділ [про серверний рендеринг](ssr.md) пояснює, як формується перша HTML-відповідь і який код виконується після монтування компонента в браузері.
- У [довіднику API](api.md) зібрано сигнатури функцій, параметри й типи повернених значень.
