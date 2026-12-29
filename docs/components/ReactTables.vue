<script setup lang="ts">
import { withBase } from 'vitepress';
</script>

<template>
  <iframe
    class="stock-demo"
    loading="lazy"
    :src="withBase('/demos/react-table/index.html?view=stock')"
    title="React performance comparison — MobX 7 and xmob"
  ></iframe>
</template>

<style scoped>
iframe {
  display: block;
  border: 0;
  width: 100%;
  height: 560px;
  margin: 20px 0;
  color-scheme: light;
}
:global(.dark .stock-demo) {
  color-scheme: dark;
}
</style>
