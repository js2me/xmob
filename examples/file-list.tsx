import { component } from '@xmob/core';
import { Review, Row } from './review';

const FileRow = component(Row, (row) => (
  <li>
    <label>
      <input type="checkbox" checked={row.checked} onChange={row.toggle} />
      <code>{row.props.file}</code>
    </label>
  </li>
));

export const FileList = component(Review, (review) => (
  <main>
    <small>xmob / {review.props.framework}</small>
    <h1>File review</h1>
    <p>
      <output>{review.pending.length} remaining</output>
      <button aria-pressed={review.pendingOnly()} onClick={review.toggleFilter}>
        Pending only
      </button>
    </p>
    <ul>
      {review.visible.map((file) => (
        <FileRow key={file} file={file} />
      ))}
    </ul>
  </main>
));
