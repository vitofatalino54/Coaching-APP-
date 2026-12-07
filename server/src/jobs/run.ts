/* Esegue i lavori pianificati una volta. Da lanciare con cron / scheduler
   del servizio di hosting, per esempio ogni 15 minuti:
     npm run jobs                 (tutti)
     npm run jobs -- promemoria   (uno solo) */
import { leggiConfig, regoleDa } from "../config.js";
import { creaDb } from "../db.js";
import { gatewayAssente, gatewayStripe } from "../stripe/gateway.js";
import { confermaAutomatica, liquidazione, promemoria, rimborsiInSospeso } from "./lavori.js";

const cfg = leggiConfig();
const db = creaDb(cfg.DATABASE_URL);
const gw = cfg.STRIPE_SECRET_KEY ? gatewayStripe(cfg.STRIPE_SECRET_KEY) : gatewayAssente;
const regole = regoleDa(cfg);
const quali = process.argv.slice(2);
const vuoi = (n: string) => quali.length === 0 || quali.includes(n);

try {
  const ora = new Date();
  if (vuoi("promemoria")) console.log("promemoria", await promemoria(db, ora));
  if (vuoi("conferma")) console.log("conferma", await confermaAutomatica(db, ora, regole));
  if (vuoi("liquidazione")) console.log("liquidazione", JSON.stringify(await liquidazione(db, gw, ora, regole)));
  if (vuoi("rimborsi")) console.log("rimborsi", await rimborsiInSospeso(db, gw));
} finally {
  await db.end();
}
