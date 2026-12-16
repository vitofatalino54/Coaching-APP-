/* Modello grafico di tutte le email CORDA (approvato il 16/12/2026):
   testata scura con il logo, linea viola, etichetta + titolo, testo,
   un pulsante, firma "Il team di CORDA Racing Academy" e piè di pagina.
   Ogni email ha anche la versione in solo testo, per i programmi di posta
   che non mostrano la grafica. Tutto il testo che arriva dagli utenti
   (nomi, ecc.) passa da `esc`: niente HTML iniettato. */

export type Pulsante = { testo: string; url: string };
export type Messaggio = {
  oggetto: string;
  /* riga di anteprima mostrata dalla posta accanto all'oggetto */
  anteprima?: string;
  etichetta?: string;
  titolo: string;
  /* "Ciao Luca," — vuoto per le email senza nome */
  saluto?: string;
  paragrafi: string[];
  elenco?: string[];
  pulsante?: Pulsante;
  /* paragrafi dopo il pulsante */
  dopo?: string[];
  /* invito = si può disattivare; servizio = arriva sempre; admin = per chi gestisce */
  genere: "invito" | "servizio" | "admin";
  /* link "non voglio più ricevere questi promemoria" (solo inviti) */
  stopUrl?: string;
};
export type Composta = { oggetto: string; testo: string; html: string };

export const EMAIL_INFO = "info@cordaracingacademy.com";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const T = {
  it: {
    firma1: "A presto in pista,", firma2: "Il team di CORDA Racing Academy",
    noBottone: "Il pulsante non funziona? Copia questo indirizzo nel browser:",
    aiuto: "Hai bisogno di aiuto? Rispondi a questa email oppure guarda la guida sul sito.",
    perche: { invito: "Ricevi questa email perché sei iscritto a CORDA Racing Academy.", servizio: "Questa è un'email di servizio sul tuo account CORDA Racing Academy.", admin: "Avviso per chi gestisce CORDA Racing Academy." },
    stop: "Non voglio più ricevere questi promemoria",
    marchio: "CORDA non è collegata a iRacing.com Motorsport Simulations.",
  },
  en: {
    firma1: "See you on track,", firma2: "The CORDA Racing Academy team",
    noBottone: "Button not working? Copy this address into your browser:",
    aiuto: "Need help? Reply to this email or read the guide on the website.",
    perche: { invito: "You get this email because you joined CORDA Racing Academy.", servizio: "This is a service email about your CORDA Racing Academy account.", admin: "Notice for the CORDA Racing Academy team." },
    stop: "Stop these reminders",
    marchio: "CORDA is not affiliated with iRacing.com Motorsport Simulations.",
  },
};

/* es e fr ricevono l'inglese, come le altre email */
export function impagina(m: Messaggio, lingua: string, sitoUrl: string): Composta {
  const t = lingua === "it" ? T.it : T.en;
  const sito = sitoUrl.replace(/\/$/, "");
  const dominio = sito.replace(/^https?:\/\//, "");

  // ── versione in solo testo ──
  const righe: string[] = [];
  if (m.saluto) righe.push(m.saluto, "");
  for (const p of m.paragrafi) righe.push(p, "");
  if (m.elenco?.length) righe.push(...m.elenco.map((x) => `• ${x}`), "");
  if (m.pulsante) righe.push(`${m.pulsante.testo}:`, m.pulsante.url, "");
  for (const p of m.dopo ?? []) righe.push(p, "");
  if (m.genere !== "admin") righe.push(t.firma1, t.firma2, EMAIL_INFO, "");
  else righe.push("— CORDA Racing Academy", "");
  if (m.genere === "invito" && m.stopUrl) righe.push(`${t.stop}: ${m.stopUrl}`);
  const testo = righe.join("\n").trim();

  // ── versione grafica (tabelle e stili in linea: funziona anche in Outlook e Gmail) ──
  const P = (s: string, extra = "") => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;${extra}">${esc(s).replace(/\n/g, "<br>")}</p>`;
  const corpo = [
    m.etichetta ? `<div style="font-size:12px;font-weight:700;letter-spacing:.12em;color:#7A55E0;text-transform:uppercase;">${esc(m.etichetta)}</div>` : "",
    `<h1 style="margin:8px 0 18px;font-size:24px;line-height:1.25;font-weight:800;color:#181B20;">${esc(m.titolo)}</h1>`,
    m.saluto ? P(m.saluto) : "",
    ...m.paragrafi.map((p) => P(p)),
    m.elenco?.length ? `<ul style="margin:0 0 16px;padding-left:20px;font-size:16px;line-height:1.55;">${m.elenco.map((x) => `<li style="margin:0 0 6px;">${esc(x)}</li>`).join("")}</ul>` : "",
    m.pulsante ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:10px 0 0;"><tr><td style="background:#181B20;border-radius:10px;">
      <a href="${esc(m.pulsante.url)}" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;">${esc(m.pulsante.testo)} →</a></td></tr></table>
      <p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#6B7280;">${esc(t.noBottone)}<br><a href="${esc(m.pulsante.url)}" style="color:#6B7280;word-break:break-all;">${esc(m.pulsante.url)}</a></p>` : "",
    ...(m.dopo ?? []).map((p, i) => P(p, i === 0 ? "margin-top:20px;" : "")),
  ].join("\n");

  const firma = m.genere === "admin" ? "" : `<tr><td style="padding:24px 28px 26px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E5E7EB;"><tr><td style="padding-top:20px;">
      <p style="margin:0 0 2px;font-size:15px;line-height:1.5;">${esc(t.firma1)}</p>
      <p style="margin:0;font-size:15px;line-height:1.5;font-weight:700;">${esc(t.firma2)}</p>
      <p style="margin:6px 0 0;font-size:13px;line-height:1.5;"><a href="mailto:${EMAIL_INFO}" style="color:#7A55E0;text-decoration:none;">${EMAIL_INFO}</a></p>
    </td></tr></table></td></tr>`;

  const piede = [
    m.genere === "admin" ? "" : `${esc(t.aiuto)}<br>`,
    esc(t.perche[m.genere]),
    m.genere === "invito" && m.stopUrl ? ` <a href="${esc(m.stopUrl)}" style="color:#6B7280;">${esc(t.stop)}</a>.` : "",
    `<br><br>CORDA Racing Academy · <a href="${esc(sito)}" style="color:#6B7280;">${esc(dominio)}</a><br>`,
    `<span style="color:#9CA3AF;">${esc(t.marchio)}</span>`,
  ].join("");

  const html = `<!DOCTYPE html>
<html lang="${lingua === "it" ? "it" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(m.oggetto)}</title></head>
<body style="margin:0;padding:0;background:#EEF0F2;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(m.anteprima ?? m.paragrafi[0] ?? "")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF0F2;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;overflow:hidden;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#181B20;">
<tr><td style="background:#181B20;padding:22px 28px;"><a href="${esc(sito)}"><img src="${esc(sito)}/logo-corda.png" width="160" alt="CORDA Racing Academy" style="display:block;border:0;width:160px;height:auto;color:#FFFFFF;font-weight:700;"></a></td></tr>
<tr><td style="height:4px;background:#B08BFF;line-height:4px;font-size:0;">&nbsp;</td></tr>
<tr><td style="padding:32px 28px 8px;">
${corpo}
</td></tr>
${firma}
<tr><td style="background:#F6F7F8;padding:20px 28px;font-size:12px;line-height:1.6;color:#6B7280;">${piede}</td></tr>
</table></td></tr></table>
</body></html>`;
  return { oggetto: m.oggetto, testo, html };
}
