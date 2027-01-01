---
layout: home
hero:
  name: xmob
  text: Reactive state management
  tagline: >-
    Write plain TypeScript. xmob takes care of reactivity.
    <span class="hero-specs">
    <span title="@xmob/core">&lt; 8 KB gzip · 0 dependencies</span>
    <span aria-hidden="true">·</span>
    <span>TypeScript · React · Solid · Vue</span>
    </span>
  image:
    src: /logo.png
    alt: xmob
  actions:
    - theme: brand
      text: Get started
      link: /getting-started
    - theme: alt
      text: Live examples
      link: /examples
    - theme: alt
      text: API
      link: /api

features:
  - title: MobX compatibility
    details: xmob supports the core APIs of MobX 6 and 7. Enable compat mode in the Vite plugin to try xmob without changing your imports.
    link: /migration
  - title: Reactive stores
    details: Update object properties directly. xmob refreshes the components that read them.
    link: /stores
  - title: Component models
    details: Move your logic out of JSX into a TypeScript class and use the same model in React and Solid.
    link: /models
  - title: Dependency injection
    details: Child components can access a parent’s services without passing props through every level.
    link: /scopes#dependency-injection
---
