/** All geometry lives in "sheet units": the image's long edge is 1000 units. */
export const SHEET = 1000;

/** Flat polyline: [x0, y0, x1, y1, ...] in sheet units. */
export type Stroke = number[];
export type Box = { x: number; y: number; w: number; h: number };

export const STEP_IDS = ["frame", "shapes", "outline", "forms", "details", "shade", "accents"] as const;
export type StepId = (typeof STEP_IDS)[number];

export type Geometry = {
  width: number;
  height: number;
  /** "object" when a single subject was isolated, "scene" when the whole picture is drawn. */
  mode: "object" | "scene";
  box: Box;
  strokes: Record<StepId, Stroke[]>;
  facts: Facts;
};

/** Things measured from the picture that the written coaching refers to. */
export type Facts = {
  /** Where the light comes from, when one side is clearly brighter. */
  light: "left" | "right" | "upper left" | "upper right" | "above" | "below" | null;
  /** Open gaps you can see through, such as a handle or the space between legs. */
  gaps: number;
  /** 0-1, how well the left half mirrors the right. Null for scenes. */
  symmetry: number | null;
  /** Height of the widest part, 0 top to 1 bottom. Null for scenes. */
  widest: number | null;
  /** Where receding straight lines meet, when they agree on a point. */
  vanishing: { x: number; y: number } | null;
};

export const DETAILS = ["simple", "balanced", "fine"] as const;
export type Detail = (typeof DETAILS)[number];

export const SCOPES = ["auto", "subject", "whole"] as const;
export type Scope = (typeof SCOPES)[number];

export type StepCopy = { title: string; instruction: string; tip: string };
export type Coaching = {
  title: string;
  /** The picture has a face large enough to teach. */
  face?: true;
  difficulty: "Easy" | "Medium" | "Hard";
  minutes: number;
  steps: Record<StepId, StepCopy>;
};

export type Lesson = { geometry: Geometry; coaching: Coaching };
