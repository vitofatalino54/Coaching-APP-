/* L'unico punto del codice che parla con l'archivio file (Cloudflare R2,
   compatibile S3). Il browser carica e scarica direttamente da R2 con
   indirizzi firmati a scadenza: i file non passano dal server e le chiavi
   restano sul server. Nei test si usa la versione finta. */
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export type Archivio = {
  /* indirizzo per un PUT dal browser: dimensione e tipo sono vincolati
     dalla firma, quindi non si carica un file diverso da quello dichiarato */
  urlCaricamento(p: { chiave: string; tipo: string; dimensione: number }): Promise<string>;
  /* dimensione reale dell'oggetto, null se non c'è */
  dimensione(chiave: string): Promise<number | null>;
  urlScaricamento(p: { chiave: string; nomeFile: string; inLinea?: boolean }): Promise<string>;
  elimina(chiave: string): Promise<void>;
  /* contenuto di un oggetto piccolo letto dal server (null se non c'è o
     supera `massimo` byte); serve per i giri della telemetria */
  leggi(chiave: string, massimo: number): Promise<Uint8Array | null>;
  /* controllo del collegamento per l'amministratore: mai le chiavi nel risultato */
  diagnosi?(origine: string): Promise<Passo[]>;
};
export type Passo = { passo: string; ok: boolean; dettaglio: string };

const SCADENZA_S = 15 * 60;

export function archivioR2(p: { accountId: string; chiaveId: string; segreto: string; bucket: string }): Archivio {
  const s3 = new S3Client({
    region: "auto",
    // stile "percorso": il certificato di R2 copre un solo livello di sottodominio
    forcePathStyle: true,
    endpoint: `https://${p.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: p.chiaveId, secretAccessKey: p.segreto },
    // R2 non accetta le checksum automatiche negli URL firmati del browser
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return {
    urlCaricamento: (x) => getSignedUrl(s3, new PutObjectCommand({ Bucket: p.bucket, Key: x.chiave, ContentType: x.tipo, ContentLength: x.dimensione }),
      { expiresIn: SCADENZA_S, signableHeaders: new Set(["content-type", "content-length"]) }),
    async dimensione(chiave) {
      try {
        const r = await s3.send(new HeadObjectCommand({ Bucket: p.bucket, Key: chiave }));
        return r.ContentLength ?? null;
      } catch (e: any) {
        if (e?.$metadata?.httpStatusCode === 404 || e?.name === "NotFound") return null;
        throw e;
      }
    },
    urlScaricamento: (x) => getSignedUrl(s3, new GetObjectCommand({ Bucket: p.bucket, Key: x.chiave,
      ResponseContentDisposition: `${x.inLinea ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(x.nomeFile)}` }), { expiresIn: SCADENZA_S }),
    async elimina(chiave) { await s3.send(new DeleteObjectCommand({ Bucket: p.bucket, Key: chiave })); },
    async leggi(chiave, massimo) {
      try {
        const r = await s3.send(new GetObjectCommand({ Bucket: p.bucket, Key: chiave }));
        if ((r.ContentLength ?? 0) > massimo || !r.Body) return null;
        const b = await r.Body.transformToByteArray();
        return b.byteLength > massimo ? null : b;
      } catch (e: any) {
        if (e?.$metadata?.httpStatusCode === 404 || e?.name === "NoSuchKey") return null;
        throw e;
      }
    },

    async diagnosi(origine) {
      const out: Passo[] = [];
      const errore = (e: any) => [e?.name || e?.Code, e?.$metadata?.httpStatusCode, e?.cause?.code || e?.code].filter(Boolean).join(" · ") || String(e?.message || e);
      out.push({ passo: "configurazione", ok: /^[0-9a-f]{32}$/i.test(p.accountId) && p.chiaveId.length === 32 && p.segreto.length === 64 && p.segreto !== p.chiaveId && !!p.bucket,
        dettaglio: `account id ${/^[0-9a-f]{32}$/i.test(p.accountId) ? "nel formato giusto" : `NON nel formato giusto (${p.accountId.length} caratteri, ne servono 32 esadecimali)`}; ` +
          `access key ${p.chiaveId.length} caratteri (ne servono 32); secret ${p.segreto.length} caratteri (ne servono 64)` +
          `${p.segreto === p.chiaveId ? "; ATTENZIONE: secret uguale all'access key" : ""}; bucket "${p.bucket}"` });
      const chiave = `diagnosi/${Date.now()}.txt`;
      try {
        await s3.send(new PutObjectCommand({ Bucket: p.bucket, Key: chiave, Body: "ok", ContentType: "text/plain" }));
        out.push({ passo: "scrittura dal server", ok: true, dettaglio: "chiavi e bucket accettati da R2" });
        await s3.send(new DeleteObjectCommand({ Bucket: p.bucket, Key: chiave })).catch(() => {});
      } catch (e) {
        out.push({ passo: "scrittura dal server", ok: false, dettaglio: errore(e) });
        return out;
      }
      // come il browser: richiesta preliminare CORS verso l'indirizzo firmato
      try {
        const url = await getSignedUrl(s3, new PutObjectCommand({ Bucket: p.bucket, Key: chiave, ContentType: "text/plain", ContentLength: 2 }),
          { expiresIn: 60, signableHeaders: new Set(["content-type", "content-length"]) });
        const r = await fetch(url, { method: "OPTIONS", headers: { Origin: origine, "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "content-type" } });
        const ao = r.headers.get("access-control-allow-origin");
        out.push({ passo: "regola CORS", ok: r.ok && (ao === origine || ao === "*"),
          dettaglio: `risposta ${r.status}, origine permessa: ${ao ?? "nessuna"} (serve ${origine})` });
        const put = await fetch(url, { method: "PUT", headers: { Origin: origine, "Content-Type": "text/plain" }, body: "ok" });
        out.push({ passo: "caricamento con indirizzo firmato", ok: put.ok, dettaglio: `risposta ${put.status}${put.ok ? "" : ": " + (await put.text()).slice(0, 200)}` });
        await s3.send(new DeleteObjectCommand({ Bucket: p.bucket, Key: chiave })).catch(() => {});
      } catch (e) {
        out.push({ passo: "regola CORS", ok: false, dettaglio: errore(e) });
      }
      return out;
    },
  };
}

/* Archivio in memoria per test e sviluppo locale. `base` è l'indirizzo del
   server di sviluppo che riceve i PUT (vedi scripts/dev-finto.ts). */
export class ArchivioFinto implements Archivio {
  oggetti = new Map<string, { tipo: string; dati: Buffer }>();
  constructor(private base = "https://archivio.test") {}
  async urlCaricamento(x: { chiave: string }) { return `${this.base}/__archivio/${encodeURIComponent(x.chiave)}?firma=finta`; }
  async dimensione(chiave: string) { return this.oggetti.get(chiave)?.dati.length ?? null; }
  async urlScaricamento(x: { chiave: string }) { return `${this.base}/__archivio/${encodeURIComponent(x.chiave)}?firma=finta`; }
  async elimina(chiave: string) { this.oggetti.delete(chiave); }
  async leggi(chiave: string, massimo: number) { const o = this.oggetti.get(chiave); return o && o.dati.length <= massimo ? new Uint8Array(o.dati) : null; }
}
