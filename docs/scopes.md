# Choosing a lifetime

Give state to the smallest owner that needs to keep it. In a review screen, a row needs the file path, its parent needs the selection, and the application may keep the signed-in user after the screen closes.

| State or resource                        | Owner                          | When it ends                                    |
| ---------------------------------------- | ------------------------------ | ----------------------------------------------- |
| Selected files for one review            | A component model              | The review unmounts                             |
| A cache for the current project          | A provider on the project view | The project view unmounts                       |
| A browser connection for a changing file | A scoped `autorun`             | The file changes or the model unmounts          |
| Authenticated user on the server         | A request injector             | The response finishes or the request is aborted |
| Progress since a panel was attached      | A module connection            | The panel disconnects                           |

## Views and models

Use [`component(Model, view)`](models.md) to create a model per mount. The constructor receives a stable props object. Call `inject(ParentModel)` in a child JSX function or a child model field initializer to read the nearest matching ancestor. The [file review](examples.md#file-review) uses that pattern to avoid passing the selection through every row.

## Dependency injection

A [provider](di.md) belongs to the injector where you register it. Declare `static providers = [Cache]` on the nearest model that owns the cache. Use `@Injectable({ providedIn: 'root' })` for a shared default. [Compare factory lifetimes](models.md#choose-a-factory-lifetime). Give an application or request its own `createInjector()` and supply it through the root component's `injector` option. Its owner calls `destroy()` at shutdown.

## Subscriptions

An [`autorun` or `reaction`](reactions.md) declared in a model or service stops when its injector closes. Use `onCleanup` to release the resources of each run when a prop changes.

## Server rendering and client work

Start with data that produces the same HTML on the server and client. Use the Vite plugin for standalone constructor requests and timers, `onMount(signal)` for custom clients, and `autorun` for work that follows changing inputs. See [server rendering and hydration](ssr.md).

<div id="microfrontends"></div>

## Application modules

[`createModule()`](modules.md) gives each connection its own child injector. A plugin or panel can share application services and keep its own state. Disconnecting releases its subscriptions and local services. The parent injector stays alive.
