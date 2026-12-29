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
  return <output>{ui.remaining(review.pending.length)}</output>;
}

export const FileList = component(Review, (review) => (
  <main>
    <small>xmob / {review.props.framework}</small>
    <h1>{ui.title}</h1>
    <p>
      <Remaining />
      <button aria-pressed={review.pendingOnly} onClick={review.toggleFilter}>
        {ui.pendingOnly}
      </button>
    </p>
    <ul>
      {review.visible.map((file) => (
        <FileRow key={file} file={file} />
      ))}
    </ul>
  </main>
));
