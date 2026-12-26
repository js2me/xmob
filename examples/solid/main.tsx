import { createInput, InjectorProvider, useInject } from '@xmob/solid/di';
import { For } from 'solid-js';
import { render } from 'solid-js/web';
import { files } from '../files';
import { Files, Review } from './review';
import '../style.css';

function FileRow(props: { file: string }) {
  const review = useInject(Review);
  return (
    <li>
      <label>
        <input
          type="checkbox"
          checked={review.reviewed.has(props.file)}
          onChange={() => review.toggle(props.file)}
        />
        <code>{props.file}</code>
      </label>
    </li>
  );
}

function FileList() {
  const review = useInject(Review);
  return (
    <main>
      <small>xmob / Solid</small>
      <h1>File review</h1>
      <p>
        <output>{review.pending().length} remaining</output>
        <button
          aria-pressed={review.pendingOnly()}
          onClick={() => review.pendingOnly.update((x) => !x)}
        >
          Pending only
        </button>
      </p>
      <ul>
        <For each={review.visible()}>{(file) => <FileRow file={file} />}</For>
      </ul>
    </main>
  );
}

function App(props: { files: string[] }) {
  const input = createInput(() => props.files);
  return (
    <InjectorProvider providers={[Review, { provide: Files, useValue: input }]}>
      <FileList />
    </InjectorProvider>
  );
}

render(() => <App files={files} />, document.getElementById('app')!);
