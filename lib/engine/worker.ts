import { buildGeometry, type Hints } from "./build";

export type PreviewRequest = { id: number; w: number; h: number; rgba: Uint8ClampedArray; hints: Hints };

self.onmessage = (e: MessageEvent<PreviewRequest>) => {
  const { id, w, h, rgba, hints } = e.data, rgb = new Uint8Array(w * h * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4) { rgb[j++] = rgba[i]; rgb[j++] = rgba[i + 1]; rgb[j++] = rgba[i + 2]; }
  self.postMessage({ id, geometry: buildGeometry({ w, h, rgb }, hints) });
};
