---
layout: home
hero:
  name: xmob
  text: State management for React and Solid
  tagline: When you change a field in a TypeScript model, xmob updates the parts of your UI that read it in JSX.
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
      text: API reference
      link: /api

features:
  - title: Track changes in a store
    details: Store observable state in fields and derive values with getters.
    link: /stores
  - title: One component for React and Solid
    details: Write the model and JSX once. The Vite plugin picks the React or Solid adapter for your app.
    link: /models
  - title: Where to keep state
    details: Choose a scope for shared state based on which components can unmount without resetting it.
    link: /scopes
---
