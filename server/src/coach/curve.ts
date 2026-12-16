/* Nomi ufficiali delle curve per le piste note (frazione del giro in cui
   cade il punto più lento). Stessa tabella del sito (CURVE_PISTE in
   src/App.tsx): se se ne aggiunge una, va aggiunta in tutti e due. */
export type CurvaNota = { n: string; nome: string; da: number; a: number };
export const CURVE_PISTE: Record<number, CurvaNota[]> = {
  239: [ // Monza, circuito completo (GP)
    { n: "1-2", nome: "Prima Variante", da: .12, a: .20 },
    { n: "3", nome: "Curva Grande", da: .20, a: .30 },
    { n: "4-5", nome: "Variante della Roggia", da: .33, a: .40 },
    { n: "6", nome: "Lesmo 1", da: .42, a: .47 },
    { n: "7", nome: "Lesmo 2", da: .47, a: .53 },
    { n: "8-10", nome: "Variante Ascari", da: .63, a: .72 },
    { n: "11", nome: "Parabolica", da: .84, a: .95 },
  ],
};

/* Etichetta e nome di una curva dal punto in metri dove la velocità è minima. */
export function nomeCurva(pistaId: number | null, lunghezzaM: number, metri: number, numero: number) {
  const tab = pistaId == null ? undefined : CURVE_PISTE[pistaId];
  const f = lunghezzaM > 0 ? metri / lunghezzaM : -1;
  const u = tab?.find((x) => f >= x.da && f < x.a);
  return { et: u ? u.n : String(numero), nome: u?.nome ?? "" };
}
