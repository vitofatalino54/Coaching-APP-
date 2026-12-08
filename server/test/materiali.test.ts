import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import Stripe from "stripe";
import type { Db } from "../src/db.js";
import { ambiente, chiave, databasePulito, orologio, scenario, SEGRETO_WH, StripeFinto } from "./aiuto.js";
import { ArchivioFinto } from "../src/archivio/archivio.js";
import { idYoutube, LIMITE_COACH, MB } from "../src/http/materiali.js";

let db: Db;
let app: any;
let arch: ArchivioFinto;
let s: Awaited<ReturnType<typeof scenario>>;
let altro: Awaited<ReturnType<typeof scenario>>;

beforeAll(async () => { db = await databasePulito(); });
afterAll(async () => { await app?.close(); await db.end(); });
beforeEach(async () => {
  arch = new ArchivioFinto();
  app = await ambiente(db, new StripeFinto(), orologio("2026-12-07T10:00:00Z").adesso, arch).app;
  s = await scenario(app, db);
  altro = await scenario(app, db); // un secondo pilota (e coach) senza legami con il primo coach
});

let n = 0;
async function compra() {
  const r = await s.P("POST", "/api/pilota/acquisti", { offerta_id: s.offerte[0].id, usa_credito: true }, chiave());
  const payload = JSON.stringify({ id: `evt_m_${++n}_${Date.now()}`, object: "event", type: "checkout.session.completed", api_version: "2026-11-18", created: 1,
    data: { object: { id: `cs_test_${r.body.acquisto}`, object: "checkout.session", payment_status: "paid", amount_total: 26500,
      currency: "eur", payment_intent: `pi_${r.body.acquisto.slice(0, 8)}`, metadata: { acquisto_id: r.body.acquisto } } } });
  const w = await app.inject({ method: "POST", url: "/api/webhooks/stripe", payload,
    headers: { "content-type": "application/json", "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload, secret: SEGRETO_WH }) } });
  expect(w.statusCode).toBe(200);
}
/* il "browser" carica davvero il file nell'archivio finto */
async function carica(body: any, byte = body.dimensione) {
  const r = await s.C("POST", "/api/coach-area/file", body);
  expect(r.status).toBe(201);
  arch.oggetti.set(chiaveDi(r.body.url_caricamento), { tipo: r.body.tipo, dati: Buffer.alloc(byte) });
  return r.body as { id: string; tipo: string; url_caricamento: string };
}
const chiaveDi = (url: string) => decodeURIComponent(new URL(url).pathname.replace("/__archivio/", ""));

describe("archivio file del coach", () => {
  it("carica, completa, il pilota allievo lo vede e lo scarica; chi non è allievo no", async () => {
    const f = await carica({ nome_file: "monza.sto", dimensione: 2048, cartella: "setup", titolo: "Setup gara", auto: "GT3", pista: "Monza" });
    expect(f.tipo).toBe("application/octet-stream");
    // prima di "completa" non è visibile
    expect((await s.C("GET", "/api/coach-area/file")).body.file).toHaveLength(0);
    expect((await s.C("POST", `/api/coach-area/file/${f.id}/completa`)).status).toBe(200);
    const lista = (await s.C("GET", "/api/coach-area/file")).body;
    expect(lista.file).toHaveLength(1);
    expect(lista.usato).toBe(2048);

    // il pilota non ha ancora ore: non lo vede
    expect((await s.P("GET", "/api/pilota/materiali")).body.file).toHaveLength(0);
    expect((await s.P("GET", `/api/pilota/materiali/${f.id}/scarica`)).status).toBe(404);
    await compra();
    const m = (await s.P("GET", "/api/pilota/materiali")).body.file;
    expect(m).toHaveLength(1);
    expect(m[0].coach_nome).toBe("Marco Coach");
    expect((await s.P("GET", `/api/pilota/materiali/${f.id}/scarica`)).body.url).toContain("/__archivio/");
    // un altro pilota no
    expect((await altro.P("GET", "/api/pilota/materiali")).body.file).toHaveLength(0);
    expect((await altro.P("GET", `/api/pilota/materiali/${f.id}/scarica`)).status).toBe(404);
    // un altro coach non lo tocca
    expect((await altro.C("DELETE", `/api/coach-area/file/${f.id}`)).status).toBe(404);
    // eliminato: sparisce anche dall'archivio
    expect((await s.C("DELETE", `/api/coach-area/file/${f.id}`)).status).toBe(204);
    expect(arch.oggetti.size).toBe(0);
    expect((await s.P("GET", "/api/pilota/materiali")).body.file).toHaveLength(0);
  });

  it("file per un solo allievo: solo un allievo vero, e lo vede solo lui", async () => {
    const no = await s.C("POST", "/api/coach-area/file", { nome_file: "a.ibt", dimensione: 10, cartella: "telemetria", visibilita: "allievo", pilota_id: altro.pilota.utente.id });
    expect(no.status).toBe(422);
    expect(no.body.errore.codice).toBe("non_allievo");
    await compra();
    const f = await carica({ nome_file: "a.ibt", dimensione: 10, cartella: "telemetria", visibilita: "allievo", pilota_id: s.pilota.utente.id });
    await s.C("POST", `/api/coach-area/file/${f.id}/completa`);
    expect((await s.P("GET", "/api/pilota/materiali")).body.file[0].visibilita).toBe("allievo");
  });

  it("rifiuta estensioni sbagliate, file troppo grandi e oltre lo spazio", async () => {
    const exe = await s.C("POST", "/api/coach-area/file", { nome_file: "virus.exe", dimensione: 10, cartella: "documenti" });
    expect(exe.body.errore.codice).toBe("tipo_file_non_ammesso");
    const html = await s.C("POST", "/api/coach-area/file", { nome_file: "pagina.html", dimensione: 10, cartella: "setup" });
    expect(html.body.errore.codice).toBe("tipo_file_non_ammesso");
    const grande = await s.C("POST", "/api/coach-area/file", { nome_file: "r.rpy", dimensione: 501 * MB, cartella: "replay" });
    expect(grande.body.errore.codice).toBe("file_troppo_grande");
    // riempie lo spazio con file "pronti" e prova ad aggiungerne uno
    for (let i = 0; i < 10; i++) {
      await db.query(`insert into file_coach (coach_id, chiave, nome_file, cartella, tipo, dimensione, stato) values ($1, $2, 'x.zip', 'replay', 'application/zip', $3, 'pronto')`,
        [s.coach.utente.id, `finto/${s.coach.utente.id}/${i}`, LIMITE_COACH / 10]);
    }
    const pieno = await s.C("POST", "/api/coach-area/file", { nome_file: "r.rpy", dimensione: 1, cartella: "replay" });
    expect(pieno.body.errore.codice).toBe("spazio_esaurito");
  });

  it("un file arrivato con dimensione diversa viene scartato", async () => {
    const f = await carica({ nome_file: "g.olap", dimensione: 100, cartella: "giri" }, 999);
    const r = await s.C("POST", `/api/coach-area/file/${f.id}/completa`);
    expect(r.body.errore.codice).toBe("caricamento_diverso");
    expect(arch.oggetti.size).toBe(0);
  });

  it("senza archivio configurato il caricamento dice che non è attivo", async () => {
    const app2 = await ambiente(db, new StripeFinto(), () => new Date()).app;
    const r = await app2.inject({ method: "POST", url: "/api/coach-area/file", payload: { nome_file: "a.sto", dimensione: 1, cartella: "setup" },
      headers: { authorization: `Bearer ${s.coach.token}` } });
    expect(r.statusCode).toBe(503);
    await app2.close();
  });
});

describe("pagina della settimana", () => {
  it("link YouTube: accetta i formati comuni, rifiuta il resto", () => {
    expect(idYoutube("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toBe("dQw4w9WgXcQ");
    expect(idYoutube("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(idYoutube("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(idYoutube("https://m.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(idYoutube("https://evil.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(idYoutube("javascript:alert(1)")).toBeNull();
  });

  it("post pubblico a tutti, post per allievi solo agli allievi", async () => {
    const pub = await s.C("POST", "/api/coach-area/post", { titolo: "Spa, settimana 3", testo: "Curva 1: stacca al cartello dei 100.",
      serie: "GT3 Fixed", pista: "Spa", settimana: "S3", video: "https://youtu.be/dQw4w9WgXcQ", visibilita: "pubblico" });
    expect(pub.status).toBe(201);
    expect(pub.body.video_yt).toBe("dQw4w9WgXcQ");
    await s.C("POST", "/api/coach-area/post", { titolo: "Setup riservato", visibilita: "allievi" });
    const brutto = await s.C("POST", "/api/coach-area/post", { titolo: "x", video: "https://vimeo.com/123", visibilita: "pubblico" });
    expect(brutto.body.errore.codice).toBe("video_non_valido");

    const url = `/api/coach/${s.coach.utente.id}/post`;
    const estraneo = (await altro.P("GET", url)).body;
    expect(estraneo.allievo).toBe(false);
    expect(estraneo.post.map((p: any) => p.titolo)).toEqual(["Spa, settimana 3"]);
    await compra();
    const allievo = (await s.P("GET", url)).body;
    expect(allievo.allievo).toBe(true);
    expect(allievo.post).toHaveLength(2);

    // immagini: solo formati immagine, fino a 10 MB
    const pdf = await s.C("POST", `/api/coach-area/post/${pub.body.id}/immagini`, { nome_file: "x.pdf", dimensione: 10 });
    expect(pdf.body.errore.codice).toBe("tipo_file_non_ammesso");
    const img = await s.C("POST", `/api/coach-area/post/${pub.body.id}/immagini`, { nome_file: "curva1.png", dimensione: 50 });
    expect(img.body.tipo).toBe("image/png");
    arch.oggetti.set(chiaveDi(img.body.url_caricamento), { tipo: "image/png", dati: Buffer.alloc(50) });
    await s.C("POST", `/api/coach-area/file/${img.body.id}/completa`);
    const conImg = (await altro.P("GET", url)).body.post[0];
    expect(conImg.immagini).toHaveLength(1);
    // l'immagine di un post non finisce nell'archivio del pilota
    expect((await s.P("GET", "/api/pilota/materiali")).body.file).toHaveLength(0);

    // un altro coach non modifica il post
    expect((await altro.C("PUT", `/api/coach-area/post/${pub.body.id}`, { titolo: "preso", visibilita: "pubblico" })).status).toBe(404);
    expect((await s.C("DELETE", `/api/coach-area/post/${pub.body.id}`)).status).toBe(204);
    expect(arch.oggetti.size).toBe(0);
    expect((await altro.P("GET", url)).body.post).toHaveLength(0);
  });

  it("segnalazione: si segnala solo ciò che si vede; l'admin rimuove", async () => {
    const riservato = await s.C("POST", "/api/coach-area/post", { titolo: "Solo allievi", visibilita: "allievi" });
    const pub = await s.C("POST", "/api/coach-area/post", { titolo: "Pubblico", visibilita: "pubblico" });
    expect((await altro.P("POST", "/api/segnalazioni", { post_id: riservato.body.id, motivo: "non lo vedo" })).status).toBe(404);
    expect((await altro.P("POST", "/api/segnalazioni", { post_id: pub.body.id, motivo: "contenuto offensivo" })).status).toBe(201);
    expect((await altro.P("GET", "/api/admin/segnalazioni")).status).toBe(403);
    await db.query("update utente set ruoli = array_append(ruoli, 'admin') where id = $1", [altro.pilota.utente.id]);
    const lista = (await altro.P("GET", "/api/admin/segnalazioni")).body;
    const mia = lista.find((x: any) => x.post_id === pub.body.id);
    expect(mia.oggetto).toBe("Pubblico");
    expect((await altro.P("POST", `/api/admin/segnalazioni/${mia.id}`, { azione: "rimuovi" })).status).toBe(200);
    expect((await altro.P("GET", `/api/coach/${s.coach.utente.id}/post`)).body.post).toHaveLength(0);
    expect((await altro.P("GET", "/api/admin/segnalazioni")).body.find((x: any) => x.id === mia.id)).toBeUndefined();
  });
});

describe("nomi dei file da iPhone/iPad", () => {
  it("\"setup.sto 2\" (copia di iOS) è accettato come .sto", async () => {
    const r = await s.C("POST", "/api/coach-area/file", { nome_file: "HYMO_992R.sto 2", dimensione: 2000, cartella: "setup" });
    expect(r.status).toBe(201);
    const f = (await db.query("select nome_file from file_coach where id = $1", [r.body.id])).rows[0];
    expect(f.nome_file).toBe("HYMO_992R 2.sto");
  });
});

describe("guida in app", () => {
  it("i primi passi si spuntano da soli e lo stato resta nel profilo", async () => {
    const g0 = (await s.C("GET", "/api/io/guida")).body;
    const coach0 = Object.fromEntries(g0.passi.coach.map((x: any) => [x.k, x.fatto]));
    expect(coach0.offerta).toBe(true); // lo scenario crea offerte e agenda
    expect(coach0.agenda).toBe(true);
    expect(coach0.post).toBe(false);
    await s.C("POST", "/api/coach-area/post", { titolo: "Primo", visibilita: "pubblico" });
    const g1 = (await s.C("GET", "/api/io/guida")).body;
    expect(g1.passi.coach.find((x: any) => x.k === "post").fatto).toBe(true);

    const p0 = (await s.P("GET", "/api/io/guida")).body;
    expect(p0.passi.coach).toBeUndefined();
    expect(p0.passi.pilota.every((x: any) => !x.fatto)).toBe(true);
    await compra();
    const r = await s.P("PUT", "/api/io/guida", { nascosta: { pilota: true }, visite: { p_scheda: 1 }, capiti: ["file"] });
    expect(r.status).toBe(200);
    const p1 = (await s.P("GET", "/api/io/guida")).body;
    expect(p1.stato.nascosta.pilota).toBe(true);
    expect(p1.passi.pilota.filter((x: any) => x.fatto).map((x: any) => x.k)).toEqual(["scheda", "pacchetto"]);
    // niente chiavi strane
    expect((await s.P("PUT", "/api/io/guida", { visite: { "<script>": 1 } })).status).toBe(400);
  });
});
