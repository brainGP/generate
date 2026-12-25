import "server-only";
import path from "node:path";
import type { Store } from "./types";
import { mongoUrl } from "./url";

const held = globalThis as unknown as { __contourStore?: Promise<Store | null> };

async function open(): Promise<Store | null> {
  const url = mongoUrl();
  if (url) {
    const [{ MongoStore }, { attachDatabasePool }] = await Promise.all([import("./mongo"), import("@vercel/functions")]);
    const { store, client } = await MongoStore.open(url);
    attachDatabasePool(client);
    return store;
  }
  // Vercel's disk is temporary, so without a database a lesson lives only in the visitor's tab.
  if (process.env.VERCEL) return null;
  const { FileStore } = await import("./files");
  return FileStore.open(path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "lessons"));
}

/** MongoDB when an address is set, a local folder in development, null on Vercel without a database. */
export function getStore(): Promise<Store | null> {
  return (held.__contourStore ??= open().catch((e) => { held.__contourStore = undefined; throw e; }));
}
