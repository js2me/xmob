# Vue

Vue 3.5 では、コンポーネントのテンプレートから xmob ストアの値を直接読み取れます。[パッケージをインストールして Vite を設定します](getting-started.md#vue)。`xmob()` プラグインが `vue()` を検出し、クライアント向けのビルドで `@xmob/vue` を組み込みます。

## `computed` による一覧の絞り込み {#filter-files}

`FileSearch.vue` では、ファイル名を xmob の[監視可能な配列](api/observable-array.md)に、検索文字列を Vue の `ref` に保存します。Vue の `computed` が両方の変更を追跡します。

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

検索欄に `file` と入力すると、一覧が空になり、件数が `0 / 2` に変わります。**Add file** をクリックすると、一覧に `file-3.ts` が表示され、件数は `1 / 3` になります。

テンプレートはレンダリングのたびに `files.length` を読み取ります。`<script setup>` で `const total = files.length` と書くと、`total` は初期値の `2` のままです。テンプレートの外で件数を求めるには `computed(() => files.length)` を使います。

## `watch` と `watchEffect` による変更の追跡 {#watch-store-changes}

フィールドの変更前の値を取得するには、そのフィールドを読み取る関数を `watch` に渡します。`watch(store.count, …)` と書くと、Vue には数値だけが渡ります。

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

**+1** を 2 回クリックすると、コンポーネントに `1 → 2` と表示されます。`watchEffect` に渡した関数はすぐに実行され、関数内で読み取った `store.count` が自動的に追跡されます。コンソールには `0`、`1`、`2` が順に出力されます。

コンポーネントをアンマウントすると、Vue が両方のウォッチャーを停止し、アダプターが xmob の購読を解除します。[サーバー向けのビルド](vite.md#files-and-bundling)では、プラグインはアダプターを組み込みません。
