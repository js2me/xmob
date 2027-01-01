---
layout: home
hero:
  name: xmob
  text: リアクティブな状態管理
  tagline: TypeScript でモデルを定義します。フィールドの値が変わると、xmob はその値を使っている箇所だけを画面上で更新します。コアのサイズは 8 KB 未満です（最小化・gzip 圧縮後）。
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
  - title: ストアの仕組み
    details: 元のデータは監視対象のフィールドに保持します。未確認のファイル数など、そこから求められる値はゲッターで計算します。
    link: /ja/stores
  - title: React と Solid で同じコンポーネントを使う
    details: 両方のアプリで同じモデルと JSX ファイルを使えます。Vite プラグインがビルド時に適切なアダプターを選びます。
    link: /ja/models
  - title: 状態をどこに持たせるか
    details: フィルターで一覧の行を非表示にしても、ファイルの確認済みマークを保持する方法を紹介します。
    link: /ja/scopes
---
