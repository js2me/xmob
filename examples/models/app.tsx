import { component, createInjector, inject } from '@xmob/core';

const API_URL = inject.token<string>('API_URL');

class Cart {}
class Session {}

export function createApp(apiUrl: string) {
  const root = createInjector([{ provide: API_URL, useValue: apiUrl }]);

  @inject.model({ injector: root, providers: [Cart] })
  class AppModel {
    url = inject.get(API_URL);
    cart = inject.get(Cart);
    session = inject.singleton(Session);
  }

  const App = component(AppModel, (app) => <span>{app.url}</span>);
  return { App, destroy: () => root.destroy() };
}
