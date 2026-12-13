import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const source = resolve("node_modules/@mediapipe/tasks-vision/wasm");
const destination = resolve("public/mediapipe/wasm");

if (!existsSync(source)) {
  throw new Error("MediaPipe WASM assets were not found at " + source);
}

mkdirSync(resolve("public/mediapipe"), { recursive: true });
rmSync(destination, { recursive: true, force: true });
cpSync(source, destination, { recursive: true });

console.log("Copied MediaPipe runtime assets into public/mediapipe/wasm");
