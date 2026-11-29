/**
 * A6 box 4: does a recipe's brain (policy) belong to the robot body in front
 * of the person? A remix keeps the policy reference; when the body has
 * changed, the brain is marked "made for a different body" rather than run
 * on a body it wasn't trained for. Pure: no DOM, no Three.js.
 */
import { isHumanoidSpec, type AnyRobotSpec } from "../robot/humanoidSpec";
import { hashBody } from "../share/hash";
import type { PolicyRef } from "../share/link";

/**
 * True when `policy` was made for exactly this body (`hashBody`, which
 * ignores the name; a humanoid's fingerprint never matches a rover's). `hashRobotSpec` doesn't cover home-made parts, and no
 * brain can be made for a robot with them yet (rollouts and claims refuse
 * it), so a robot with home-made parts is never a brain's own body: adding a
 * 2 kg part must not count as "the same body".
 */
export function madeForThisBody(policy: PolicyRef, spec: AnyRobotSpec): boolean {
  if (!isHumanoidSpec(spec) && spec.ingredients?.length) return false;
  return hashBody(spec) === policy.robot;
}

/**
 * Why the brain isn't offered, in plain words.
 * - `"edited"`: the person changed the body of the robot they opened.
 * - `"attached"`: the person gave the robot a brain (A6 box 1), then changed its body.
 * - `"link"`: the link itself carries a brain made for another body (a remix
 *   whose body was changed). `fromOriginal` when the recipe it was remixed
 *   from has the brain's own body (that link is in the bar; its name, which
 *   the link supplies, isn't repeated here as the app's advice).
 */
export function otherBodyNote(kind: "edited" | "link" | "attached", fromOriginal = false): string {
  if (kind === "attached") {
    return "This brain was made for the body you gave it to, so it won't drive this one. Change the body back to watch it.";
  }
  if (kind === "edited") {
    return "This recipe's brain was made for the body you opened, so it won't drive this one. Change the body back to watch it.";
  }
  const where = fromOriginal ? " Open the recipe it was remixed from to watch it drive." : "";
  return `This recipe's brain was made for a different body, so it won't drive this one.${where}`;
}
