---
layout: home
hero:
  name: xmob
  text: リアクティブな状態管理
  tagline: >-
    いつもどおりに TypeScript を書くだけ。リアクティビティは xmob にお任せください。
    <span class="hero-specs">
    <span title="@xmob/core">gzip 圧縮後 8 KB 未満 · 依存関係なし</span>
    <span aria-hidden="true">·</span>
    <span>TypeScript · React · Solid · Vue</span>
    </span>
  image:
    src: /logo.png
    alt: xmob
  actions:
    - theme: brand
      text: はじめに
      link: /ja/getting-started
    - theme: alt
      text: 動かして試す
      link: /ja/examples
    - theme: alt
      text: API
      link: /ja/api

features:
  - title: MobX との互換性
    details: xmob は MobX 6 と 7 の主要な API に対応しています。Vite プラグインで compat モードを有効にすると、既存のインポートを変更せずに xmob を試せます。
    link: /ja/migration
  - title: リアクティブなストア
    details: オブジェクトのプロパティを直接変更すると、その値を読み取るコンポーネントが xmob によって更新されます。
    link: /ja/stores
  - title: コンポーネントモデル
    details: ロジックを JSX から TypeScript のクラスに切り出して、React と Solid で同じモデルを使えます。
    link: /ja/models
  - title: 依存性の注入
    details: 親のサービスを子孫のコンポーネントから利用できます。途中のコンポーネントに props を渡す必要はありません。
    link: /ja/scopes#dependency-injection
---
