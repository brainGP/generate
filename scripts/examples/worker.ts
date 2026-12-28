// Renders one scene per message, so several pictures are made at once.
import { parentPort } from "node:worker_threads";
import { render, scene } from "./render";

parentPort!.on("message", ({ n, w, h, aa }: { n: number; w: number; h: number; aa: number }) => {
  const s = scene(n, w, h), px = render(s, 0, s.h, aa);
  parentPort!.postMessage({ n, px }, [px.buffer as ArrayBuffer]);
});
