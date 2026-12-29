# @xmob/vue

Read xmob stores directly in Vue 3.5 templates, `computed`, `watch` getters and `watchEffect`. In an existing Vue app with Vite, install

```sh
npm install @xmob/core @xmob/vue
npm install -D @xmob/vite-plugin
```

Add `xmob()` alongside `vue()` in `vite.config.ts`.

```ts
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), vue()] });
```

```vue
<script setup lang="ts">
import { observable } from '@xmob/core';
import { computed } from 'vue';

const store = observable({ count: 0 });
const doubled = computed(() => store.count * 2);
</script>

<template>
  <button @click="store.count++">{{ store.count }} × 2 = {{ doubled }}</button>
</template>
```

Keep the read inside the template or callback. For example, use `watch(() => store.count, callback)`. Assigning `const count = store.count` during setup captures a snapshot.

The plugin adds the adapter imports to client code. Stopping a watcher or unmounting the component releases its subscriptions.
