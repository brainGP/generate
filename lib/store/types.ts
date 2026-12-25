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
};
export type CardRow = Pick<StoredLesson, "id" | "title" | "meta" | "width" | "height" | "preview" | "createdAt">;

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
  /** Adds one to a daily counter and returns the new value. */
  hit(key: string, day: string): Promise<number>;
}
