/* Finestra dell'app: mostra lo stato e raccoglie il codice. Nessun accesso
   al PC da qui: solo le funzioni esposte da preload. */
const $ = (id) => document.getElementById(id);
const ESITI = { inviato: ["Inviata", "t-ok"], in_attesa: ["Da inviare", "t-att"], vuoto: ["Nessun giro", "t-no"], scartato: ["Non inviata", "t-no"] };
const quando = (ms) => new Date(ms).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function mostra(v) {
  $("daCollegare").hidden = v.collegata;
  $("collegata").hidden = !v.collegata;
  $("ver").textContent = `Versione ${v.versione}`;
  if (!v.collegata) { setTimeout(() => $("codice").focus(), 50); return; }
  $("chi").textContent = `Collegata all'account di ${v.nome}`;
  const attesa = v.file.filter((f) => f.esito === "in_attesa").length;
  $("pt").className = "pt" + (v.diretta ? " live" : attesa ? " att" : v.iracing ? "" : " no");
  $("cosa").textContent = v.diretta ? "In diretta: i tuoi dati arrivano sul sito ogni secondo. Aprilo dall'iPad o dal telefono per guardarli mentre guidi."
    : attesa ? `${attesa === 1 ? "Una sessione" : attesa + " sessioni"} da inviare: l'app riprova da sola.`
    : v.iracing ? "iRacing è aperto: la registrazione dei giri è accesa. A fine sessione la invio da sola."
    : "In attesa di iRacing. Quando guidi, registro i giri e li invio da sola a fine sessione.";
  $("avvisoCartella").hidden = !v.cartellaMancante;
  $("cartella").textContent = v.cartella;
  const ul = $("file"); ul.textContent = "";
  if (!v.file.length) { const li = document.createElement("li"); li.className = "f"; li.textContent = "Ancora nessuna sessione dopo il collegamento."; li.style.color = "var(--mu2)"; ul.append(li); }
  for (const f of v.file) {
    const li = document.createElement("li"); li.className = "f";
    const a = document.createElement("span"), b = document.createElement("span"), s = document.createElement("small");
    a.textContent = f.pista ? `${f.pista}` : f.nome;
    s.textContent = [f.auto, f.giri ? `${f.giri} giri` : "", quando(f.quando)].filter(Boolean).join(" · ");
    a.append(s);
    if (f.errore && f.esito !== "inviato") { const e = document.createElement("small"); e.className = "e"; e.textContent = f.errore; a.append(e); }
    const [t, c] = ESITI[f.esito] || [f.esito, ""]; b.textContent = t; b.className = c;
    li.append(a, b); ul.append(li);
  }
}

async function collega() {
  const codice = $("codice").value.replace(/\D/g, "");
  $("err").textContent = "";
  if (codice.length !== 6) { $("err").textContent = "Il codice è di 6 cifre."; return; }
  $("collega").disabled = true; $("collega").textContent = "Collegamento… (può servire un minuto)";
  const r = await window.corda.collega(codice);
  $("collega").disabled = false; $("collega").textContent = "Collega";
  if (!r.ok) $("err").textContent = `${r.cosa} ${r.azione}`;
  else { $("codice").value = ""; mostra(await window.corda.vista()); }
}

$("collega").onclick = collega;
$("codice").addEventListener("keydown", (e) => { if (e.key === "Enter") collega(); });
$("riprova").onclick = async (e) => { e.target.disabled = true; await window.corda.riprova(); e.target.disabled = false; };
$("scollega").onclick = async () => { if (confirm("Scollegare questo PC? Le nuove sessioni non verranno più inviate finché non lo ricolleghi.")) { await window.corda.scollega(); mostra(await window.corda.vista()); } };
document.querySelectorAll("[data-sito]").forEach((x) => x.addEventListener("click", () => window.corda.sito(x.dataset.sito)));
window.corda.suStato(mostra);
window.corda.vista().then(mostra);
