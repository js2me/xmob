<script setup lang="ts">
import { computed, ref } from 'vue';
import { useData, withBase } from 'vitepress';

defineProps<{ reviewOnly?: boolean }>();
const { lang } = useData();
const labels = {
  en: {
    run: 'Run examples',
    choose: 'Choose an example',
    modules: 'Modules',
    reset: 'Reset',
    example: (name: string) => name + ' example',
  },
  ru: {
    run: 'Запуск примеров',
    choose: 'Выберите пример',
    modules: 'Модули',
    reset: 'Сбросить',
    example: (name: string) => 'Пример · ' + name,
  },
  ja: {
    run: '実例を試す',
    choose: '実例を選択',
    modules: 'モジュール',
    reset: 'リセット',
    example: (name: string) => name + ' の実例',
  },
  fr: {
    run: 'Essayer les exemples',
    choose: 'Choisir un exemple',
    modules: 'Modules',
    reset: 'Réinitialiser',
    example: (name: string) => 'Exemple · ' + name,
  },
  uk: {
    run: 'Запуск прикладів',
    choose: 'Виберіть приклад',
    modules: 'Модулі',
    reset: 'Скинути',
    example: (name: string) => 'Приклад · ' + name,
  },
};
const ui = computed(() => labels[lang.value as keyof typeof labels] ?? labels.en);
const frameworks = { react: 'React', solid: 'Solid' };
const demos = computed(() => ({ ...frameworks, modules: ui.value.modules }));
const selected = ref<keyof typeof demos.value>('react');
const reset = ref(0);
const src = computed(() =>
  withBase('/demos/' + selected.value + '/index.html?lang=' + lang.value),
);
</script>

<template>
  <section class="examples" :aria-label="ui.run">
    <div class="toolbar" role="group" :aria-label="ui.choose">
      <button
        v-for="(name, path) in reviewOnly ? frameworks : demos"
        :key="path"
        type="button"
        :aria-pressed="selected === path"
        @click="selected = path"
      >
        {{ name }}
      </button>
      <button class="reset" type="button" @click="reset++">
        {{ ui.reset }}
      </button>
    </div>
    <iframe
      :key="selected + reset"
      :src="src"
      :title="ui.example(demos[selected])"
      :class="{ compact: selected === 'modules' }"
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
