// Operator tool: `npm run moderate -- list` or `npm run moderate -- hide <lesson id>`. Needs MONGODB_URI or DATABASE_URL.
import { MongoClient } from "mongodb";
import { mongoUrl } from "../lib/store/url";

const [cmd, id] = process.argv.slice(2), url = mongoUrl();
if (!url || !["list", "hide"].includes(cmd)) { console.error("Usage: MONGODB_URI=... npm run moderate -- list | hide <lesson id>"); process.exit(1); }
const client = await new MongoClient(url).connect(), named = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^/?]+)/.exec(url)?.[1];
const lessons = client.db(process.env.MONGODB_DB || named || "contour").collection<{ _id: string }>("contour_lessons");
if (cmd === "hide") {
  const r = await lessons.updateOne({ _id: id }, { $set: { blocked: true, publishedAt: null } });
  console.log(r.matchedCount ? "Hidden from the gallery." : "No such lesson.");
} else {
  console.table(await lessons.aggregate([
    { $match: { $or: [{ publishedAt: { $type: "date" } }, { blocked: true }] } }, { $sort: { publishedAt: -1 } }, { $limit: 100 },
    { $lookup: { from: "contour_reports", localField: "_id", foreignField: "lessonId", as: "r" } },
    { $project: { publishedAt: 1, blocked: 1, reports: { $size: "$r" } } },
  ]).toArray());
}
await client.close();
