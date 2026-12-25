import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CardRow, Store, StoredLesson } from "./types";

const toCard = ({ id, title, meta, width, height, preview, createdAt }: StoredLesson): CardRow => ({ id, title, meta, width, height, preview, createdAt });

/** Keeps everything in a local folder so the project runs without a database. For development only. */
export class FileStore implements Store {
  private all = new Map<string, StoredLesson>();
  private reports = new Map<string, Set<string>>();
  private usage = new Map<string, number>();
  private constructor(private dir: string) {}

  static async open(dir: string) {
    await mkdir(/* turbopackIgnore: true */ dir, { recursive: true });
    const s = new FileStore(dir);
    for (const f of await readdir(/* turbopackIgnore: true */ dir)) if (f.endsWith(".json")) {
      const l = JSON.parse(await readFile(path.join(/* turbopackIgnore: true */ dir, f), "utf8")) as StoredLesson;
      s.all.set(l.id, { ...l, createdAt: new Date(l.createdAt), publishedAt: l.publishedAt ? new Date(l.publishedAt) : null });
    }
    return s;
  }
  private file(id: string, ext: string) { return path.join(/* turbopackIgnore: true */ this.dir, `${id}.${ext}`); }
  private async write(l: StoredLesson) { const f = this.file(l.id, "json"); await writeFile(`${f}.tmp`, JSON.stringify(l)); await rename(`${f}.tmp`, f); this.all.set(l.id, l); }

  async insert(l: StoredLesson, image: Buffer) { await writeFile(this.file(l.id, "jpg"), image); await this.write(l); }
  async find(id: string) { return this.all.get(id) ?? null; }
  async image(id: string) { return this.all.has(id) ? readFile(this.file(id, "jpg")) : null; }
  async listOwn(owner: string, limit: number) { return [...this.all.values()].filter((l) => l.ownerId === owner).sort((a, b) => +b.createdAt - +a.createdAt).slice(0, limit).map(toCard); }
  async listPublic(limit: number) { return [...this.all.values()].filter((l) => l.publishedAt && !l.blocked).sort((a, b) => +b.publishedAt! - +a.publishedAt!).slice(0, limit).map(toCard); }
  async countOwn(owner: string) { return [...this.all.values()].filter((l) => l.ownerId === owner).length; }
  async setPublic(id: string, owner: string, at: Date | null) {
    const l = this.all.get(id);
    if (!l || l.ownerId !== owner || l.blocked) return false;
    await this.write({ ...l, waiting: false, publishedAt: at });
    return true;
  }
  async remove(id: string, owner: string) {
    if (this.all.get(id)?.ownerId !== owner) return false;
    this.all.delete(id); this.reports.delete(id);
    await Promise.all(["json", "jpg"].map((x) => rm(this.file(id, x), { force: true })));
    return true;
  }
  async listWaiting(limit: number) { return [...this.all.values()].filter((l) => !l.blocked && (l.waiting || (l.publishedAt && this.reports.has(l.id)))).slice(0, limit).map((l) => ({ ...toCard(l), reports: this.reports.get(l.id)?.size ?? 0 })); }
  async setWaiting(id: string, owner: string, on: boolean) {
    const l = this.all.get(id);
    if (!l || l.ownerId !== owner || l.blocked) return false;
    await this.write({ ...l, waiting: on, publishedAt: null });
    return true;
  }
  async hold(id: string) { const l = this.all.get(id); if (l?.publishedAt) await this.write({ ...l, waiting: true, publishedAt: null }); }
  async approve(id: string) { const l = this.all.get(id); if (!l || l.blocked || !(l.waiting || l.publishedAt)) return false; this.reports.delete(id); await this.write({ ...l, waiting: false, publishedAt: l.publishedAt ?? new Date() }); return true; }
  async report(id: string, reporter: string) { const r = this.reports.get(id) ?? new Set(); r.add(reporter); this.reports.set(id, r); return r.size; }
  async block(id: string) { const l = this.all.get(id); if (l) await this.write({ ...l, blocked: true, waiting: false, publishedAt: null }); }
  async hit(key: string, day: string) { const k = `${day}:${key}`, n = (this.usage.get(k) ?? 0) + 1; this.usage.set(k, n); return n; }
}
