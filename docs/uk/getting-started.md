# Початок роботи {#getting-started}

xmob відстежує, які поля читає ваш код. Коли ви змінюєте поле, xmob знає, які компоненти оновити.

Якщо ви працюєте з [React](#react), [Solid](#solid) або [Vue](#vue), перейдіть до налаштування Vite для свого фреймворку. Якщо вам потрібне лише керування станом у TypeScript, достатньо встановити [`@xmob/core`](https://www.npmjs.com/package/@xmob/core) і [створити сховище](stores.md).

```sh
npm install @xmob/core
```

`@xmob/core` підтримує впровадження залежностей. [Розмір збірки](testing.md#bundle-size) — менш як 8 КБ (мініфікація + gzip). Адаптери для фреймворків до цього розміру не входять.

## Налаштування React, Solid і Vue у Vite {#add-xmob-to-an-existing-app}

Установіть пакети для свого проєкту й додайте `xmob()` у `vite.config.ts`, як у прикладі нижче. xmob визначить фреймворк за списком плагінів і підключить потрібний адаптер.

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

### Vue

```sh
npm install @xmob/core @xmob/vue
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), vue()] });
```

У [посібнику з Vue](vue.md) ви створите компонент для фільтрації списку файлів.

## Окрема модель для кожного екземпляра компонента {#create-a-counter}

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

Додайте в JSX дві кнопки `<CounterButton />`. Натисніть першу двічі. На ній з’явиться `2`, а на другій залишиться `0`.

Кожна кнопка має свій екземпляр `Counter`. Виклик `makeAutoObservable(this)` робить поле `count` спостережуваним. Коли обробник натискання збільшує `count`, оновлюється лише відповідна кнопка. Під час повторного рендерингу обидва лічильники зберігають свої значення.

Щоб використовувати один екземпляр у кількох компонентах, [отримайте модель спільного батьківського компонента](models.md#inject-a-parent-model). Для наявних сховищ MobX є [посібник із переходу на xmob](migration.md).

<div id="run-the-repository-examples"></div>

## Що далі {#choose-the-next-step}

- В [інтерактивних прикладах](examples.md) можна спробувати React і Solid без встановлення.
- [Сховища](stores.md) зберігають дані, потрібні кільком компонентам. Їх можна використовувати й у звичайному TypeScript.
- [Моделі компонентів](models.md) зберігають локальний стан компонента й дають доступ до нього дочірнім компонентам.
- [Запити й мутації](queries.md) кешують відповіді й оновлюють кеш після збереження.
- [Модулі](modules.md) підтримують ліниве завантаження й під час відключення звільняють локальні сервіси та підписки.
- У розділі [про маршрутизацію](routing.md) описано читання й запис типізованих параметрів URL.
- Розділ [про серверний рендеринг](ssr.md) пояснює, як формується перша HTML-відповідь і який код виконується після монтування компонента в браузері.
- У [довіднику API](api.md) зібрано сигнатури функцій, параметри й типи повернених значень.
