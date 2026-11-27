/**
 * Web Worker that reads brain (policy weights) files, so a big or hostile
 * file can't freeze the page while it's parsed. The page (./parse.ts) sends
 * `{ id, bytes, format, name }` and gets `{ id, result }` back, where
 * `result` is a `LoadResult` (the network's layers, or a plain refusal).
 * Nothing here runs code from the file: parsing only reads numbers.
 */
import type { WeightFormat } from "../share/link";
import { loadPolicyWeights } from "./load";

export interface ParseRequest {
  id: number;
  bytes: Uint8Array;
  format: WeightFormat;
  name: string;
}

interface WorkerScope {
  onmessage: ((e: MessageEvent<ParseRequest>) => void) | null;
  postMessage(msg: unknown, transfer?: Transferable[]): void;
}
const scope = self as unknown as WorkerScope;

scope.onmessage = (e) => {
  const { id, bytes, format, name } = e.data;
  const result = loadPolicyWeights(bytes, format, name);
  const transfer = result.ok ? [...result.mlp.layers.flatMap((l) => [l.weight.buffer, l.bias.buffer]), ...(result.mlp.input ?? []).map((s) => s.value.buffer)] : [];
  scope.postMessage({ id, result }, transfer);
};
