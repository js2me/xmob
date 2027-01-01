---
layout: home
hero:
  name: xmob
  text: Gestion réactive de l’état
  tagline: >-
    Écrivez du TypeScript comme d’habitude. xmob s’occupe de la réactivité.
    <span class="hero-specs">
    <span title="@xmob/core">&lt; 8 ko gzip · 0 dépendance</span>
    <span aria-hidden="true">·</span>
    <span>TypeScript · React · Solid · Vue</span>
    </span>
  image:
    src: /logo.png
    alt: xmob
  actions:
    - theme: brand
      text: Premiers pas
      link: /fr/getting-started
    - theme: alt
      text: Exemples
      link: /fr/examples
    - theme: alt
      text: API
      link: /fr/api

features:
  - title: Compatibilité avec MobX
    details: xmob prend en charge les principales API de MobX 6 et 7. Activez le mode compat du plugin Vite pour essayer xmob sans modifier vos imports.
    link: /fr/migration
  - title: Stores réactifs
    details: Modifiez directement les propriétés d’un objet. xmob met à jour les composants qui les lisent.
    link: /fr/stores
  - title: Modèles de composants
    details: Séparez la logique du JSX en la plaçant dans une classe TypeScript. Le même modèle fonctionne avec React et Solid.
    link: /fr/models
  - title: Injection de dépendances
    details: Les composants enfants accèdent aux services du parent sans passer de props à chaque niveau.
    link: /fr/scopes#dependency-injection
---
