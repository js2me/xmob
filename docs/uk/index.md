---
layout: home
hero:
  name: xmob
  text: Реактивне керування станом
  tagline: >-
    Пишіть звичайний TypeScript. xmob подбає про реактивність.
    <span class="hero-specs">
    <span title="@xmob/core">&lt; 8 КБ gzip · 0 залежностей</span>
    <span aria-hidden="true">·</span>
    <span>TypeScript · React · Solid · Vue</span>
    </span>
  image:
    src: /logo.png
    alt: xmob
  actions:
    - theme: brand
      text: Почати
      link: /uk/getting-started
    - theme: alt
      text: Інтерактивні приклади
      link: /uk/examples
    - theme: alt
      text: API
      link: /uk/api

features:
  - title: Сумісність із MobX
    details: xmob підтримує основні API MobX 6 і 7. Увімкніть режим compat у плагіні Vite, щоб спробувати xmob без заміни імпортів.
    link: /uk/migration
  - title: Реактивні сховища
    details: Змінюйте поля об’єкта напряму. xmob оновить компоненти, які читають ці поля.
    link: /uk/stores
  - title: Моделі компонентів
    details: Винесіть логіку з JSX у клас TypeScript і використовуйте одну модель у React і Solid.
    link: /uk/models
  - title: Впровадження залежностей
    details: Дочірні компоненти отримують доступ до сервісів батьківського компонента без ланцюжка пропсів.
    link: /uk/scopes#dependency-injection
---
