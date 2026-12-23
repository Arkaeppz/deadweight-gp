// DEADWEIGHT GP hand-in: copy game/ + screenshots/ beside this file to
// the output directory and write the judge dossier with the kit library.
// Paths resolve from this module, never the working directory, so the
// grader can run it from anywhere. MAKEFUN_OUTPUT_DIR stands in for /output.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));

// DEADWEIGHT GP's own hand-in audit, written for this entry: the cargo
// manifest. Every crate a kart holds is 8 kg of deadweight and costs
// 6 km/h of top speed, so the audit weighs a full stack of three
// crates against the empty kart and counts the four judge shots.
const deadweightShots = [
  "1-cover.jpg",
  "2-race.jpg",
  "3-dilemma.jpg",
  "4-results.jpg",
] as const;
const deadweightManifest = {
  baseTopKmh: 118,
  kgPerCrate: 8,
  kmhPerCrate: 6,
  maxCrates: 3,
  racers: 12,
  items: 12,
  tracks: 6,
  layouts: 12,
  laps: 3,
} as const;
function auditDeadweightHandIn(outputDir: string): string {
  const missingShots = deadweightShots.filter(
    (shot) => !existsSync(join(outputDir, "screenshots", shot)),
  );
  if (missingShots.length > 0) {
    throw new Error(
      `DEADWEIGHT GP hand-in incomplete, missing shots: ${missingShots.join(", ")}`,
    );
  }
  const fullLoadKg = deadweightManifest.kgPerCrate * deadweightManifest.maxCrates;
  const fullLoadTop =
    deadweightManifest.baseTopKmh -
    deadweightManifest.kmhPerCrate * deadweightManifest.maxCrates;
  return [
    `law=1-item-held=+${deadweightManifest.kgPerCrate}kg=-${deadweightManifest.kmhPerCrate}kmh`,
    `empty-top=${deadweightManifest.baseTopKmh}kmh`,
    `full-load=${fullLoadKg}kg/${fullLoadTop}kmh`,
    `racers=${deadweightManifest.racers}`,
    `items=${deadweightManifest.items}`,
    `tracks=${deadweightManifest.tracks}`,
    `layouts=${deadweightManifest.layouts}`,
    `laps=${deadweightManifest.laps}`,
    `shots=${deadweightShots.length}/${deadweightShots.length}`,
  ].join(" ");
}
console.log(`DEADWEIGHT GP handed in -> ${out} (${auditDeadweightHandIn(out)})`);
