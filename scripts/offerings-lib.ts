/**
 * A8: the curated Offerings, as recipes. `scripts/offerings.mjs` encodes them
 * into `src/ui/offerings.json` (the static list the gallery shows).
 *
 * Each entry is an ordinary recipe built from what ships with the site (the
 * ready-made robots, the example programs, the bundled scenes) or from a
 * checked-in fixture (the A5 line follower's brain). Change a recipe here and
 * re-run the script; tests/unit/offerings.test.ts checks every link decodes.
 */
import { readFileSync } from "node:fs";
import { findExample } from "../src/control/examples";
import { templateSpec } from "../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../src/share/hash";
import { encodeShare, shareProblem, type ClaimedResult, type PolicyIO, type ShareState } from "../src/share/link";
import type { Offering } from "../src/ui/offeringsModel";

/** The A5 policy's fixture folder (protected test data: read only). */
export const LINE_POLICY = "line-follower";
const policyFile = (name: string) => new URL(`../tests/fixtures/policies/${LINE_POLICY}/${name}`, import.meta.url);

/**
 * Where the line follower's brain is published. Until the owner uploads it
 * (A5's owner step), this placeholder keeps the entry a draft: it isn't
 * listed in the gallery. `--policy-ref <hf-user>/<repo> <commit>` sets it.
 */
export const PLACEHOLDER_POLICY_URL = "https://huggingface.co/OWNER/paya-line-rover/resolve/0000000000000000000000000000000000000000/model.safetensors";

function program(id: string) {
  const ex = findExample(id);
  if (!ex) throw new Error(`no example program "${id}"`);
  return { language: "javascript" as const, code: ex.code };
}

/**
 * The maze entry's program (#78). The generic "Avoid obstacles" example
 * never finds the exit here, so this one knows the way: drive ahead until
 * a wall is close, then take the next turn on its list. Spinning on the
 * spot for QUARTER seconds is a quarter turn for the Sensor bot; the
 * program still gets out with QUARTER anywhere from 0.74 to 0.78.
 * tests/unit/offerings.test.ts runs it in the maze and checks it escapes.
 */
export const MAZE_PROGRAM = `// Find the way out of the maze: drive ahead until a wall is close,
// then take the next turn on the list. The list is the way out of
// this maze; change it (and add turns) to solve a different one.
const TURNS = ["left", "left", "right", "right"];
const CLOSE = 0.2;      // metres: this close to a wall, it's time to turn
const QUARTER = 0.76;   // seconds of spinning for a quarter turn
const SPIN = 0.3;       // how fast it spins (wheel speed, -1 to 1)
const SPEED = 0.5;      // how fast it drives (wheel speed, -1 to 1)
// Different robots turn at different speeds, so with another robot
// change QUARTER until its turns are square.
let next = 0;           // which turn on the list comes next
let spinUntil = -1;
let spinLeft = true;

function loop() {
  const d = robot.read("distance"); // metres to what's ahead, or -1 if nothing
  if (robot.time < spinUntil) {
    // Still turning on the spot.
    if (spinLeft) robot.setWheels(-SPIN, SPIN);
    else robot.setWheels(SPIN, -SPIN);
  } else if (d >= 0 && d < CLOSE && next < TURNS.length) {
    // A wall ahead: start the next turn on the list.
    spinLeft = TURNS[next] === "left";
    next = next + 1;
    spinUntil = robot.time + QUARTER;
    robot.setWheels(0, 0);
  } else {
    robot.setWheels(SPEED, SPEED);  // the way ahead is clear
  }
}
`;

type Entry = Omit<Offering, "link"> & { recipe: ShareState };

/** The curated entries, in the order the gallery shows them. */
export function offeringRecipes(policyUrl: string): Entry[] {
  const weights = new Uint8Array(readFileSync(policyFile("model.safetensors")));
  const io = JSON.parse(readFileSync(policyFile("io.json"), "utf8")) as PolicyIO;
  const claim = JSON.parse(readFileSync(policyFile("claim.json"), "utf8")) as ClaimedResult;
  const sensorBot = templateSpec("sensor-bot");
  return [
    {
      id: "line-brain",
      title: "Sensor bot follows the line by itself",
      text: "A small trained brain steers it round the track. Your phone can re-run its laps and check the score.",
      alt: "The Sensor bot on an oval line track.",
      badges: ["drives-itself", "check", "remix"],
      policy: LINE_POLICY,
      draft: policyUrl === PLACEHOLDER_POLICY_URL || undefined,
      recipe: {
        v: 2,
        robot: sensorBot,
        env: "line",
        policy: {
          weights: { sha256: sha256Hex(weights), url: policyUrl, format: "safetensors" },
          robot: hashRobotSpec(sensorBot),
          io,
          license: "MIT",
          deterministic: true,
        },
        result: claim,
      },
    },
    {
      id: "line-program",
      title: "Follow the line with a short program",
      text: "The Sensor bot goes round the track, steered by a few lines of code you can read and change.",
      alt: "The Sensor bot on an oval line track.",
      badges: ["program", "remix"],
      recipe: { v: 2, robot: templateSpec("sensor-bot"), env: "line", program: program("follow") },
    },
    {
      id: "maze",
      title: "Find the way out of a maze",
      text: "Drive the Sensor bot out yourself, or run its program: it follows a list of turns, one at each wall.",
      alt: "The Sensor bot inside a maze of low walls.",
      badges: ["drive", "program"],
      recipe: { v: 2, robot: templateSpec("sensor-bot"), env: "maze", program: { language: "javascript", code: MAZE_PROGRAM } },
    },
    {
      id: "sumo",
      title: "Sumo: push the box out of the ring",
      text: "The Hauler is big and strong. Push the box out, but stay inside yourself.",
      alt: "The Hauler robot facing a box inside a round ring.",
      badges: ["drive"],
      recipe: { v: 2, robot: templateSpec("hauler"), env: "sumo" },
    },
    {
      id: "scout",
      title: "Scout in the playground",
      text: "A small, fast robot and some open space. Change its wheels and motors, then share your version.",
      alt: "The small Scout robot on an open floor, with a flag further on.",
      badges: ["drive", "remix"],
      recipe: { v: 2, robot: templateSpec("scout"), env: "playground" },
    },
    {
      id: "reach",
      title: "A robot arm that reaches where you point",
      text: "Point, or drag a finger, and the arm's hand follows.",
      alt: "A robot arm reaching towards a marker on the floor.",
      badges: [],
      recipe: { v: 2, scene: "reach" },
    },
  ];
}

/** The entries with their links encoded, ready for offerings.json. */
export async function buildOfferings(policyUrl: string): Promise<Offering[]> {
  const out: Offering[] = [];
  for (const { recipe, ...entry } of offeringRecipes(policyUrl)) {
    const clean = Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined)) as Omit<Offering, "link">;
    // Never ship an Offering whose link the receiver would refuse (#209).
    const problem = shareProblem(recipe);
    if (problem) throw new Error(`Offering "${entry.id}": ${problem}`);
    out.push({ ...clean, link: `#s=${await encodeShare(recipe)}` });
  }
  return out;
}
