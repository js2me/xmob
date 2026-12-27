// A direct ESM import can run in a browser without a Node process.
export const DEV = typeof process !== 'undefined' && process.env.NODE_ENV !== 'production';
