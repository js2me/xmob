import { autorun, createInjector, observable } from '@xmob/core';
import { createModule } from '@xmob/core/modules';
import { ui } from '../locale';
import { Clicks, Target } from './contracts';
import '../style.css';

const count = observable.box(0);
const root = createInjector([{ provide: Clicks, useValue: count.get }]);
const { connect, disconnect } = createModule(root);
const total = document.querySelector('output')!;
const panel = document.querySelector('section')!;
const advance = document.querySelector<HTMLButtonElement>('#advance')!;
const toggle = document.querySelector<HTMLButtonElement>('#toggle')!;
const status = document.querySelector('#status')!;

document.title = 'xmob · ' + ui.counters;
document.querySelector('h1')!.textContent = ui.counters;
document.querySelector('#app-label')!.textContent = ui.app;
document.querySelector('#module-label')!.textContent = ui.module;
document.querySelector('#total')!.textContent = ui.total;
toggle.textContent = ui.connect;
status.textContent = ui.offline;

root.run(() =>
  autorun(() => {
    total.value = String(count.get());
  }),
);
advance.onclick = () => count.set(count.get() + 1);

let connected = false;
toggle.onclick = async () => {
  if (connected) {
    disconnect('progress');
    connected = false;
    toggle.textContent = ui.connect;
    status.textContent = ui.offline;
    return;
  }

  toggle.disabled = advance.disabled = true;
  status.textContent = ui.loading;
  try {
    const connection = connect('progress', () => import('./progress'), [
      { provide: Target, useValue: panel },
    ]);
    connected = await connection.ready;
    toggle.textContent = connected ? ui.disconnect : ui.connect;
    status.textContent = connected ? ui.since : ui.offline;
  } catch (error) {
    status.textContent = String(error);
  } finally {
    toggle.disabled = advance.disabled = false;
  }
};

window.addEventListener('pagehide', (event) => {
  if (!event.persisted) root.destroy();
});
