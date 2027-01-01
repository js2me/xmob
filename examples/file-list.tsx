import { component, inject } from '@xmob/core';
import { ui } from './locale';
import { Review, Row } from './review';

const FileRow = component(Row, (row) => (
  <li>
    <label>
      <input type="checkbox" checked={row.checked} onChange={row.toggle} />
      <code>{row.props.file}</code>
    </label>
  </li>
));

function Remaining() {
  const review = inject.get(Review);
  return <output>{ui.remaining(review.pending.length, review.props.files.length)}</output>;
}

function Marks() {
  const review = inject.get(Review);
  return (
    <aside>
      <h2>{ui.marked}</h2>
      <code>ReviewedFiles.paths</code>
      <pre aria-live="polite">{review.marked.join('\n')}</pre>
      <p>{!review.marked.length ? ui.mark : review.pendingOnly ? ui.reveal : ui.hide}</p>
    </aside>
  );
}

export const FileList = component(Review, (review) => (
  <main>
    <header>
      <small>xmob / {review.props.framework}</small>
      <h1>{ui.title}</h1>
    </header>
    <div data-part="controls">
      <Remaining />
      <button aria-pressed={review.pendingOnly} onClick={review.toggleFilter}>
        {ui.pendingOnly}
      </button>
    </div>
    <div data-part="review">
      <div>
        <ul>
          {review.visible.map((file) => (
            <FileRow key={file} file={file} />
          ))}
        </ul>
        {!review.visible.length && <p>{ui.done}</p>}
      </div>
      <Marks />
    </div>
  </main>
));
