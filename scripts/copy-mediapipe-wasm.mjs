// Copies the MediaPipe WASM runtime from node_modules to public/ so it is served
// locally (D11) and always matches the installed package version.
import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url));
const target = fileURLToPath(new URL('../public/mediapipe/wasm/', import.meta.url));

mkdirSync(target, { recursive: true });
// Only the classic-script build is used (FilesetResolver with useModule = false).
for (const file of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  cpSync(source + file, target + file);
}
