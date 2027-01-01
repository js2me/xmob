import { TraceMap, originalPositionFor } from '@jridgewell/trace-mapping';

export type SourceResource = { url: string };

export function findSourceResource<T extends SourceResource>(url: string, resources: T[]) {
  let expected: URL;
  try {
    expected = new URL(url);
  } catch {
    return resources.find((resource) => resource.url === url);
  }
  const exact = resources.find((resource) => {
    try {
      return new URL(resource.url).href === expected.href;
    } catch {
      return false;
    }
  });
  if (exact) return exact;
  return resources.find((resource) => {
    try {
      const actual = new URL(resource.url);
      return actual.origin === expected.origin && actual.pathname === expected.pathname;
    } catch {
      return false;
    }
  });
}

export type SourceFrame = { name: string; url: string; line: number; column: number };

export function sourceFrames(stack: string): SourceFrame[] {
  return stack.split('\n').flatMap((line) => {
    const chrome = line.match(/^\s*at (?:(.*?) \()?(.+):(\d+):(\d+)\)?$/);
    const firefox = line.match(/^(.*?)@(.+):(\d+):(\d+)$/);
    const match = chrome ?? firefox;
    if (!match) return [];
    return [
      {
        name: match[1] || '(anonymous)',
        url: match[2],
        line: Number(match[3]),
        column: Number(match[4]),
      },
    ];
  });
}

export type Script = SourceResource & {
  getContent(callback: (content: string, encoding: string) => void): void;
};

export function internal(frame: SourceFrame) {
  return /^(<anonymous>|chrome-extension:|chrome:|node:)|\/(node_modules|packages\/(?:core|react|solid|vue)\/|@xmob\/)/.test(
    frame.url,
  );
}

export function location(frame: SourceFrame, full = false) {
  const file = frame.url.split(/[?#]/)[0].split('/').pop();
  return (full ? frame.url : file || frame.url) + ':' + frame.line + ':' + frame.column;
}

function decode(text: string) {
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function content(script: Script) {
  return new Promise<string>((resolve, reject) => {
    script.getContent((text, encoding) => {
      try {
        if (!text) throw new Error('Chrome could not read this script source.');
        resolve(encoding === 'base64' ? decode(text) : text);
      } catch (error) {
        reject(error);
      }
    });
  });
}

// Only use content Chrome has already collected. Never fetch page-supplied URLs.
async function sourceMap(script: Script, resources: Script[]) {
  const source = await content(script);
  const ref = source.slice(-8_000_000).match(/\/\/[#@]\s*sourceMappingURL=(\S+)\s*$/)?.[1];
  if (!ref) return;
  let text: string;
  let url = script.url;
  if (ref.startsWith('data:')) {
    const split = ref.indexOf(',');
    if (split < 0) return;
    const data = ref.slice(split + 1);
    text = ref.slice(0, split).endsWith(';base64') ? decode(data) : decodeURIComponent(data);
  } else {
    url = new URL(ref, script.url).href;
    const file = resources.find((item) => item.url === url);
    if (!file) return;
    text = await content(file);
  }
  if (text.length > 8_000_000) return;
  return new TraceMap(text, url);
}

export async function mapFrames(frames: SourceFrame[], resources: Script[]) {
  const maps = new Map<string, Promise<TraceMap | undefined>>();
  return Promise.all(
    frames.map(async (frame) => {
      try {
        const script = resources.find((item) => item.url === frame.url);
        if (!script || frame.url.startsWith('chrome-extension:')) return frame;
        if (!maps.has(script.url)) maps.set(script.url, sourceMap(script, resources));
        const map = await maps.get(script.url);
        if (map) {
          const original = originalPositionFor(map, {
            line: frame.line,
            column: Math.max(0, frame.column - 1),
          });
          if (original.source && original.line != null && original.column != null)
            return {
              url: original.source,
              line: original.line,
              column: original.column + 1,
              name: original.name || frame.name,
            };
        }
      } catch {
        // A malformed or unavailable map must not hide the generated frame.
      }
      return frame;
    }),
  );
}
