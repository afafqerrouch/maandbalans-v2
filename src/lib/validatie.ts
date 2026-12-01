// Formuliervalidatie (PDF §5: "correcte formuliervalidatie").
// Dit is enkel voor GEBRUIKSGEMAK: de database controleert alles opnieuw
// (NOT NULL, CHECK, FOREIGN KEY, RLS). Frontendvalidatie is geen beveiliging.

import { isGeldigeDatum, leesMaand, tekstNaarCenten } from './geld.ts';
import type { BudgetInvoer, Categorie, ContactInvoer, Onderwerp, Rekening, RekeningInvoer, TransactieInvoer } from './types.ts';

// Per veldnaam een foutboodschap, bv. { bedrag: 'Vul een bedrag in.' }
export type Fouten = Record<string, string>;

export interface Resultaat<T> {
  fouten: Fouten;
  waarde?: T; // enkel ingevuld als er geen fouten zijn
}

function bedragFout(tekst: string): string | undefined {
  if (tekst.trim() === '') return 'Vul een bedrag in.';
  const centen = tekstNaarCenten(tekst);
  if (centen === null) return 'Gebruik een bedrag zoals 12,50 (maximaal 2 cijfers na de komma).';
  if (centen <= 0) return 'Het bedrag moet groter zijn dan 0.';
  return undefined;
}

export function valideerTransactie(
  velden: { datum: string; omschrijving: string; bedrag: string; categorie: string; rekening: string },
  categorieen: Categorie[],
  rekeningen: Rekening[],
): Resultaat<TransactieInvoer> {
  const fouten: Fouten = {};
  const omschrijving = velden.omschrijving.trim();

  if (!isGeldigeDatum(velden.datum)) fouten.datum = 'Kies een geldige datum.';
  if (omschrijving === '') fouten.omschrijving = 'Vul een omschrijving in.';
  else if (omschrijving.length > 100) fouten.omschrijving = 'Maximaal 100 tekens.';

  const bedrag = bedragFout(velden.bedrag);
  if (bedrag) fouten.bedrag = bedrag;

  if (!categorieen.some((c) => c.categorie_code === velden.categorie)) fouten.categorie = 'Kies een categorie.';

  const rekeningId = Number(velden.rekening);
  if (!rekeningen.some((r) => r.rekening_id === rekeningId)) fouten.rekening = 'Kies een rekening.';

  if (Object.keys(fouten).length > 0) return { fouten };

  return {
    fouten,
    waarde: {
      datum: velden.datum,
      omschrijving,
      bedragCenten: tekstNaarCenten(velden.bedrag) as number,
      categorie_code: velden.categorie,
      rekening_id: rekeningId,
    },
  };
}

export function valideerBudget(
  velden: { categorie: string; maand: string; bedrag: string },
  categorieen: Categorie[],
): Resultaat<BudgetInvoer> {
  const fouten: Fouten = {};

  const categorie = categorieen.find((c) => c.categorie_code === velden.categorie);
  if (!categorie) fouten.categorie = 'Kies een categorie.';
  else if (categorie.type !== 'uitgave') fouten.categorie = 'Een budget kan enkel voor een uitgave.';

  const maand = leesMaand(velden.maand); // ook getypt (Firefox/Safari): 'december 2026'
  if (!maand) fouten.maand = 'Kies een maand, of typ ze zoals 2026-12 of december 2026.';

  const bedrag = bedragFout(velden.bedrag);
  if (bedrag) fouten.bedrag = bedrag;

  if (Object.keys(fouten).length > 0) return { fouten };

  return {
    fouten,
    waarde: {
      categorie_code: velden.categorie,
      maand: `${maand}-01`,
      budgetCenten: tekstNaarCenten(velden.bedrag) as number,
    },
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function valideerRekening(velden: { naam: string; type: string }): Resultaat<RekeningInvoer> {
  const fouten: Fouten = {};
  const naam = velden.naam.trim();
  if (naam === '') fouten.naam = 'Vul een naam in.';
  else if (naam.length > 50) fouten.naam = 'Maximaal 50 tekens.';
  if (velden.type !== 'zicht' && velden.type !== 'spaar') fouten.type = 'Kies zicht- of spaarrekening.';
  if (Object.keys(fouten).length > 0) return { fouten };
  return { fouten, waarde: { rekeningnaam: naam, rekeningtype: velden.type as RekeningInvoer['rekeningtype'] } };
}

const ONDERWERPEN: Onderwerp[] = ['vraag', 'probleem', 'account', 'suggestie'];

export function valideerContact(velden: { naam: string; email: string; onderwerp: string; bericht: string }): Resultaat<ContactInvoer> {
  const fouten: Fouten = {};
  const naam = velden.naam.trim();
  const email = velden.email.trim();
  const bericht = velden.bericht.trim();
  if (naam === '') fouten.naam = 'Vul je naam in.';
  else if (naam.length > 100) fouten.naam = 'Maximaal 100 tekens.';
  if (!EMAIL.test(email) || email.length > 254) fouten.email = 'Vul een geldig e-mailadres in, zodat we kunnen antwoorden.';
  if (!ONDERWERPEN.includes(velden.onderwerp as Onderwerp)) fouten.onderwerp = 'Kies een onderwerp.';
  if (bericht.length < 10) fouten.bericht = 'Beschrijf je vraag in minstens 10 tekens.';
  else if (bericht.length > 2000) fouten.bericht = 'Maximaal 2000 tekens.';
  if (Object.keys(fouten).length > 0) return { fouten };
  return { fouten, waarde: { naam, email, onderwerp: velden.onderwerp as Onderwerp, bericht } };
}

export function valideerRegistratie(velden: {
  voornaam: string;
  achternaam: string;
  email: string;
  wachtwoord: string;
  herhaal: string;
}): Fouten {
  const fouten: Fouten = {};
  if (velden.voornaam.trim() === '') fouten.voornaam = 'Vul je voornaam in.';
  else if (velden.voornaam.trim().length > 50) fouten.voornaam = 'Maximaal 50 tekens.';
  if (velden.achternaam.trim() === '') fouten.achternaam = 'Vul je achternaam in.';
  else if (velden.achternaam.trim().length > 50) fouten.achternaam = 'Maximaal 50 tekens.';
  if (!EMAIL.test(velden.email.trim())) fouten.email = 'Vul een geldig e-mailadres in.';
  if (velden.wachtwoord.length < 8 || !/[A-Za-z]/.test(velden.wachtwoord) || !/\d/.test(velden.wachtwoord)) {
    fouten.wachtwoord = 'Minstens 8 tekens, met minstens 1 letter en 1 cijfer.';
  }
  if (velden.herhaal !== velden.wachtwoord) fouten.herhaal = 'De wachtwoorden zijn niet gelijk.';
  return fouten;
}
