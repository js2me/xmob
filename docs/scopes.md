# Choosing a lifetime

Give state to the smallest owner that needs to keep it. In a review screen, a row needs the file path, its parent needs the selection, and the application may keep the signed-in user after the screen closes.

| State or resource                        | Owner                          | When it ends                                    |
| ---------------------------------------- | ------------------------------ | ----------------------------------------------- |
| Selected files for one review            | A component model              | The review unmounts                             |
| A cache for the current project          | A provider on the project view | The project view unmounts                       |
| A browser connection for a changing file | A scoped effect                | The file changes or the model unmounts          |
| Authenticated user on the server         | A request injector             | The response finishes or the request is aborted |
| Progress since a panel was attached      | A module connection            | The panel disconnects                           |

## Views and models

Use [`component(Model, view)`](models.md) to create a model per mount. The constructor receives a stable props object. Call `inject(ParentModel)` in a child JSX function or a child model field initializer to read the nearest matching ancestor. The [file review](examples.md#file-review) uses that pattern to avoid passing the selection through every row.

## Dependency injection

A [provider](di.md) belongs to the injector where you register it. Put `providers: [Cache]` on the view that owns the cache. Give an application or request its own `createInjector()` and supply it through the root component's `injector` option. Its owner calls `destroy()` at shutdown.

## Signals

[Signals](signals.md) are an optional way to represent state. Reads and writes share the same tracking as observable fields. An `effect` started in a model constructor can follow a prop and clean up after every change.

## Server rendering and client work

Start with data that produces the same HTML on the server and client. Use the Vite plugin for standalone constructor requests and timers, `onMount(signal)` for custom clients, and an effect for work that follows changing inputs. See [server rendering and hydration](ssr.md).

## Microfrontends

[`createModule()`](modules.md) gives each connection its own child injector. Connect a panel to share the application's services. Disconnect it to drop its local state while retaining the host's state.
