import { Binary, MongoClient, type Collection, type Db } from "mongodb";
import type { CardRow, Decision, Store, StoredLesson } from "./types";

type LessonDoc = Omit<StoredLesson, "id"> & { _id: string };
type ImageDoc = { _id: string; data: Binary; expiresAt?: Date | null };
type DrawingDoc = { _id: string; lessonId: string; data: Binary; at: number; expiresAt?: Date | null };
type CodeDoc = { _id: string; ownerId: string; createdAt: Date };
type DecisionDoc = Decision & { expires: Date };
type ReportDoc = { _id: string; lessonId: string; at: Date };
type UsageDoc = { _id: string; count: number; expires: Date };

const CARD = { title: 1, meta: 1, width: 1, height: 1, preview: 1, createdAt: 1, expiresAt: 1, example: 1 } as const;
const toCard = ({ _id, ...d }: Pick<LessonDoc, "_id" | "title" | "meta" | "width" | "height" | "preview" | "createdAt" | "expiresAt" | "example">): CardRow => ({ id: _id, ...d });

export class MongoStore implements Store {
  private constructor(
    private db: Db,
    private lessons: Collection<LessonDoc>, private images: Collection<ImageDoc>,
    private reports: Collection<ReportDoc>, private usage: Collection<UsageDoc>,
    private drawings: Collection<DrawingDoc>, private codes: Collection<CodeDoc>, private decided: Collection<DecisionDoc>,
  ) {}

  static async open(url: string): Promise<{ store: MongoStore; client: MongoClient }> {
    const client = new MongoClient(url, { maxPoolSize: 5, maxIdleTimeMS: 10_000, serverSelectionTimeoutMS: 8_000, appName: "contour" });
    await client.connect();
    // Use the database named in the address; otherwise keep everything in one called "contour".
    const named = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^/?]+)/.exec(url)?.[1];
    const db = client.db(process.env.MONGODB_DB || (named ? decodeURIComponent(named) : "contour"));
    const s = new MongoStore(db, db.collection("contour_lessons"), db.collection("contour_images"), db.collection("contour_reports"), db.collection("contour_usage"),
      db.collection("contour_drawings"), db.collection("contour_codes"), db.collection("contour_decisions"));
    await Promise.all([
      s.lessons.createIndex({ ownerId: 1, createdAt: -1 }),
      s.lessons.createIndex({ publishedAt: -1 }),
      s.reports.createIndex({ lessonId: 1 }),
      s.usage.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      s.drawings.createIndex({ lessonId: 1 }),
      s.codes.createIndex({ ownerId: 1 }),
      s.decided.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      s.decided.createIndex({ at: -1 }),
      // The database deletes these by itself once the date has passed. Null and missing dates are left alone.
      ...[s.lessons, s.images, s.drawings].map((c) => (c as unknown as Collection).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })),
    ]);
    return { store: s, client };
  }

  async insert({ id, ...l }: StoredLesson, image: Buffer) {
    // Image first: a lesson must never exist without its picture.
    await this.images.insertOne({ _id: id, data: new Binary(image), expiresAt: l.expiresAt ?? null });
    try { await this.lessons.insertOne({ _id: id, ...l }); } catch (e) { await this.images.deleteOne({ _id: id }); throw e; }
  }
  async find(id: string) {
    const d = await this.lessons.findOne({ _id: id });
    // Deletion runs about once a minute, so a lesson can be a little past its date.
    if (!d || (d.expiresAt && +d.expiresAt < Date.now())) return null;
    const { _id, ...l } = d;
    return { id: _id, ...l };
  }
  async image(id: string) { const d = await this.images.findOne({ _id: id }); return d ? Buffer.from(d.data.buffer) : null; }
  async listOwn(owner: string, limit: number) { return (await this.lessons.find({ ownerId: owner }).project<LessonDoc>(CARD).sort({ createdAt: -1 }).limit(limit).toArray()).map(toCard); }
  async listPublic(limit: number) { return (await this.lessons.find({ publishedAt: { $type: "date" }, blocked: false }).project<LessonDoc>(CARD).sort({ publishedAt: -1 }).limit(limit).toArray()).map(toCard); }
  countOwn(owner: string) { return this.lessons.countDocuments({ ownerId: owner }); }
  async setPublic(id: string, owner: string, at: Date | null) { return (await this.lessons.updateOne({ _id: id, ownerId: owner, blocked: false }, { $set: { publishedAt: at, waiting: false } })).matchedCount > 0; }
  async remove(id: string, owner: string) {
    if (!(await this.lessons.deleteOne({ _id: id, ownerId: owner })).deletedCount) return false;
    await Promise.all([this.images.deleteOne({ _id: id }), this.reports.deleteMany({ lessonId: id }), this.drawings.deleteMany({ lessonId: id })]);
    return true;
  }
  async setWaiting(id: string, owner: string, on: boolean) { return (await this.lessons.updateOne({ _id: id, ownerId: owner, blocked: false }, { $set: { waiting: on, publishedAt: null } })).matchedCount > 0; }
  async listWaiting(limit: number) {
    const counts = new Map((await this.reports.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$lessonId", n: { $sum: 1 } } }, { $limit: 500 }]).toArray()).map((r) => [r._id, r.n]));
    const rows = await this.lessons.find({ blocked: false, $or: [{ waiting: true }, { publishedAt: { $type: "date" }, _id: { $in: [...counts.keys()] } }] }).project<LessonDoc>(CARD).sort({ createdAt: 1 }).limit(limit).toArray();
    return rows.map((r) => ({ ...toCard(r), reports: counts.get(r._id) ?? 0 }));
  }
  async hold(id: string) { await this.lessons.updateOne({ _id: id, publishedAt: { $type: "date" } }, { $set: { waiting: true, publishedAt: null } }); }
  async approve(id: string) {
    const l = await this.lessons.findOne({ _id: id, blocked: false, $or: [{ waiting: true }, { publishedAt: { $type: "date" } }] });
    if (!l) return false;
    await this.reports.deleteMany({ lessonId: id });
    return (await this.lessons.updateOne({ _id: id, blocked: false, $or: [{ waiting: true }, { publishedAt: { $type: "date" } }] }, { $set: { waiting: false, publishedAt: l.publishedAt ?? new Date() } })).matchedCount > 0;
  }
  async report(id: string, reporter: string) {
    await this.reports.updateOne({ _id: `${id}:${reporter}` }, { $setOnInsert: { lessonId: id, at: new Date() } }, { upsert: true });
    return this.reports.countDocuments({ lessonId: id });
  }
  async block(id: string) { await this.lessons.updateOne({ _id: id }, { $set: { blocked: true, waiting: false, publishedAt: null } }); }
  async requeue(id: string) { return (await this.lessons.updateOne({ _id: id, $or: [{ blocked: true }, { publishedAt: { $type: "date" } }] }, { $set: { blocked: false, waiting: true, publishedAt: null } })).matchedCount > 0; }
  async logDecision(d: Decision) { await this.decided.insertOne({ ...d, expires: new Date(+d.at + 365 * 86_400_000) }); }
  async decisions(limit: number) {
    return this.decided.aggregate<Decision>([
      { $sort: { at: -1 } }, { $limit: limit * 4 }, { $group: { _id: "$lessonId", lessonId: { $first: "$lessonId" }, by: { $first: "$by" }, approved: { $first: "$approved" }, at: { $first: "$at" } } },
      { $sort: { at: -1 } }, { $limit: limit }, { $project: { _id: 0 } },
    ]).toArray();
  }

  async expire(id: string, at: Date | null) {
    // The lesson last: it must never outlive its picture.
    await Promise.all([this.images.updateOne({ _id: id }, { $set: { expiresAt: at } }), this.drawings.updateMany({ lessonId: id }, { $set: { expiresAt: at } })]);
    await this.lessons.updateOne({ _id: id }, { $set: { expiresAt: at } });
  }
  async expireOwn(owner: string, at: Date | null) {
    const ids = (await this.lessons.find({ ownerId: owner, waiting: false, publishedAt: null }).project<{ _id: string }>({ _id: 1 }).toArray()).map((d) => d._id), set = { $set: { expiresAt: at } };
    if (!ids.length) return;
    await Promise.all([this.images.updateMany({ _id: { $in: ids } }, set), this.drawings.updateMany({ lessonId: { $in: ids } }, set)]);
    await this.lessons.updateMany({ _id: { $in: ids } }, set);
  }
  async adopt(from: string, to: string) { await this.lessons.updateMany({ ownerId: from }, { $set: { ownerId: to } }); }

  async saveCode(hash: string, owner: string) { await this.codes.insertOne({ _id: hash, ownerId: owner, createdAt: new Date() }); }
  async codeOwner(hash: string) { return (await this.codes.findOne({ _id: hash }))?.ownerId ?? null; }
  async hasCode(owner: string) { return (await this.codes.countDocuments({ ownerId: owner }, { limit: 1 })) > 0; }
  async dropCodes(owner: string) { await this.codes.deleteMany({ ownerId: owner }); }

  async putDrawing(lessonId: string, method: string, data: Buffer, at: number) {
    const l = await this.lessons.findOne({ _id: lessonId }, { projection: { expiresAt: 1 } });
    if (!l) return false;
    try {
      await this.drawings.updateOne({ _id: `${lessonId}:${method}`, at: { $lt: at } }, { $set: { lessonId, data: new Binary(data), at, expiresAt: l.expiresAt ?? null } }, { upsert: true });
      return true;
    } catch (e) {
      // The upsert collides when a newer drawing is stored already.
      if ((e as { code?: number }).code === 11000) return false;
      throw e;
    }
  }
  async drawing(lessonId: string, method: string) { const d = await this.drawings.findOne({ _id: `${lessonId}:${method}` }); return d ? { data: Buffer.from(d.data.buffer), at: d.at } : null; }

  async ping() { await this.db.command({ ping: 1 }); }

  async hit(key: string, day: string) {
    const d = await this.usage.findOneAndUpdate(
      { _id: `${day}:${key}` }, { $inc: { count: 1 }, $setOnInsert: { expires: new Date(Date.now() + 2 * 86_400_000) } }, { upsert: true, returnDocument: "after" },
    );
    return d?.count ?? 1;
  }
}
