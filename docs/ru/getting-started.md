# Начало работы {#getting-started}

xmob отслеживает, какие поля модели читает компонент, и обновляет интерфейс при их изменении. В этом примере вы создадите кнопку, которая показывает число нажатий.

Если вы работаете с [React](#react), [Solid](#solid) или [Vue](#vue), перейдите к настройке Vite для своего фреймворка. Если вам нужно только управление состоянием в TypeScript, достаточно установить [`@xmob/core`](https://www.npmjs.com/package/@xmob/core) и [создать хранилище](stores.md).

```sh
npm install @xmob/core
```

В `@xmob/core` уже есть поддержка внедрения зависимостей. [Размер сборки](testing.md#bundle-size) — менее 8 КБ (минификация + gzip). Адаптеры для фреймворков в расчёт не входят.

## Настройка Vite для React, Solid и Vue {#add-xmob-to-an-existing-app}

Установите пакеты для своего проекта и добавьте `xmob()` в `vite.config.ts`, как в примере ниже. xmob определит фреймворк по списку плагинов и подключит нужный адаптер.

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

В [руководстве по Vue](vue.md) вы создадите компонент для фильтрации списка файлов.

## Кнопка со своим счётчиком {#create-a-counter}

Сохраните код в файле `CounterButton.tsx`. Он подойдёт и для React, и для Solid.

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

Добавьте в JSX две кнопки `<CounterButton />`. Нажмите на первую дважды. На ней появится `2`, а на второй останется `0`.

У каждой кнопки свой экземпляр `Counter`. Вызов `makeAutoObservable(this)` делает поле `count` наблюдаемым. Когда обработчик клика увеличивает `count`, обновляется только соответствующая кнопка. При повторном рендеринге оба счётчика сохраняют свои значения.

Чтобы использовать один экземпляр в нескольких компонентах, [получите модель общего родителя](models.md#inject-a-parent-model). Для существующих хранилищ MobX есть [руководство по переходу на xmob](migration.md).

<div id="run-the-repository-examples"></div>

## Что почитать дальше {#choose-the-next-step}

- [Попробовать React и Solid в браузере](examples.md)
- [Создать хранилище для общих данных](stores.md)
- [Передать данные модели дочерним компонентам](models.md)
- [Кешировать ответы и обновлять кеш после сохранения данных](queries.md)
- [Загрузить модуль по запросу и освободить его ресурсы при отключении](modules.md)
- [Читать и изменять типизированные параметры URL](routing.md)
- [Подготовить HTML на сервере и отложить запуск запросов до монтирования](ssr.md)
- [Посмотреть параметры и возвращаемые значения функций API](api.md)
