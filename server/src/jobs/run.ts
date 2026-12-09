/* Esegue i lavori pianificati una volta. Da lanciare con cron / scheduler
   del servizio di hosting, per esempio ogni 15 minuti:
     npm run jobs                 (tutti)
     npm run jobs -- promemoria   (uno solo) */
import { leggiConfig, regoleDa } from "../config.js";
import { creaDb } from "../db.js";
import { gatewayAssente, gatewayStripe } from "../stripe/gateway.js";
import { eseguiLavori } from "./tutti.js";
import { inviatoreResend } from "../email/invio.js";

const cfg = leggiConfig();
const db = creaDb(cfg.DATABASE_URL);
const gw = cfg.STRIPE_SECRET_KEY ? gatewayStripe(cfg.STRIPE_SECRET_KEY) : gatewayAssente;
try {
  await eseguiLavori(db, gw, regoleDa(cfg), process.argv.slice(2),
    { invia: cfg.RESEND_API_KEY ? inviatoreResend(cfg.RESEND_API_KEY, cfg.EMAIL_MITTENTE) : null, appUrl: cfg.APP_URL,
      accessoAnticipato: cfg.ACCESSO_ANTICIPATO, admin: cfg.ADMIN_EMAILS.split(",").map((s) => s.trim()).filter(Boolean) });
} finally {
  await db.end();
}
