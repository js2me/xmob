---
layout: home
hero:
  name: xmob
  text: Реактивное управление состоянием
  tagline: >-
    Пишите обычный TypeScript. xmob позаботится о реактивности.
    <span class="hero-specs">
    <span title="@xmob/core">&lt; 8 КБ gzip · 0 зависимостей</span>
    <span aria-hidden="true">·</span>
    <span>TypeScript · React · Solid · Vue</span>
    </span>
  image:
    src: /logo.png
    alt: xmob
  actions:
    - theme: brand
      text: Начать
      link: /ru/getting-started
    - theme: alt
      text: Примеры
      link: /ru/examples
    - theme: alt
      text: API
      link: /ru/api

features:
  - title: Совместимость с MobX
    details: xmob поддерживает основные API MobX 6 и 7. Включите режим compat в плагине Vite, чтобы попробовать xmob без замены импортов.
    link: /ru/migration
  - title: Реактивные хранилища
    details: Меняйте поля объекта напрямую. xmob обновит компоненты, которые читают эти поля.
    link: /ru/stores
  - title: Модели компонентов
    details: Вынесите логику из JSX в класс TypeScript и используйте одну модель в React и Solid.
    link: /ru/models
  - title: Внедрение зависимостей
    details: Дочерние компоненты получают доступ к сервисам родителя без цепочки пропсов.
    link: /ru/scopes#dependency-injection
---
