import { leggiConfig, regoleDa } from "./config.js";
import { creaDb } from "./db.js";
import { migra } from "./migrate.js";
import { gatewayAssente, gatewayStripe } from "./stripe/gateway.js";
import { creaApp } from "./http/app.js";
import { eseguiLavori } from "./jobs/tutti.js";

const cfg = leggiConfig();
await migra(cfg.DATABASE_URL);
const db = creaDb(cfg.DATABASE_URL);
const gw = cfg.STRIPE_SECRET_KEY ? gatewayStripe(cfg.STRIPE_SECRET_KEY) : gatewayAssente;
const regole = regoleDa(cfg);
const app = await creaApp({ db, gw, cfg, regole });
await app.listen({ port: cfg.PORT, host: "0.0.0.0" });

if (cfg.LAVORI_INTERNI) {
  const giro = () => eseguiLavori(db, gw, regole).catch((e) => console.error("lavori:", (e as Error).message));
  setTimeout(giro, 30_000);
  setInterval(giro, 15 * 60_000);
}
