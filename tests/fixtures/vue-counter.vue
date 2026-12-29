<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue';

const { store } = defineProps<{
  store: { count: number; rows: { title: string }[]; total: number };
}>();
const factor = ref(2);
const scaled = computed(() => store.count * factor.value);
const previous = ref(0);
const label = ref('');
watch(
  () => store.count,
  (_, old) => (previous.value = old),
);
watchEffect(() => {
  label.value = store.rows[0].title;
});
</script>

<template>
  <button @click="store.count++">{{ store.count }}</button>
  <button @click="factor++">{{ scaled }}</button>
  <output>{{ previous }} / {{ label }} / {{ store.total }}</output>
</template>
