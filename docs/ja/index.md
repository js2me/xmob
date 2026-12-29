---
layout: home
hero:
  name: xmob
  text: React と Solid の状態管理
  tagline: TypeScript モデルのフィールドを変更すると、xmob は JSX でその値を読み取っている部分を更新します。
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
      text: API リファレンス
      link: /ja/api

features:
  - title: ストアで変更を追跡する
    details: 監視対象のデータはフィールドに保持し、派生値はゲッターで計算します。
    link: /ja/stores
  - title: React と Solid で同じコンポーネントを使う
    details: モデルと JSX は両方で使えます。Vite プラグインがアプリに合わせてアダプターを選びます。
    link: /ja/models
  - title: 状態をどこに持たせるか
    details: どのコンポーネントをアンマウントしたときに共有状態をリセットするかを決めます。
    link: /ja/scopes
---
