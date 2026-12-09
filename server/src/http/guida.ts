/* Guida in app. I "primi passi" si spuntano da soli in base a quello che
   l'utente ha fatto davvero; lo stato (guida chiusa, suggerimenti visti) sta
   nel profilo, così è uguale su iPhone, iPad e computer. */
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { Db } from "../db.js";
import type { Utente } from "../auth/auth.js";

const Chiave = z.string().regex(/^[a-z_]{1,30}$/);
export const StatoGuida = z.object({
  // guida chiusa per area (pilota / coach)
  nascosta: z.record(Chiave, z.boolean()).default({}),
  // visite per sezione: dopo 3 il suggerimento sparisce
  visite: z.record(Chiave, z.number().int().min(0).max(1000)).default({}),
  // suggerimenti chiusi con "Ho capito"
  capiti: z.array(Chiave).max(60).default([]),
}).refine((x) => Object.keys(x.nascosta).length <= 10 && Object.keys(x.visite).length <= 60, "troppe voci");

export function registraGuida(app: FastifyInstance, a: { db: Db; io: (req: FastifyRequest) => Utente; accessoAnticipato?: boolean }) {
  const { db } = a;

  async function passi(u: Utente, visite: Record<string, number>) {
    const out: Record<string, Array<{ k: string; fatto: boolean }>> = {};
    if (u.ruoli.includes("coach")) {
      const r = (await db.query(
        `select c.bio <> '' and cardinality(c.vetture) > 0 as profilo,
                coalesce(c.link_sessione, '') <> '' as link,
                exists (select 1 from disponibilita_regola d where d.coach_id = c.utente_id) as agenda,
                exists (select 1 from offerta o where o.coach_id = c.utente_id and o.attiva) as offerta,
                c.stripe_trasferimenti_attivi as pagamenti,
                exists (select 1 from post_coach p where p.coach_id = c.utente_id and p.eliminato_il is null) as post
           from profilo_coach c where c.utente_id = $1`, [u.id])).rows[0];
      // in accesso anticipato la verifica dei pagamenti non si può ancora fare
      const k = ["profilo", "link", "agenda", "offerta", ...(a.accessoAnticipato ? [] : ["pagamenti"]), "post"];
      if (r) out.coach = k.map((k) => ({ k, fatto: !!r[k] }));
    }
    if (u.ruoli.includes("pilota")) {
      const r = (await db.query(
        `select exists (select 1 from acquisto where pilota_id = $1 and stato = 'pagato') as pacchetto,
                exists (select 1 from sessione where pilota_id = $1) as prenota,
                exists (select 1 from messaggio where pilota_id = $1 and autore_id = $1) as scrivi,
                exists (select 1 from sessione where pilota_id = $1 and stato = 'confermata') as conferma`, [u.id])).rows[0];
      out.pilota = [
        // la Scheda Pilota vive nel browser: vale la visita
        { k: "scheda", fatto: (visite.p_scheda ?? 0) > 0 },
        ...(a.accessoAnticipato ? ["scrivi"] : ["pacchetto", "prenota", "scrivi", "conferma"]).map((k) => ({ k, fatto: !!r[k] })),
      ];
    }
    return out;
  }

  const leggiStato = async (id: string) =>
    StatoGuida.parse((await db.query("select guida from utente where id = $1", [id])).rows[0]?.guida ?? {});

  app.get("/api/io/guida", async (req) => {
    const u = a.io(req);
    const stato = await leggiStato(u.id);
    return { stato, passi: await passi(u, stato.visite) };
  });

  app.put("/api/io/guida", { bodyLimit: 8 * 1024 }, async (req) => {
    const u = a.io(req);
    const stato = StatoGuida.parse(req.body ?? {});
    await db.query("update utente set guida = $2 where id = $1", [u.id, stato]);
    return { stato, passi: await passi(u, stato.visite) };
  });
}
