import { createInjector } from '@xmob/core/di';
import { createModule } from '@xmob/core/modules';
import { effect, signal } from '@xmob/core/signals';
import { Reviewed, Target } from './contracts';
import '../style.css';

const count = signal(0);
const root = createInjector([{ provide: Reviewed, useValue: count.asReadonly() }]);
const { connect, disconnect } = createModule(root);
const total = document.querySelector('output')!;
const toggle = document.querySelector('input')!;
const panel = document.querySelector('section')!;

root.run(() =>
  effect(() => {
    total.textContent = `Files reviewed: ${count()}`;
  }),
);
document.querySelector('button')!.onclick = () => count.update((n) => n + 1);

toggle.onchange = async () => {
  if (!toggle.checked) return disconnect('progress');
  panel.textContent = '';
  const connection = connect('progress', () => import('./progress'), [
    { provide: Target, useValue: panel },
  ]);
  try {
    await connection.ready;
  } catch (error) {
    toggle.checked = false;
    panel.textContent = String(error);
  }
};

window.addEventListener('pagehide', (event) => {
  if (!event.persisted) root.destroy();
});
