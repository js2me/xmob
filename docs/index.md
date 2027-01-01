---
layout: home
hero:
  name: xmob
  text: Reactive state management
  tagline: Define your model in TypeScript. When a field changes, xmob updates the parts of the UI that depend on it. The core bundle is under 8 KB (minified and gzipped).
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
  - title: Track changes in a store
    details: Keep data in observable fields. Use getters to calculate values such as the number of files left to review.
    link: /stores
  - title: One component for React and Solid
    details: Write the model and JSX once. The Vite plugin picks the React or Solid adapter for your app.
    link: /models
  - title: Where to keep state
    details: Keep review marks when a filter hides files from the list.
    link: /scopes
---
