# Vue

Avec Vue 3.5, vous pouvez lire les données d’un store xmob directement dans le template du composant. [Installez les paquets et configurez Vite](getting-started.md#vue). Le plugin `xmob()` détecte `vue()` et charge `@xmob/vue` lors de la compilation pour le navigateur.

## Filtrer une liste avec `computed` {#filter-files}

Dans `FileSearch.vue`, un [tableau observable](api/observable-array.md) xmob contient les noms de fichiers et une `ref` de Vue contient le texte de la recherche. La fonction `computed` de Vue suit les changements de ces deux valeurs.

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

Saisissez `file` dans le champ de recherche. La liste se vide et le compteur affiche `0 / 2`. Cliquez sur **Add file**. Le fichier `file-3.ts` apparaît dans la liste et le compteur affiche `1 / 3`.

Le template lit `files.length` à chaque rendu. Si vous écrivez `const total = files.length` dans `<script setup>`, `total` conserve sa valeur initiale de `2`. Pour effectuer le calcul en dehors du template, utilisez `computed(() => files.length)`.

## Suivre les changements avec `watch` et `watchEffect` {#watch-store-changes}

Pour obtenir la valeur précédente d’un champ, passez à `watch` une fonction qui lit ce champ. Avec `watch(store.count, …)`, Vue reçoit uniquement un nombre.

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

Cliquez deux fois sur **+1**. Le composant affiche `1 → 2`. La fonction passée à `watchEffect` s’exécute immédiatement et Vue détecte qu’elle lit `store.count`. La console affiche `0`, `1` et `2`.

Au démontage du composant, Vue arrête les deux observateurs et l’adaptateur annule leurs abonnements xmob. Le plugin ne charge pas l’adaptateur [côté serveur](vite.md#files-and-bundling).
