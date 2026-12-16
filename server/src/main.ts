import { leggiConfig, regoleDa } from "./config.js";
import { creaDb } from "./db.js";
import { migra } from "./migrate.js";
import { gatewayAssente, gatewayStripe } from "./stripe/gateway.js";
import { creaApp } from "./http/app.js";
import { eseguiLavori } from "./jobs/tutti.js";
import { inviatoreResend } from "./email/invio.js";
import { concediAdmin } from "./auth/auth.js";
import { archivioR2 } from "./archivio/archivio.js";

const cfg = leggiConfig();
await migra(cfg.DATABASE_URL);
const db = creaDb(cfg.DATABASE_URL);
const gw = cfg.STRIPE_SECRET_KEY ? gatewayStripe(cfg.STRIPE_SECRET_KEY) : gatewayAssente;
const regole = regoleDa(cfg);
const invia = cfg.RESEND_API_KEY ? inviatoreResend(cfg.RESEND_API_KEY, cfg.EMAIL_MITTENTE) : null;
await concediAdmin(db, cfg.ADMIN_EMAILS);
const archivio = cfg.R2_ACCOUNT_ID && cfg.R2_ACCESS_KEY_ID && cfg.R2_SECRET_ACCESS_KEY && cfg.R2_BUCKET
  ? archivioR2({ accountId: cfg.R2_ACCOUNT_ID, chiaveId: cfg.R2_ACCESS_KEY_ID, segreto: cfg.R2_SECRET_ACCESS_KEY, bucket: cfg.R2_BUCKET })
  : null;
if (!archivio) console.log("archivio file spento: mancano le variabili R2_*");
const app = await creaApp({ db, gw, cfg, regole, invia, archivio });
await app.listen({ port: cfg.PORT, host: "0.0.0.0" });

if (cfg.LAVORI_INTERNI) {
  const giro = () => eseguiLavori(db, gw, regole, [], { invia, appUrl: cfg.APP_URL, accessoAnticipato: cfg.ACCESSO_ANTICIPATO, prezzoTeleCents: cfg.TELEMETRIA_PREZZO_CENTS,
    admin: cfg.ADMIN_EMAILS.split(",").map((s) => s.trim()).filter(Boolean) }, archivio).catch((e) => console.error("lavori:", (e as Error).message));
  setTimeout(giro, 30_000);
  setInterval(giro, 15 * 60_000);
}
