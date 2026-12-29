// Keep token declarations independent of the injector and model lifecycle.
export const provider = Symbol.for('@xmob/4/di');

// Use the same key as esbuild's `using` helper in older browsers.
export const dispose: typeof Symbol.dispose =
  Symbol.dispose ?? /* @__PURE__ */ Symbol.for('Symbol.dispose');

// Keep the property lookup outside the class so bundlers can drop unused tokens.
const sharedSymbol = Symbol.for;

export class InjectionToken<T> {
  declare readonly type: T;
  declare readonly description: string;
  declare readonly [provider]?: { useFactory: () => T };

  constructor(description: string, options?: { factory: () => T }) {
    this.description = description;
    if (options) this[provider] = { useFactory: options.factory };
  }

  static shared = sharedSymbol as <T>(id: string) => symbol & { readonly type: T };

  toString() {
    return this.description;
  }
}
