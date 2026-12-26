<script setup lang="ts">
import { ref } from 'vue';
import { withBase } from 'vitepress';

const demos = [
  { name: 'React', path: 'react' },
  { name: 'Solid', path: 'solid' },
  { name: 'Microfrontend', path: 'modules' },
];
const selected = ref(demos[0]);
const reset = ref(0);
</script>

<template>
  <section class="examples" aria-label="Run examples">
    <div class="toolbar" role="group" aria-label="Choose an example">
      <button
        v-for="demo in demos"
        :key="demo.path"
        type="button"
        :aria-pressed="selected.path === demo.path"
        @click="selected = demo"
      >
        {{ demo.name }}
      </button>
      <button class="reset" type="button" @click="reset++">Reset</button>
    </div>
    <iframe
      :key="selected.path + reset"
      :src="withBase('/demos/' + selected.path + '/index.html')"
      :title="selected.name + ' example'"
      :class="{ compact: selected.path === 'modules' }"
    ></iframe>
  </section>
</template>

<style scoped>
.examples {
  margin: 1.5rem 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  overflow: hidden;
}
.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 8px;
  background: var(--vp-c-bg-soft);
}
.toolbar button {
  padding: 4px 10px;
  font-size: 14px;
  font-weight: 600;
  border-radius: 6px;
}
.toolbar button:hover {
  background: var(--vp-c-default-soft);
}
.toolbar button[aria-pressed='true'] {
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}
.toolbar button:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
}
.reset {
  margin-left: auto;
}
iframe {
  display: block;
  width: 100%;
  height: 584px;
  border: none;
}
.compact {
  height: 340px;
}
@media (max-width: 480px) {
  .toolbar button {
    padding-inline: 6px;
  }
}
@media (max-width: 360px) {
  .toolbar {
    gap: 0;
    padding: 6px;
  }
  .toolbar button {
    font-size: 13px;
    padding-inline: 4px;
  }
  iframe {
    height: 624px;
  }
}
</style>
