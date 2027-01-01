# Vue

In Vue 3.5, you can read xmob stores directly in component templates. [Install the packages and configure Vite](getting-started.md#vue). The `xmob()` plugin detects `vue()` and loads `@xmob/vue` for the client build.

## Filter a list with `computed` {#filter-files}

In `FileSearch.vue`, an xmob [observable array](api/observable-array.md) holds the filenames and a Vue `ref` holds the search term. Vue’s `computed` tracks changes to both.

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

Type `file` in the search box. The list clears and the counter shows `0 / 2`. Click **Add file**. The list now shows `file-3.ts` and the counter reads `1 / 3`.

The template reads `files.length` on each render. If you assign `const total = files.length` in `<script setup>`, `total` keeps its initial value of `2`. To move the calculation out of the template, use `computed(() => files.length)`.

## Track changes with `watch` and `watchEffect` {#watch-store-changes}

To get the previous value of a field, pass `watch` a getter that reads the field. Calling `watch(store.count, …)` passes Vue only a number.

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

Click **+1** twice. The component shows `1 → 2`. The `watchEffect` callback runs immediately and tracks its own read of `store.count`. The console logs `0`, `1`, and `2`.

When the component unmounts, Vue stops both watchers and the adapter releases their xmob subscriptions. The [server build](vite.md#files-and-bundling) skips the adapter.
