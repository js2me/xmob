import { scaffold } from '../scaffold.js';
import { componentFiles } from './templates.js';

export const run = scaffold('component', 'UserCard', componentFiles);
