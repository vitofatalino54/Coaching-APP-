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
};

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
}
