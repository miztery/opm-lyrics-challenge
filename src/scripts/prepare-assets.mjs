import { mkdir, copyFile, access, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = resolve(root, "public");
const soundfontDir = resolve(publicDir, "soundfonts");
const soundfontPath = resolve(soundfontDir, "FM_GM_SoundFont_v0_2_1_mini.sf2");
const processorPath = resolve(publicDir, "spessasynth_processor.min.js");
const soundfontUrl = "https://raw.githubusercontent.com/zeittresor/opensoundfont/main/FM_GM_SoundFont_v0_2_1_mini.sf2";
const licenseUrl = "https://raw.githubusercontent.com/zeittresor/opensoundfont/main/LICENSE";

await mkdir(soundfontDir, { recursive: true });
try {
  await access(soundfontPath);
  console.log("Built-in SF2 already present.");
} catch {
  console.log("Downloading the default General MIDI SoundFont (about 14 MB)…");
  const response = await fetch(soundfontUrl);
  if (!response.ok) throw new Error(`SoundFont download failed: ${response.status} ${response.statusText}`);
  await writeFile(soundfontPath, new Uint8Array(await response.arrayBuffer()));
  console.log("Default SoundFont downloaded.");
}

try {
  const response = await fetch(licenseUrl);
  if (response.ok) await writeFile(resolve(soundfontDir, "LICENSE-GPL-3.0.txt"), await response.text());
} catch (error) {
  console.warn("Could not fetch the SoundFont license text; see the source link in README.", error);
}

const require = createRequire(import.meta.url);
const packageEntry = require.resolve("spessasynth_lib");
const sourceProcessor = resolve(dirname(packageEntry), "spessasynth_processor.min.js");
await copyFile(sourceProcessor, processorPath);
console.log("SpessaSynth audio worklet copied to public/.");
