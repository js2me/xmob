# Начало работы {#getting-started}

xmob запоминает, какие поля читает компонент. Когда вы меняете поле, библиотека знает, какие компоненты нужно обновить.

Для проекта на TypeScript без UI-фреймворка достаточно установить [`@xmob/core`](https://www.npmjs.com/package/@xmob/core). После установки можно сразу [создать первое хранилище](stores.md). Если вы работаете с React или Solid, переходите к инструкции для своего фреймворка ниже.

```sh
npm install @xmob/core
```

## Настройка Vite для React и Solid {#add-xmob-to-an-existing-app}

Установите пакеты для своего фреймворка. В `vite.config.ts` добавьте `xmob()` перед плагином React или Solid. По нему xmob определит, какой адаптер подключить.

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

## Два независимых счётчика {#create-a-counter}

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

Импортируйте `CounterButton` и выведите рядом два `<CounterButton />`. Нажмите несколько раз на первую кнопку. Число на ней увеличится, а на второй останется ноль.

У каждой кнопки свой экземпляр `Counter`. Вызов `makeAutoObservable(this)` делает поле `count` наблюдаемым. В JSX кнопка читает это поле, а при нажатии увеличивает его значение.

Чтобы обе кнопки показывали одно число, перенесите счётчик в общего родителя и [получите его модель в дочернем компоненте](models.md#inject-a-parent-model). Если в проекте уже есть хранилища MobX, начните с [руководства по переходу на xmob](migration.md).

<div id="run-the-repository-examples"></div>

## Что почитать дальше {#choose-the-next-step}

- В [интерактивных примерах](examples.md) можно попробовать оба фреймворка прямо в браузере.
- [Хранилища](stores.md) позволяют работать с общими данными из нескольких компонентов или из обычного кода на TypeScript.
- В [модели компонента](models.md) удобно хранить его собственные данные и открывать к ним доступ дочерним компонентам.
- [Запросы и мутации](queries.md) помогают кешировать ответы и обновлять кеш после сохранения данных.
- [Модули](modules.md) пригодятся, если нужно по запросу загрузить панель или плагин, а затем отключить их.
- В разделе [о маршрутизации](routing.md) показано, как хранить фильтры в URL и читать их с нужными типами.
- В разделе [о серверном рендеринге](ssr.md) разобрано, как получить готовый HTML и отложить часть работы до монтирования в браузере.
- В [справочнике API](api.md) собраны сигнатуры функций, параметры и возвращаемые значения.
