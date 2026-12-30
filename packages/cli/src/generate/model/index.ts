import { scaffold } from '../scaffold.js';
import { modelFiles } from './templates.js';

export const run = scaffold('model', 'Session', modelFiles);
