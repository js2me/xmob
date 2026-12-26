import { createRoot } from 'react-dom/client';
import { FileList } from '../file-list';
import { files } from '../files';
import '../style.css';

createRoot(document.getElementById('app')!).render(
  <FileList framework="React" files={files} />,
);
