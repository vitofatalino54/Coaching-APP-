/* Esegue i lavori pianificati una volta. Da lanciare con cron / scheduler
   del servizio di hosting, per esempio ogni 15 minuti:
     npm run jobs                 (tutti)
     npm run jobs -- promemoria   (uno solo) */
import { leggiConfig, regoleDa } from "../config.js";
import { creaDb } from "../db.js";
import { gatewayAssente, gatewayStripe } from "../stripe/gateway.js";
import { eseguiLavori } from "./tutti.js";
import { inviatoreResend } from "../email/invio.js";
import { archivioR2 } from "../archivio/archivio.js";

const cfg = leggiConfig();
const db = creaDb(cfg.DATABASE_URL);
const gw = cfg.STRIPE_SECRET_KEY ? gatewayStripe(cfg.STRIPE_SECRET_KEY) : gatewayAssente;
try {
  await eseguiLavori(db, gw, regoleDa(cfg), process.argv.slice(2),
    { invia: cfg.RESEND_API_KEY ? inviatoreResend(cfg.RESEND_API_KEY, cfg.EMAIL_MITTENTE) : null, appUrl: cfg.APP_URL,
      accessoAnticipato: cfg.ACCESSO_ANTICIPATO, prezzoTeleCents: cfg.TELEMETRIA_PREZZO_CENTS, admin: cfg.ADMIN_EMAILS.split(",").map((s) => s.trim()).filter(Boolean) },
    cfg.R2_ACCOUNT_ID && cfg.R2_ACCESS_KEY_ID && cfg.R2_SECRET_ACCESS_KEY && cfg.R2_BUCKET
      ? archivioR2({ accountId: cfg.R2_ACCOUNT_ID, chiaveId: cfg.R2_ACCESS_KEY_ID, segreto: cfg.R2_SECRET_ACCESS_KEY, bucket: cfg.R2_BUCKET }) : null);
} finally {
  await db.end();
}
