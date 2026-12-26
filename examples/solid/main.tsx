import { render } from 'solid-js/web';
import { FileList } from '../file-list';
import { files } from '../files';
import '../style.css';

render(() => <FileList framework="Solid" files={files} />, document.getElementById('app')!);
