import { Box, type IObservableValue } from './observable.js';

/** @internal Keeps collection conversion out of query and routing bundles. */
export const signal = <T>(value: T): IObservableValue<T> => new Box(value);
