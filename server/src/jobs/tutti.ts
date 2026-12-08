import type { Db } from "../db.js";
import type { Gateway } from "../stripe/gateway.js";
import type { Regole } from "../config.js";
import { inviaNotifiche, type Inviatore } from "../email/invio.js";
import { confermaAutomatica, liquidazione, promemoria, rimborsiInSospeso } from "./lavori.js";

/* I lavori pianificati, in ordine. Ognuno ha il suo lucchetto: lanciarli
   due volte in parallelo non fa danni. */
export async function eseguiLavori(db: Db, gw: Gateway, regole: Regole, quali: string[] = [], email?: { invia: Inviatore | null; appUrl: string }) {
  const vuoi = (n: string) => quali.length === 0 || quali.includes(n);
  const ora = new Date();
  if (vuoi("promemoria")) console.log("promemoria", await promemoria(db, ora));
  if (vuoi("conferma")) console.log("conferma", await confermaAutomatica(db, ora, regole));
  if (vuoi("liquidazione")) console.log("liquidazione", JSON.stringify(await liquidazione(db, gw, ora, regole)));
  if (vuoi("rimborsi")) console.log("rimborsi", await rimborsiInSospeso(db, gw));
  if (email && vuoi("email")) console.log("email", await inviaNotifiche(db, email.invia, email.appUrl));
}
