# Vue

У Vue 3.5 можна читати дані xmob безпосередньо в шаблоні компонента. [Установіть пакети й налаштуйте Vite](getting-started.md#vue). Плагін `xmob()` розпізнає `vue()` і підключає `@xmob/vue` під час збирання клієнтського коду.

## Фільтрація списку за допомогою `computed` {#filter-files}

У `FileSearch.vue` список файлів зберігається в [спостережуваному масиві](api/observable-array.md) xmob, а пошуковий запит — у `ref` із Vue. Функція `computed` із Vue відстежує зміни обох значень.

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

Введіть `file` у поле пошуку. Список спорожніє, а лічильник покаже `0 / 2`. Натисніть **Add file**. У списку з’явиться `file-3.ts`, а лічильник покаже `1 / 3`.

Шаблон читає `files.length` під час кожного рендерингу. Якщо записати `const total = files.length` у `<script setup>`, у `total` залишиться початкове значення `2`. Щоб винести обчислення за межі шаблону, використовуйте `computed(() => files.length)`.

## Відстеження змін за допомогою `watch` і `watchEffect` {#watch-store-changes}

Щоб отримати попереднє значення поля, передайте в `watch` функцію, яка читає це поле. Якщо викликати `watch(store.count, …)`, Vue отримає лише число.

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

Двічі натисніть **+1**. Компонент покаже `1 → 2`. Функція `watchEffect` виконується відразу й сама відстежує читання `store.count`. У консолі ви побачите `0`, `1` і `2`.

Під час демонтування компонента Vue зупиняє обидва спостерігачі, а адаптер скасовує їхні підписки xmob. [На сервері](vite.md#files-and-bundling) плагін не підключає адаптер.
