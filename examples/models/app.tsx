import { component, createInjector, inject } from '@xmob/core';

const API_URL = inject.token<string>('API_URL');

class Cart {}
class Session {}

export function createApp(apiUrl: string) {
  const root = createInjector([{ provide: API_URL, useValue: apiUrl }]);

  class AppModel {
    url = inject.get(API_URL);
    cart = inject.scoped(Cart);
    session = inject.singleton(Session);
  }

  const App = component(AppModel, (app) => <span>{app.url}</span>, { injector: root });
  return { App, destroy: () => root.destroy() };
}
