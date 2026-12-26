import { createInjector } from '@xmob/core/di';
import { createModuleHost } from '@xmob/core/modules';
import { effect, signal } from '@xmob/core/signals';
import { Reviewed, Target } from './contracts';
import '../style.css';

const count = signal(0);
const root = createInjector([{ provide: Reviewed, useValue: count.asReadonly() }]);
const host = createModuleHost(root);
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
  if (!toggle.checked) return host.disconnect('progress');
  panel.textContent = '';
  const connection = host.connect('progress', () => import('./progress'), [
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
