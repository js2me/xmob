# createModel

`createModel(Model, initialProps, options?)` з `@xmob/core/model` створює модель без JSX для тесту або власного засобу рендерингу. Функція повертає об’єкт `ModelScope`.

Щоб перевірити, що побачить підписник у разі зміни пропсів до монтування, укажіть `deferred: true`.

```ts
import { autorun } from '@xmob/core';
import { createModel } from '@xmob/core/model';

class DocumentTitle {
  constructor(readonly props: { title: string }) {
    autorun(() => console.log(props.title));
  }
}

const scope = createModel(DocumentTitle, { title: 'Draft' }, { deferred: true });
scope.update({ title: 'Review' });
scope.injector.activate(); // Review
scope.update({ title: 'Published' }); // Published
scope.destroy();
```

Під час першого запуску `autorun` виводить `Review`, оскільки модель отримала новий заголовок до виклику `activate()`. Після наступного оновлення в консолі з’явиться `Published`.

## Параметри {#parameters}

Передайте клас моделі, як у [`component`](component.md#parameters-and-result), і початкові пропси. У третьому аргументі `ModelOptions` можна налаштувати залежності та час запуску підписок.

- `injector` задає батьківський інжектор.
- `providers` реєструє локальні залежності до ініціалізації полів і виклику конструктора моделі. Так можна підмінити сервіс у тесті.
- `deferred: true` відкладає запуск підписок і виклик [`onMount`](component.md#lifetime) до `scope.injector.activate()`. За замовчуванням вони запускаються одразу. Конструктор завжди виконується під час створення моделі.

## ModelScope

| Член об’єкта    | Поведінка                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------- |
| `model`         | Той самий екземпляр після кожного оновлення пропсів.                                                |
| `injector`      | Власний [інжектор](create-injector.md) моделі.                                                      |
| `update(props)` | Оновлює всі пропси однією дією та видаляє ключі, яких немає в новому об’єкті.                       |
| `destroy()`     | Надсилає сигнал скасування, зупиняє підписки й звільняє провайдери. Метод можна викликати повторно. |

Якщо ви використовуєте [`component`](component.md), xmob сам закриває інжектор моделі під час демонтування. У наведеному прикладі ми створили модель напряму, тому наприкінці викликаємо `scope.destroy()`. Це потрібно й у [тесті скасованого рендерингу](/uk/testing.md#test-preparation-and-activation), де модель так і не активували.
