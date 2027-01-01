<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useData, withBase } from 'vitepress';

const props = defineProps<{ modules?: boolean }>();
const { lang } = useData();
const labels = {
  en: {
    choose: 'Choose a framework',
    modules: 'Click counters',
    reset: 'Reset',
    review: 'File review',
  },
  ru: {
    choose: 'Выберите фреймворк',
    modules: 'Счётчики нажатий',
    reset: 'Сбросить',
    review: 'Список файлов',
  },
  ja: {
    choose: 'フレームワークを選択',
    modules: 'クリックカウンター',
    reset: 'リセット',
    review: 'ファイルの確認',
  },
  fr: {
    choose: 'Choisir un framework',
    modules: 'Compteurs de clics',
    reset: 'Réinitialiser',
    review: 'Revue des fichiers',
  },
  uk: {
    choose: 'Виберіть фреймворк',
    modules: 'Лічильники натискань',
    reset: 'Скинути',
    review: 'Список файлів',
  },
};
const ui = computed(() => labels[lang.value as keyof typeof labels] ?? labels.en);
const frameworks = { react: 'React', solid: 'Solid' };
const selected = ref<keyof typeof frameworks>('react');
const reset = ref(0);
const title = computed(() =>
  props.modules ? ui.value.modules : ui.value.review + ' · ' + frameworks[selected.value],
);
const src = computed(() => {
  const demo = props.modules ? 'modules' : selected.value;
  return withBase('/demos/' + demo + '/index.html?lang=' + lang.value);
});

// The same-origin demo may already have loaded before hydration.
const frame = ref<HTMLIFrameElement>();
let observer: ResizeObserver | undefined;
function fitDemo() {
  observer?.disconnect();
  const iframe = frame.value;
  const body = iframe?.contentDocument?.body;
  if (!iframe || !body) return;
  observer = new ResizeObserver(() => {
    const height = Math.ceil(body.getBoundingClientRect().height);
    if (height) iframe.style.height = height + 'px';
  });
  observer.observe(body);
}
onMounted(fitDemo);
onUnmounted(() => observer?.disconnect());
</script>

<template>
  <section class="examples" :aria-label="title">
    <div class="toolbar">
      <strong v-if="modules">{{ ui.modules }}</strong>
      <div v-else role="group" :aria-label="ui.choose">
        <button
          v-for="(name, path) in frameworks"
          :key="path"
          type="button"
          :aria-pressed="selected === path"
          @click="selected = path"
        >
          {{ name }}
        </button>
      </div>
      <button class="reset" type="button" @click="reset++">
        {{ ui.reset }}
      </button>
    </div>
    <iframe
      :key="src + reset"
      ref="frame"
      :src="src"
      :title="title"
      :class="{ compact: modules }"
      @load="fitDemo"
    ></iframe>
  </section>
</template>

<style scoped>
.examples {
  margin: 1.25rem 0;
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
  border-bottom: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-size: 14px;
}
.toolbar strong {
  padding-inline: 10px;
}
.toolbar button {
  padding: 4px 10px;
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
  height: 320px;
  border: none;
  color-scheme: light;
}
:global(.dark .examples iframe) {
  color-scheme: dark;
}
.compact {
  height: 216px;
}
@media (max-width: 480px) {
  .toolbar button,
  .toolbar strong {
    padding-inline: 6px;
  }
  iframe {
    height: 460px;
  }
}
</style>
