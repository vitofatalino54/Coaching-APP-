import { leggiConfig, regoleDa } from "./config.js";
import { creaDb } from "./db.js";
import { migra } from "./migrate.js";
import { gatewayAssente, gatewayStripe } from "./stripe/gateway.js";
import { creaApp } from "./http/app.js";

const cfg = leggiConfig();
await migra(cfg.DATABASE_URL);
const db = creaDb(cfg.DATABASE_URL);
const gw = cfg.STRIPE_SECRET_KEY ? gatewayStripe(cfg.STRIPE_SECRET_KEY) : gatewayAssente;
const app = await creaApp({ db, gw, cfg, regole: regoleDa(cfg) });
await app.listen({ port: cfg.PORT, host: "0.0.0.0" });
