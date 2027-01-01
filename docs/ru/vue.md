# Vue

В Vue 3.5 можно читать данные xmob прямо в шаблоне компонента. [Установите пакеты и настройте Vite](getting-started.md#vue). Плагин `xmob()` распознаёт `vue()` и подключает `@xmob/vue` при сборке для браузера.

## Фильтрация списка с помощью `computed` {#filter-files}

В `FileSearch.vue` список файлов хранится в [наблюдаемом массиве](api/observable-array.md) xmob, а поисковый запрос — в `ref` из Vue. Функция `computed` из Vue отслеживает изменения обоих значений.

```vue
<script setup lang="ts">
import { observable } from '@xmob/core';
import { computed, ref } from 'vue';

const files = observable.array(['index.ts', 'test.ts']);
const query = ref('');
const matches = computed(() => files.filter((file) => file.includes(query.value)));

function addFile() {
  files.push(`file-${files.length + 1}.ts`);
}
</script>

<template>
  <input v-model="query" aria-label="Filter" />
  <button @click="addFile">Add file</button>
  <output>{{ matches.length }} / {{ files.length }}</output>
  <ul>
    <li v-for="file in matches" :key="file">{{ file }}</li>
  </ul>
</template>
```

Введите `file` в поле поиска. Список опустеет, а счётчик покажет `0 / 2`. Нажмите **Add file**. В списке появится `file-3.ts`, и счётчик покажет `1 / 3`.

Шаблон читает `files.length` при каждом рендеринге. Если в `<script setup>` записать `const total = files.length`, в `total` останется начальное значение `2`. Чтобы вынести расчёт из шаблона, используйте `computed(() => files.length)`.

## Отслеживание изменений с `watch` и `watchEffect` {#watch-store-changes}

Чтобы получить предыдущее значение поля, передайте в `watch` функцию, которая читает это поле. При вызове `watch(store.count, …)` Vue получит только число.

```vue
<script setup lang="ts">
import { observable } from '@xmob/core';
import { ref, watch, watchEffect } from 'vue';

const store = observable({ count: 0 });
const previous = ref(0);

watch(
  () => store.count,
  (_, oldValue) => {
    previous.value = oldValue;
  },
);

watchEffect(() => {
  console.log(store.count);
});
</script>

<template>
  <button @click="store.count++">+1</button>
  <output>{{ previous }} → {{ store.count }}</output>
</template>
```

После двух нажатий на **+1** компонент покажет `1 → 2`. Функция `watchEffect` выполняется сразу и сама отслеживает чтение `store.count`. В консоли вы увидите `0`, `1` и `2`.

При размонтировании компонента Vue останавливает оба наблюдателя, а адаптер освобождает подписки xmob. [На сервере](vite.md#files-and-bundling) плагин не подключает адаптер.
