import { makeAutoObservable } from '@xmob/core';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { files } from '../files';
import '../style.css';

class Review {
  reviewed = new Set<string>();
  constructor() {
    makeAutoObservable(this, {}, { autoBind: true });
  }
  get remaining() {
    return files.length - this.reviewed.size;
  }
  toggle(file: string) {
    if (!this.reviewed.delete(file)) this.reviewed.add(file);
  }
}

const review = new Review();

function FileRow({ file }: { file: string }) {
  return (
    <li>
      <label>
        <input
          type="checkbox"
          checked={review.reviewed.has(file)}
          onChange={() => review.toggle(file)}
        />
        <code>{file}</code>
      </label>
    </li>
  );
}

function App() {
  const [pendingOnly, setPendingOnly] = useState(false);
  return (
    <main>
      <small>xmob / React</small>
      <h1>File review</h1>
      <p>
        <output>{review.remaining} remaining</output>
        <button aria-pressed={pendingOnly} onClick={() => setPendingOnly(!pendingOnly)}>
          Pending only
        </button>
      </p>
      <ul>
        {files
          .filter((file) => !pendingOnly || !review.reviewed.has(file))
          .map((file) => (
            <FileRow key={file} file={file} />
          ))}
      </ul>
    </main>
  );
}

createRoot(document.getElementById('app')!).render(<App />);
