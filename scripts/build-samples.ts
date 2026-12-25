// Builds data/samples/*.json: engine geometry for each still life plus hand-written coaching.
import { writeFile } from "node:fs/promises";
import sharp from "sharp";
import { buildGeometry, WORK_EDGE } from "../lib/engine/build";
import type { Coaching, Lesson, StepId } from "../lib/engine/types";

type Copy = Record<StepId, [title: string, instruction: string, tip: string]>;
const samples: Record<string, { title: string; difficulty: Coaching["difficulty"]; minutes: number; copy: Copy }> = {
  kettle: {
    title: "Kettle", difficulty: "Medium", minutes: 25,
    copy: {
      frame: ["Box the kettle", "Draw a light box around the whole kettle, handle and spout included. It is almost exactly square. Add both centre lines.", "People forget the spout and make the box too narrow. Measure to the tip."],
      shapes: ["Block in body and spout", "Draw the body as a shape with a wide base and narrow shoulders. Add the spout as one slanted bar and the handle as a tent of straight lines.", "The body fills only the lower two thirds. Leave room for the handle above it."],
      outline: ["Round it off", "Start at the left shoulder and run down the long side to the base. Then curve up the right side into the spout, and finish with the handle.", "The side is almost straight. The curve is all at the shoulder and the foot."],
      forms: ["Set the lid and handle", "Draw the lid as a flat ellipse, then the round knob above it. Mark where the dark grip meets the metal arms.", "Keep the ellipse level. If one end tips down, the kettle looks as if it is falling."],
      details: ["Pick out the small edges", "Add the hinges at the shoulders, the rim of the lid and the line along the foot.", "These are thin parts. Draw them with one stroke, not several."],
      shade: ["Shade the right side", "The light comes from the upper left. Hatch down the right of the body and under the spout.", "Follow the edge of the shadow first, then fill it. It curves with the body."],
      accents: ["Darken grip and knob", "Cross-hatch the black grip and knob. Leave a thin light strip on top of the grip.", "Do not let the body get this dark. The contrast is what makes the enamel shine."],
    },
  },
  pear: {
    title: "Pear", difficulty: "Easy", minutes: 10,
    copy: {
      frame: ["Box the pear", "Draw a tall box, about two thirds as wide as it is high. The leaf reaches the right edge, so the pear itself sits left of the centre line.", "Include the stem and leaf before you measure."],
      shapes: ["Two circles, straight sides", "Think of a large circle below and a small one above. Join them with straight lines, and add the leaf as a flat diamond.", "The big circle takes up more than half of the height. Make it larger than feels right."],
      outline: ["Draw one slow curve", "Start beside the stem and go down the left side in one line. The left bulges sooner than the right.", "A pear is never symmetrical. Compare the two sides before you close the shape."],
      forms: ["Check the shape", "There are no edges inside a pear. Use this step to clean up the outline and separate the leaf from the stem.", "Resist drawing the edge of the shadow as a line."],
      details: ["Finish stem and leaf", "Thicken the end of the stem and sharpen both tips of the leaf.", "Keep the stem slightly bent. A straight one looks stuck on."],
      shade: ["Curve the shadow round", "Light comes from the upper left. Hatch the right side and let the shadow swing under the belly.", "The inner edge of the shadow is a curve like the outline, not a straight cut."],
      accents: ["Ground it", "Cross-hatch the lowest part of the belly, where it turns away from the light.", "Leave a sliver lighter at the very edge. Reflected light makes it round."],
    },
  },
  mug: {
    title: "Mug", difficulty: "Easy", minutes: 15,
    copy: {
      frame: ["Box the mug", "Draw a box a little wider than it is tall. The handle takes up the right quarter.", "Measure the cup without the handle too. On its own it is taller than it is wide."],
      shapes: ["Start with a block", "Draw the cup as a plain block with cut corners. Add the handle as a bent strip with a gap inside.", "The gap in the handle is a shape too. Draw it, do not leave it to chance."],
      outline: ["Curve top and bottom", "Turn the top into a wide ellipse and give the base the same bend, only a bit rounder. Then draw the handle.", "The bottom curve is always rounder than the top one, because you look down on it more."],
      forms: ["Open the rim", "Draw a second ellipse just inside the first for the thickness of the rim. Then draw the line of the blue band, following the curve of the base.", "Ellipses have no corners. Turn the ends, do not pinch them."],
      details: ["Join the handle", "Mark where the handle grows out of the cup at top and bottom.", "The handle has thickness. Show both its edges."],
      shade: ["Shade inside and out", "Hatch the right side of the cup and the left side of the inside. They are opposite because the inside curves the other way.", "Keep the hatching light on the white part. White in shadow is still white."],
      accents: ["Weigh down the band", "Cross-hatch the blue band. It is the darkest part and holds the mug on the table.", "Fade it a little on the left, where the light hits."],
    },
  },
  lamp: {
    title: "Desk lamp", difficulty: "Medium", minutes: 20,
    copy: {
      frame: ["Box the reach", "Draw the box from the edge of the foot to the tip of the shade. It is slightly wider than it is tall, and most of it is empty.", "Empty space is the hard part here. Trust the box."],
      shapes: ["Find the joints", "Place three points first: the base of the arm, the elbow and the neck. Join them with straight lines, then add the shade as a triangle with its tip cut off.", "Get the elbow in the right place and the rest follows."],
      outline: ["Draw arms and shade", "Give the arms their thickness with two parallel lines. Then draw the shade, starting with its long lower edge.", "Draw the far line of each arm in one stroke from joint to joint."],
      forms: ["Give the foot its height", "Draw the front edge of the foot as a second curve below the first.", "Both curves of the foot have the same bend."],
      details: ["Add the joints", "Draw the round joints and the small cap behind the shade.", "The joints are wider than the arm. That is what makes it look able to move."],
      shade: ["Shade the thin parts", "Hatch the underside of the arms and the right of the foot. The shade stays white.", "On thin shapes, two or three strokes are enough."],
      accents: ["Leave it light", "The lamp is pale all over, so there is no real dark on it. Strengthen the lines on the lower side of the arms instead.", "Darken the paper around the lamp if you want it to glow."],
    },
  },
  chair: {
    title: "Chair", difficulty: "Hard", minutes: 40,
    copy: {
      frame: ["Box the chair", "Draw a tall box, about seven tenths as wide as it is high. The seat lies just above the middle.", "Mark the height of the seat on both sides of the box before anything else."],
      shapes: ["Draw the gaps", "Block in the back, the seat and the legs with straight lines. Then check the open shapes between the legs.", "Draw the gaps, not the legs. They are easier to judge."],
      outline: ["Give the wood thickness", "Turn each leg into two lines that come closer together at the foot. The back posts lean away as they rise.", "All four feet do not sit on one level line. The nearest is the lowest."],
      forms: ["Separate the parts", "Draw where the seat meets the posts and where the back rest slots between them.", "Decide which part is in front at every crossing, and stop the other line there."],
      details: ["Place the rungs", "Add the rungs, the front edge of the seat and its slight curve.", "The rungs run parallel to the seat edges above them."],
      shade: ["Shade the planes", "Hatch the front edge of the seat, the back rest and the right side of each leg.", "Give each plane one direction of strokes. It keeps the wood looking flat."],
      accents: ["Darken under the seat", "Cross-hatch the back rest and the places where the legs meet the seat.", "Small darks at the joints hold the chair together."],
    },
  },
  camera: {
    title: "Camera", difficulty: "Hard", minutes: 45,
    copy: {
      frame: ["Box the body", "Draw a wide box, about seven tenths as tall as it is wide. The lens sits right of the centre line.", "The bottom edge rises to the right. Note the slope now."],
      shapes: ["Big block, big circle", "Draw the body as one block and the raised viewfinder as a small one on top. Add a circle for the lens that reaches past the lower edge.", "The lens is nearly as tall as the body. Most people make it too small."],
      outline: ["Follow the outer edge", "Go round the camera once: dials, viewfinder, rounded corners, then along the sloping base.", "Pause at each dial. The heights are all different."],
      forms: ["Stack the rings", "Draw the lens as rings that shift to the right as they come forward. Then draw the lines between the metal and the black leather.", "The rings do not share a centre. That shift is what gives the lens depth."],
      details: ["Add the small parts", "Draw the viewfinder window, the shutter button and the thin edges of the rings.", "Place each part by asking what lies directly below it."],
      shade: ["Fill the dark leather", "Hatch the body and the lens barrel evenly. Leave the metal as bare paper.", "Keep one direction across the whole body, even behind the lens."],
      accents: ["Sink the glass", "Cross-hatch the leather and the glass in the centre of the lens.", "Leave one small highlight in the glass, or it will look like a hole."],
    },
  },
};

for (const [id, s] of Object.entries(samples)) {
  const { data, info } = await sharp(`public/samples/${id}.webp`).resize(WORK_EDGE, WORK_EDGE, { fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = await sharp(`data/samples/${id}.mask.png`).resize(info.width, info.height, { fit: "fill" }).greyscale().raw().toBuffer();
  const geometry = buildGeometry({ w: info.width, h: info.height, rgb: data }, { mask: Uint8Array.from(m, (v) => (v > 127 ? 1 : 0)) });
  const steps = Object.fromEntries(Object.entries(s.copy).map(([k, [title, instruction, tip]]) => [k, { title, instruction, tip }])) as Coaching["steps"];
  const lesson: Lesson = { geometry, coaching: { title: s.title, difficulty: s.difficulty, minutes: s.minutes, steps } };
  await writeFile(`data/samples/${id}.json`, JSON.stringify(lesson));
  console.log(id, geometry.box, Object.entries(geometry.strokes).map(([k, v]) => `${k}:${v.length}`).join(" "));
}
