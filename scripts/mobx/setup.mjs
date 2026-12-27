import { observable } from '@xmob/core';
import { configure, observable as reference } from 'mobx-reference';

// Fail if the test project accidentally resolves the workspace package.
if (observable !== reference) throw new Error('Expected the reference MobX runtime');
configure({ enforceActions: 'never' });
