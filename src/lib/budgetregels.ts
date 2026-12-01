// Businessregels (PDF §5: "minimaal twee betekenisvolle businessregels").
// Pure functies: geen database, geen HTML. Zo zijn ze makkelijk te testen.

import { eersteDag, eersteDagVolgendeMaand, laatsteDag, toonMaand, vorigeMaand } from './geld.ts';
import type { Categorie, CategorieType, Transactie, TransactieInvoer } from './types.ts';

// ---------- Hulpfunctie ----------------------------------------------------

// Zoek het type (inkomst/uitgave) van een categorie op
export function typeVan(categorieCode: string, categorieen: Categorie[]): CategorieType | undefined {
  return categorieen.find((c) => c.categorie_code === categorieCode)?.type;
}

// ---------- BR-02 Saldo per periode ------------------------------------------

export interface Totalen {
  inkomstenCenten: number;      // echte inkomsten (zonder overdracht)
  uitgavenCenten: number;       // echte uitgaven (zonder overdracht)
  overdrachtInCenten: number;   // overgezet VAN de vorige maand (BR-04)
  overdrachtUitCenten: number;  // overgezet NAAR de volgende maand (BR-04)
  saldoCenten: number;          // inkomsten - uitgaven + overdracht in - overdracht uit (kan negatief zijn)
}

export function berekenTotalen(transacties: Transactie[], categorieen: Categorie[]): Totalen {
  let inkomstenCenten = 0;
  let uitgavenCenten = 0;
  let overdrachtInCenten = 0;
  let overdrachtUitCenten = 0;

  for (const t of transacties) {
    if (t.categorie_code === OVERDRACHT_IN) {
      overdrachtInCenten += t.bedragCenten;
    } else if (t.categorie_code === OVERDRACHT_UIT) {
      overdrachtUitCenten += t.bedragCenten;
    } else if (typeVan(t.categorie_code, categorieen) === 'inkomst') {
      inkomstenCenten += t.bedragCenten;
    } else {
      uitgavenCenten += t.bedragCenten;
    }
  }

  const saldoCenten = inkomstenCenten - uitgavenCenten + overdrachtInCenten - overdrachtUitCenten;
  return { inkomstenCenten, uitgavenCenten, overdrachtInCenten, overdrachtUitCenten, saldoCenten };
}

// ---------- BR-04 Overschot overzetten naar de volgende maand ---------------------
// Enkel als de gebruiker op de knop klikt. Een overdracht = 2 transacties op
// dezelfde rekening, in 1 opdracht naar de database (lukt samen of niet):
//   laatste dag vorige maand : OVN "Overdracht naar ..."  (telt als min)
//   eerste dag deze maand    : OVV "Overdracht van ..."   (telt als plus)
// Gevolg: de vorige maand komt op 0, deze maand krijgt het bedrag erbij,
// en het saldo van de rekening blijft gelijk (- x + x = 0).

export const OVERDRACHT_IN = 'OVV';
export const OVERDRACHT_UIT = 'OVN';

export function isOverdracht(categorieCode: string): boolean {
  return categorieCode === OVERDRACHT_IN || categorieCode === OVERDRACHT_UIT;
}

// Hoeveel kan er van de vorige maand overgezet worden? Enkel een OVERSCHOT (> 0).
export function teOverdragen(transactiesVorigeMaand: Transactie[], categorieen: Categorie[]): number {
  const saldo = berekenTotalen(transactiesVorigeMaand, categorieen).saldoCenten;
  return saldo > 0 ? saldo : 0;
}

// De 2 transacties die het overschot van de vorige maand naar 'naarMaand' ('JJJJ-MM') zetten
export function maakOverdracht(naarMaand: string, rekeningId: number, centen: number): TransactieInvoer[] {
  const vanMaand = vorigeMaand(naarMaand);
  return [
    { rekening_id: rekeningId, categorie_code: OVERDRACHT_UIT, datum: laatsteDag(vanMaand), omschrijving: `Overdracht naar ${toonMaand(naarMaand)}`, bedragCenten: centen },
    { rekening_id: rekeningId, categorie_code: OVERDRACHT_IN, datum: eersteDag(naarMaand), omschrijving: `Overdracht van ${toonMaand(vanMaand)}`, bedragCenten: centen },
  ];
}

// De andere helft van een overdracht: zelfde rekening, zelfde bedrag, aansluitende datums
export function zoekPartner(t: Transactie, alle: Transactie[]): Transactie | undefined {
  const maand = t.datum.slice(0, 7);
  let code: string;
  let datum: string;
  if (t.categorie_code === OVERDRACHT_IN) {
    code = OVERDRACHT_UIT;
    datum = laatsteDag(vorigeMaand(maand));
  } else if (t.categorie_code === OVERDRACHT_UIT) {
    code = OVERDRACHT_IN;
    datum = eersteDagVolgendeMaand(maand);
  } else {
    return undefined;
  }
  return alle.find((x) => x.categorie_code === code && x.datum === datum && x.rekening_id === t.rekening_id && x.bedragCenten === t.bedragCenten);
}

// ---------- BR-01 Budgetbewaking -----------------------------------------------

export const WAARSCHUWING_VANAF_PROCENT = 80;

export type BudgetStatus = 'ok' | 'waarschuwing' | 'overschreden';

export interface BudgetResultaat {
  verbruiktCenten: number;
  procent: number; // afgerond op 1 cijfer na de komma, enkel om te tonen
  status: BudgetStatus;
}

// Status: onder 80 % = ok, 80 % tot onder 100 % = waarschuwing, 100 % of meer = overschreden.
// We vergelijken met centen (gehele getallen), niet met het afgeronde procent.
export function budgetStatus(verbruiktCenten: number, budgetCenten: number): BudgetResultaat {
  let status: BudgetStatus = 'ok';
  if (verbruiktCenten >= budgetCenten) {
    status = 'overschreden';
  } else if (verbruiktCenten * 100 >= budgetCenten * WAARSCHUWING_VANAF_PROCENT) {
    status = 'waarschuwing';
  }
  const procent = Math.round((verbruiktCenten * 1000) / budgetCenten) / 10;
  return { verbruiktCenten, procent, status };
}

// Som van de uitgaven van 1 categorie in de gegeven transacties
export function verbruikVoorCategorie(transacties: Transactie[], categorieCode: string): number {
  return transacties
    .filter((t) => t.categorie_code === categorieCode)
    .reduce((som, t) => som + t.bedragCenten, 0);
}

// ---------- BR-03 Controle bij invoer -------------------------------------------

export interface Overschrijding {
  overschrijdt: boolean;
  tekortCenten: number; // hoeveel boven het budget (0 als het past)
}

// Past een nieuwe uitgave nog in het budget? Exact het budget bereiken mag.
export function controleerOverschrijding(
  budgetCenten: number,
  reedsVerbruiktCenten: number,
  nieuwBedragCenten: number,
): Overschrijding {
  const totaal = reedsVerbruiktCenten + nieuwBedragCenten;
  const overschrijdt = totaal > budgetCenten;
  return { overschrijdt, tekortCenten: overschrijdt ? totaal - budgetCenten : 0 };
}

// ---------- Uitgaven per categorie (dashboard) -----------------------------------

export interface CategorieTotaal {
  categorie: Categorie;
  totaalCenten: number;
}

export function uitgavenPerCategorie(transacties: Transactie[], categorieen: Categorie[]): CategorieTotaal[] {
  return categorieen
    .filter((c) => c.type === 'uitgave' && !isOverdracht(c.categorie_code))
    .map((c) => ({ categorie: c, totaalCenten: verbruikVoorCategorie(transacties, c.categorie_code) }))
    .filter((r) => r.totaalCenten > 0)
    .sort((a, b) => b.totaalCenten - a.totaalCenten);
}
