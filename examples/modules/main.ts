import { autorun, createInjector, observable } from '@xmob/core';
import { createModule } from '@xmob/core/modules';
import { ui } from '../locale';
import { Reviewed, Target } from './contracts';
import '../style.css';

const count = observable.box(0);
const root = createInjector([{ provide: Reviewed, useValue: count.get }]);
const { connect, disconnect } = createModule(root);
const total = document.querySelector('output')!;
const toggle = document.querySelector('input')!;
const panel = document.querySelector('section')!;
const advance = document.querySelector('button')!;

document.querySelector('small')!.textContent = 'xmob / ' + ui.modules;
document.querySelector('h1')!.textContent = ui.session;
advance.textContent = ui.next;
document.querySelector('label span')!.textContent = ui.connect;

root.run(() =>
  autorun(() => {
    total.textContent = ui.reviewed + count.get();
  }),
);
advance.onclick = () => count.set(count.get() + 1);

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
