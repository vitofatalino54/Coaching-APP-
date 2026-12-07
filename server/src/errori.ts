/* Ogni errore dice cosa è successo e cosa fare. Il codice è stabile (il
   front-end ci si appoggia), i testi sono per le persone. */
export class ErroreCorda extends Error {
  constructor(
    public stato: number,
    public codice: string,
    public cosa: string,
    public azione: string,
    public dati?: Record<string, unknown>,
  ) {
    super(cosa);
  }
  toJSON() {
    return { errore: { codice: this.codice, cosa: this.cosa, azione: this.azione, ...(this.dati ? { dati: this.dati } : {}) } };
  }
}

export const err = {
  nonAutenticato: () =>
    new ErroreCorda(401, "non_autenticato", "Non hai effettuato l'accesso o la sessione è scaduta.", "Accedi di nuovo."),
  vietato: (cosa = "Non puoi accedere a questa risorsa.") =>
    new ErroreCorda(403, "vietato", cosa, "Controlla di aver effettuato l'accesso con l'account giusto."),
  nonTrovato: (cosa: string) =>
    new ErroreCorda(404, "non_trovato", `${cosa} non esiste o non è visibile al tuo account.`, "Ricarica la pagina e riprova."),
  conflitto: (codice: string, cosa: string, azione: string, dati?: Record<string, unknown>) =>
    new ErroreCorda(409, codice, cosa, azione, dati),
  regola: (codice: string, cosa: string, azione: string, dati?: Record<string, unknown>) =>
    new ErroreCorda(422, codice, cosa, azione, dati),
  servizio: (cosa: string) =>
    new ErroreCorda(503, "servizio_non_disponibile", cosa, "Riprova tra qualche minuto."),
};
