import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CardRow, Decision, Store, StoredLesson } from "./types";

const toCard = ({ id, title, meta, width, height, preview, createdAt, expiresAt, example }: StoredLesson): CardRow => ({ id, title, meta, width, height, preview, createdAt, expiresAt, example });

/** Keeps everything in a local folder so the project runs without a database. For development only: dates are stored, but nothing is ever deleted by itself. */
export class FileStore implements Store {
  private all = new Map<string, StoredLesson>();
  private reports = new Map<string, Set<string>>();
  private usage = new Map<string, number>();
  private notes: { codes: Record<string, string>; decisions: Decision[] } = { codes: {}, decisions: [] };
  private constructor(private dir: string) {}

  static async open(dir: string) {
    await mkdir(/* turbopackIgnore: true */ dir, { recursive: true });
    const s = new FileStore(dir);
    for (const f of await readdir(/* turbopackIgnore: true */ dir)) if (f.endsWith(".json")) {
      const l = JSON.parse(await readFile(path.join(/* turbopackIgnore: true */ dir, f), "utf8")) as StoredLesson;
      s.all.set(l.id, { ...l, createdAt: new Date(l.createdAt), publishedAt: l.publishedAt ? new Date(l.publishedAt) : null, expiresAt: l.expiresAt ? new Date(l.expiresAt) : null });
    }
    try { const n = JSON.parse(await readFile(path.join(/* turbopackIgnore: true */ dir, "notes.data"), "utf8")); s.notes = { codes: n.codes, decisions: n.decisions.map((d: Decision) => ({ ...d, at: new Date(d.at) })) }; } catch { /* first run */ }
    return s;
  }
  private keep() { return writeFile(path.join(/* turbopackIgnore: true */ this.dir, "notes.data"), JSON.stringify(this.notes)); }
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
    await Promise.all(["json", "jpg", "lines.draw", "grid.draw", "tone.draw"].map((x) => rm(this.file(id, x), { force: true })));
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
  async requeue(id: string) { const l = this.all.get(id); if (!l || !(l.blocked || l.publishedAt)) return false; await this.write({ ...l, blocked: false, waiting: true, publishedAt: null }); return true; }
  async logDecision(d: Decision) { this.notes.decisions = [d, ...this.notes.decisions].slice(0, 500); await this.keep(); }
  async decisions(limit: number) { return this.notes.decisions.filter((d, i, all) => all.findIndex((o) => o.lessonId === d.lessonId) === i).slice(0, limit); }
  async expire(id: string, at: Date | null) { const l = this.all.get(id); if (l) await this.write({ ...l, expiresAt: at }); }
  async expireOwn(owner: string, at: Date | null) { for (const l of [...this.all.values()]) if (l.ownerId === owner && !l.waiting && !l.publishedAt) await this.expire(l.id, at); }
  async adopt(from: string, to: string) { for (const l of [...this.all.values()]) if (l.ownerId === from) await this.write({ ...l, ownerId: to }); }
  async saveCode(hash: string, owner: string) { this.notes.codes[hash] = owner; await this.keep(); }
  async codeOwner(hash: string) { return Object.hasOwn(this.notes.codes, hash) ? this.notes.codes[hash] : null; }
  async hasCode(owner: string) { return Object.values(this.notes.codes).includes(owner); }
  async dropCodes(owner: string) { this.notes.codes = Object.fromEntries(Object.entries(this.notes.codes).filter(([, o]) => o !== owner)); await this.keep(); }
  async putDrawing(lessonId: string, method: string, data: Buffer, at: number) {
    if (!this.all.has(lessonId) || ((await this.drawing(lessonId, method))?.at ?? 0) >= at) return false;
    await writeFile(this.file(lessonId, `${method}.draw`), JSON.stringify({ at, data: data.toString("base64") }));
    return true;
  }
  async drawing(lessonId: string, method: string) {
    try { const d = JSON.parse(await readFile(this.file(lessonId, `${method}.draw`), "utf8")); return { data: Buffer.from(d.data, "base64"), at: d.at as number }; } catch { return null; }
  }
  async ping() { await readdir(/* turbopackIgnore: true */ this.dir); }
  async hit(key: string, day: string) { const k = `${day}:${key}`, n = (this.usage.get(k) ?? 0) + 1; this.usage.set(k, n); return n; }
}
