import type { Lesson, Stroke } from "@/lib/engine/types";

export type StoredLesson = {
  id: string;
  /** Anonymous owner: a random id kept in an http-only cookie. */
  ownerId: string;
  title: string;
  meta: string;
  width: number;
  height: number;
  lesson: Lesson;
  /** A light subset of the strokes for gallery tiles. */
  preview: Stroke[];
  /** Whether the automatic check allows this picture in the public gallery. */
  shareable: boolean;
  shareNote: string | null;
  /** Shared by its owner but not yet approved by the operator. */
  waiting: boolean;
  publishedAt: Date | null;
  /** Hidden by reports or by the operator; the owner cannot share it again. */
  blocked: boolean;
  createdAt: Date;
  /** When a private lesson is deleted. Null or missing while it is shared, or when lessons are kept forever. */
  expiresAt?: Date | null;
  /** One of Contour's own example lessons, added by `npm run examples`. Always shown as an example. */
  example?: boolean;
};
/** What a reviewer decided, kept so that several people can work together and undo mistakes. */
export type Decision = { lessonId: string; by: string; approved: boolean; at: Date };
export type CardRow = Pick<StoredLesson, "id" | "title" | "meta" | "width" | "height" | "preview" | "createdAt" | "expiresAt" | "example">;

export interface Store {
  insert(l: StoredLesson, image: Buffer): Promise<void>;
  find(id: string): Promise<StoredLesson | null>;
  image(id: string): Promise<Buffer | null>;
  listOwn(owner: string, limit: number): Promise<CardRow[]>;
  listPublic(limit: number): Promise<CardRow[]>;
  countOwn(owner: string): Promise<number>;
  /** Only changes lessons that belong to `owner` and are not blocked. */
  setPublic(id: string, owner: string, at: Date | null): Promise<boolean>;
  remove(id: string, owner: string): Promise<boolean>;
  setWaiting(id: string, owner: string, on: boolean): Promise<boolean>;
  /** Takes a public lesson back to waiting. */
  hold(id: string): Promise<void>;
  /** Waiting for approval, or public and reported. */
  listWaiting(limit: number): Promise<(CardRow & { reports: number })[]>;
  /** Publishes a waiting lesson, or clears the reports on a public one. */
  approve(id: string): Promise<boolean>;
  /** Adds one report per reporter and returns how many there are. */
  report(id: string, reporter: string): Promise<number>;
  block(id: string): Promise<void>;
  /** Puts a decided lesson back in the queue. */
  requeue(id: string): Promise<boolean>;
  logDecision(d: Decision): Promise<void>;
  /** The latest decision for each lesson, newest first. */
  decisions(limit: number): Promise<Decision[]>;

  /** Sets or clears the day a lesson is deleted, together with its picture and drawings. */
  expire(id: string, at: Date | null): Promise<void>;
  /** The same for every private lesson of one owner. */
  expireOwn(owner: string, at: Date | null): Promise<void>;
  /** Moves all lessons from one owner to another. */
  adopt(from: string, to: string): Promise<void>;

  /** Private codes are only ever stored as hashes. */
  saveCode(hash: string, owner: string): Promise<void>;
  codeOwner(hash: string): Promise<string | null>;
  hasCode(owner: string): Promise<boolean>;
  dropCodes(owner: string): Promise<void>;

  /** Keeps a drawing unless a newer one is already stored. */
  putDrawing(lessonId: string, method: string, data: Buffer, at: number): Promise<boolean>;
  drawing(lessonId: string, method: string): Promise<{ data: Buffer; at: number } | null>;

  /** Adds one to a daily counter and returns the new value. */
  hit(key: string, day: string): Promise<number>;

  /** Throws when the store cannot be reached. Used by the health check. */
  ping(): Promise<void>;
}
