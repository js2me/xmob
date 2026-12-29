// Keep token declarations independent of the injector and model lifecycle.
export const provider = Symbol.for('@xmob/4/di');

// Use the same key as esbuild's `using` helper in older browsers.
export const dispose: typeof Symbol.dispose =
  Symbol.dispose ?? /* @__PURE__ */ Symbol.for('Symbol.dispose');

type TokenOptions<T> = { factory: () => T };

// Keep the property lookup outside the class so bundlers can drop unused tokens.
const shared = Symbol.for as <T>(id: string) => symbol & { readonly type: T };

export class InjectionToken<T> {
  declare readonly type: T;
  declare readonly description: string;
  declare readonly [provider]?: { useFactory: () => T };

  constructor(description: string, options?: TokenOptions<T>) {
    this.description = description;
    if (options) this[provider] = { useFactory: options.factory };
  }

  static shared = shared;

  toString() {
    return this.description;
  }
}

/** Declare a fresh key without reading the current injection context. */
export const token = /* @__PURE__ */ Object.assign(
  <T>(description: string, options?: TokenOptions<T>) =>
    new InjectionToken(description, options),
  { shared },
);
