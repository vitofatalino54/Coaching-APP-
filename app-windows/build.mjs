// Unisce il codice dell'app (e il lettore .ibt condiviso con il server) in dist/.
import { build } from "esbuild";
const comune = { bundle: true, platform: "node", format: "cjs", target: "node22", external: ["electron", "koffi"], logLevel: "info" };
await build({ ...comune, entryPoints: ["src/main.ts"], outfile: "dist/main.js" });
await build({ ...comune, entryPoints: ["src/preload.ts"], outfile: "dist/preload.js" });
