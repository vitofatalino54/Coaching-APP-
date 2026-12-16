import type { Db } from "../db.js";
import type { Gateway } from "../stripe/gateway.js";
import type { Regole } from "../config.js";
import { inviaNotifiche, type Inviatore } from "../email/invio.js";
import { avvisoLancio, riepilogoSettimanale } from "./comunicazioni.js";
import { emailAutomatiche } from "./automatiche.js";
import type { Archivio } from "../archivio/archivio.js";
import { puliziaTelemetria } from "../http/telemetria.js";
import { allineaTutti } from "../domain/abbonamento.js";
import { conTraccia, confermaAutomatica, liquidazione, promemoria, rimborsiInSospeso } from "./lavori.js";

/* I lavori pianificati, in ordine. Ognuno ha il suo lucchetto: lanciarli
   due volte in parallelo non fa danni. */
export async function eseguiLavori(db: Db, gw: Gateway, regole: Regole, quali: string[] = [], email?: { invia: Inviatore | null; appUrl: string; admin?: string[]; accessoAnticipato?: boolean; prezzoTeleCents?: number }, archivio: Archivio | null = null) {
  const vuoi = (n: string) => quali.length === 0 || quali.includes(n);
  const ora = new Date();
  if (vuoi("promemoria")) console.log("promemoria", await promemoria(db, ora));
  if (vuoi("conferma")) console.log("conferma", await confermaAutomatica(db, ora, regole));
  if (vuoi("liquidazione")) console.log("liquidazione", JSON.stringify(await liquidazione(db, gw, ora, regole)));
  if (vuoi("rimborsi")) console.log("rimborsi", await rimborsiInSospeso(db, gw));
  if (vuoi("abbonamenti")) console.log("abbonamenti", JSON.stringify(await conTraccia(db, "abbonamenti", () => allineaTutti(db, gw, ora))));
  if (vuoi("telemetria")) console.log("telemetria", JSON.stringify(await conTraccia(db, "pulizia_telemetria", () => puliziaTelemetria(db, archivio, ora))));
  // email automatiche (inviti e avvisi di servizio): messe in coda qui, spedite subito dopo
  if (email?.invia && vuoi("automatiche")) console.log("automatiche", JSON.stringify(await emailAutomatiche(db,
    { accessoAnticipato: !!email.accessoAnticipato, recessoGiorni: regole.recessoGiorni, prezzoTeleCents: email.prezzoTeleCents ?? 690 }, ora)));
  if (email && vuoi("email")) console.log("email", await inviaNotifiche(db, email.invia, email.appUrl));
  if (email && vuoi("lancio")) console.log("lancio", JSON.stringify(await avvisoLancio(db, email.invia, email.appUrl, !!email.accessoAnticipato)));
  if (email && vuoi("riepilogo")) console.log("riepilogo", JSON.stringify(await riepilogoSettimanale(db, email.invia, email.appUrl, email.admin ?? [], !!email.accessoAnticipato, ora, quali.includes("riepilogo"))));
}
