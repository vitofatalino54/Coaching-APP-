import { leggiConfig, regoleDa } from "./config.js";
import { creaDb } from "./db.js";
import { migra } from "./migrate.js";
import { gatewayAssente, gatewayStripe } from "./stripe/gateway.js";
import { creaApp } from "./http/app.js";
import { eseguiLavori } from "./jobs/tutti.js";
import { inviatoreResend } from "./email/invio.js";
import { concediAdmin } from "./auth/auth.js";

const cfg = leggiConfig();
await migra(cfg.DATABASE_URL);
const db = creaDb(cfg.DATABASE_URL);
const gw = cfg.STRIPE_SECRET_KEY ? gatewayStripe(cfg.STRIPE_SECRET_KEY) : gatewayAssente;
const regole = regoleDa(cfg);
const invia = cfg.RESEND_API_KEY ? inviatoreResend(cfg.RESEND_API_KEY, cfg.EMAIL_MITTENTE) : null;
await concediAdmin(db, cfg.ADMIN_EMAILS);
const app = await creaApp({ db, gw, cfg, regole, invia });
await app.listen({ port: cfg.PORT, host: "0.0.0.0" });

if (cfg.LAVORI_INTERNI) {
  const giro = () => eseguiLavori(db, gw, regole, [], { invia, appUrl: cfg.APP_URL }).catch((e) => console.error("lavori:", (e as Error).message));
  setTimeout(giro, 30_000);
  setInterval(giro, 15 * 60_000);
}
