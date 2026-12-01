// Datalaag: de ENIGE plaats waar de app met de database praat.
// Elke functie gebruikt de Supabase-bibliotheek; die stuurt de waarden als
// parameters (geen zelfgebouwde SQL-tekst -> geen SQL-injectie).
// Welke rijen je terugkrijgt, beslist RLS: altijd enkel die van de ingelogde gebruiker.

import { supabase } from './supabase.ts';
import { centenNaarDatabase, databaseNaarCenten } from './geld.ts';
import type { Budget, BudgetInvoer, Categorie, ContactInvoer, Gebruiker, Rekening, RekeningInvoer, Transactie, TransactieInvoer } from './types.ts';

// Fout met een begrijpelijke boodschap voor de gebruiker
export class AppFout extends Error {}

// Vertaal een technische fout naar gewone taal. De technische details
// gaan enkel naar de console (voor ons als ontwikkelaars).
function vertaalFout(fout: { code?: string; message?: string }, context: string): AppFout {
  console.error(`[${context}]`, fout);
  switch (fout.code) {
    case '23505':
      return new AppFout('Dit bestaat al.');
    case '23503':
      return new AppFout('Dit wordt nog gebruikt en kan niet verwijderd worden.');
    case '23514':
    case '23502':
      return new AppFout('Een van de waarden is ongeldig.');
    case '42501':
      return new AppFout('Je hebt geen toegang tot deze gegevens.');
  }
  if (fout.message?.includes('Failed to fetch') || fout.message?.includes('NetworkError')) {
    return new AppFout('Geen verbinding met de database. Controleer je internet en probeer opnieuw.');
  }
  return new AppFout('Er ging iets mis. Probeer later opnieuw.');
}

// ---------- Rijen uit de database omzetten naar app-modellen ----------------

interface TransactieRij extends Omit<Transactie, 'bedragCenten'> {
  bedrag: number | string;
}
interface BudgetRij extends Omit<Budget, 'budgetCenten'> {
  budgetbedrag: number | string;
}

const naarTransactie = (r: TransactieRij): Transactie => ({
  transactie_id: r.transactie_id,
  rekening_id: r.rekening_id,
  categorie_code: r.categorie_code,
  datum: r.datum,
  omschrijving: r.omschrijving,
  bedragCenten: databaseNaarCenten(r.bedrag),
});

const naarBudget = (r: BudgetRij): Budget => ({
  budget_id: r.budget_id,
  gebruiker_id: r.gebruiker_id,
  categorie_code: r.categorie_code,
  maand: r.maand,
  budgetCenten: databaseNaarCenten(r.budgetbedrag),
});

// ---------- Profiel en standaardrekening ---------------------------------------

export async function haalProfiel(gebruikerId: string): Promise<Gebruiker | null> {
  const { data, error } = await supabase.from('gebruiker').select('*').eq('gebruiker_id', gebruikerId).maybeSingle();
  if (error) throw vertaalFout(error, 'haalProfiel');
  return data as Gebruiker | null;
}

// Na registratie (of bij de eerste login) maken we het profiel en een
// standaardrekening aan, als die nog niet bestaan.
export async function zorgVoorProfiel(gebruikerId: string, voornaam: string, achternaam: string): Promise<Gebruiker> {
  let profiel = await haalProfiel(gebruikerId);
  if (!profiel) {
    const { data, error } = await supabase
      .from('gebruiker')
      .insert({ gebruiker_id: gebruikerId, voornaam, achternaam })
      .select()
      .single();
    if (error) throw vertaalFout(error, 'profiel aanmaken');
    profiel = data as Gebruiker;
  }

  const rekeningen = await haalRekeningen();
  if (rekeningen.length === 0) {
    const { error } = await supabase
      .from('rekening')
      .insert({ gebruiker_id: gebruikerId, rekeningnaam: 'Dagelijkse rekening', rekeningtype: 'zicht' });
    if (error) throw vertaalFout(error, 'standaardrekening aanmaken');
  }
  return profiel;
}

// ---------- Lezen ------------------------------------------------------------------

export async function haalCategorieen(): Promise<Categorie[]> {
  const { data, error } = await supabase.from('categorie').select('*').order('type').order('categorienaam');
  if (error) throw vertaalFout(error, 'haalCategorieen');
  return data as Categorie[];
}

export async function haalRekeningen(): Promise<Rekening[]> {
  const { data, error } = await supabase.from('rekening').select('*').order('rekening_id');
  if (error) throw vertaalFout(error, 'haalRekeningen');
  return data as Rekening[];
}

// Transacties van de ingelogde gebruiker, eventueel enkel tussen 2 datums.
// "van" telt mee, "tot" niet (zoals in SQL: datum >= van AND datum < tot).
// Supabase geeft per vraag maximaal 1000 rijen terug. Daarom halen we de
// transacties op in blokken van 1000 tot een blok minder rijen bevat:
// zo valt er nooit een transactie weg, ook niet na jaren gebruik.
const BLOK = 1000;

export async function haalTransacties(van?: string, tot?: string): Promise<Transactie[]> {
  const alle: Transactie[] = [];
  for (let start = 0; ; start += BLOK) {
    let vraag = supabase.from('transactie').select('*');
    if (van) vraag = vraag.gte('datum', van);
    if (tot) vraag = vraag.lt('datum', tot);
    const { data, error } = await vraag
      .order('datum', { ascending: false })
      .order('transactie_id', { ascending: false })
      .range(start, start + BLOK - 1);
    if (error) throw vertaalFout(error, 'haalTransacties');
    const rijen = data as TransactieRij[];
    alle.push(...rijen.map(naarTransactie));
    if (rijen.length < BLOK) return alle;
  }
}

export async function haalBudgetten(maandStart?: string): Promise<Budget[]> {
  let vraag = supabase.from('budget').select('*');
  if (maandStart) vraag = vraag.eq('maand', maandStart);
  const { data, error } = await vraag.order('maand', { ascending: false });
  if (error) throw vertaalFout(error, 'haalBudgetten');
  return (data as BudgetRij[]).map(naarBudget);
}

// ---------- Transacties schrijven --------------------------------------------------

function transactieNaarRij(t: TransactieInvoer) {
  return {
    rekening_id: t.rekening_id,
    categorie_code: t.categorie_code,
    datum: t.datum,
    omschrijving: t.omschrijving,
    bedrag: centenNaarDatabase(t.bedragCenten),
  };
}

export async function voegTransactieToe(t: TransactieInvoer): Promise<void> {
  const { error } = await supabase.from('transactie').insert(transactieNaarRij(t));
  if (error) throw vertaalFout(error, 'voegTransactieToe');
}

export async function wijzigTransactie(id: number, t: TransactieInvoer): Promise<void> {
  // .select() geeft de gewijzigde rijen terug: 0 rijen = niet gevonden of niet van jou (RLS)
  const { data, error } = await supabase.from('transactie').update(transactieNaarRij(t)).eq('transactie_id', id).select('transactie_id');
  if (error) throw vertaalFout(error, 'wijzigTransactie');
  if (data.length === 0) throw new AppFout('Deze transactie werd niet gevonden.');
}

export async function verwijderTransactie(id: number): Promise<void> {
  const { data, error } = await supabase.from('transactie').delete().eq('transactie_id', id).select('transactie_id');
  if (error) throw vertaalFout(error, 'verwijderTransactie');
  if (data.length === 0) throw new AppFout('Deze transactie werd niet gevonden.');
}

// ---------- Overdracht (BR-04) ------------------------------------------------------
// Beide helften gaan in 1 INSERT naar de database: dat is 1 opdracht,
// dus ze lukken samen of mislukken samen (nooit maar een halve overdracht).

export async function voegOverdrachtToe(rijen: TransactieInvoer[]): Promise<void> {
  const { error } = await supabase.from('transactie').insert(rijen.map(transactieNaarRij));
  if (error) throw vertaalFout(error, 'voegOverdrachtToe');
}

// Meerdere transacties in 1 opdracht verwijderen (bv. de 2 helften van een overdracht)
export async function verwijderTransacties(ids: number[]): Promise<void> {
  const { data, error } = await supabase.from('transactie').delete().in('transactie_id', ids).select('transactie_id');
  if (error) throw vertaalFout(error, 'verwijderTransacties');
  if (data.length !== ids.length) throw new AppFout('Niet alle transacties werden gevonden. Vernieuw de pagina.');
}

// ---------- Budgetten schrijven ---------------------------------------------------

export async function voegBudgetToe(gebruikerId: string, b: BudgetInvoer): Promise<void> {
  const { error } = await supabase.from('budget').insert({
    gebruiker_id: gebruikerId,
    categorie_code: b.categorie_code,
    maand: b.maand,
    budgetbedrag: centenNaarDatabase(b.budgetCenten),
  });
  if (error?.code === '23505') throw new AppFout('Voor deze categorie bestaat al een budget in deze maand.');
  if (error) throw vertaalFout(error, 'voegBudgetToe');
}

export async function wijzigBudget(id: number, b: BudgetInvoer): Promise<void> {
  const { data, error } = await supabase
    .from('budget')
    .update({ categorie_code: b.categorie_code, maand: b.maand, budgetbedrag: centenNaarDatabase(b.budgetCenten) })
    .eq('budget_id', id)
    .select('budget_id');
  if (error?.code === '23505') throw new AppFout('Voor deze categorie bestaat al een budget in deze maand.');
  if (error) throw vertaalFout(error, 'wijzigBudget');
  if (data.length === 0) throw new AppFout('Dit budget werd niet gevonden.');
}

export async function verwijderBudget(id: number): Promise<void> {
  const { data, error } = await supabase.from('budget').delete().eq('budget_id', id).select('budget_id');
  if (error) throw vertaalFout(error, 'verwijderBudget');
  if (data.length === 0) throw new AppFout('Dit budget werd niet gevonden.');
}

// Kopieer de budgetten van de ene maand naar de andere. Budgetten die in de
// doelmaand al bestaan, blijven ongewijzigd. Geeft het aantal kopieën terug.
export async function kopieerBudgetten(gebruikerId: string, vanMaand: string, naarMaand: string): Promise<number> {
  const [bron, doel] = await Promise.all([haalBudgetten(vanMaand), haalBudgetten(naarMaand)]);
  const alAanwezig = new Set(doel.map((b) => b.categorie_code));
  const nieuw = bron
    .filter((b) => !alAanwezig.has(b.categorie_code))
    .map((b) => ({ gebruiker_id: gebruikerId, categorie_code: b.categorie_code, maand: naarMaand, budgetbedrag: centenNaarDatabase(b.budgetCenten) }));
  if (nieuw.length === 0) return 0;
  const { error } = await supabase.from('budget').insert(nieuw);
  if (error) throw vertaalFout(error, 'kopieerBudgetten');
  return nieuw.length;
}

// ---------- Rekeningen schrijven -------------------------------------------------

function rekeningFout(error: { code?: string; message?: string }, context: string): AppFout {
  if (error.code === '23505') return new AppFout('Je hebt al een rekening met deze naam.');
  if (error.code === '23503') return new AppFout('Deze rekening heeft nog transacties. Verplaats of verwijder eerst die transacties.');
  return vertaalFout(error, context);
}

export async function voegRekeningToe(gebruikerId: string, r: RekeningInvoer): Promise<void> {
  const { error } = await supabase.from('rekening').insert({ gebruiker_id: gebruikerId, ...r });
  if (error) throw rekeningFout(error, 'voegRekeningToe');
}

export async function wijzigRekening(id: number, r: RekeningInvoer): Promise<void> {
  const { data, error } = await supabase.from('rekening').update(r).eq('rekening_id', id).select('rekening_id');
  if (error) throw rekeningFout(error, 'wijzigRekening');
  if (data.length === 0) throw new AppFout('Deze rekening werd niet gevonden.');
}

export async function verwijderRekening(id: number): Promise<void> {
  const { data, error } = await supabase.from('rekening').delete().eq('rekening_id', id).select('rekening_id');
  if (error) throw rekeningFout(error, 'verwijderRekening');
  if (data.length === 0) throw new AppFout('Deze rekening werd niet gevonden.');
}

// ---------- Contactbericht ---------------------------------------------------------

// Iedereen (ook niet-ingelogd) mag een bericht sturen; niemand kan berichten
// lezen via de app (RLS: enkel INSERT). De beheerder leest ze in Supabase.
// Geen .select() na de insert: lezen mag immers niet.
export async function stuurContactbericht(b: ContactInvoer, gebruikerId: string | null): Promise<void> {
  const { error } = await supabase.from('contactbericht').insert({ ...b, gebruiker_id: gebruikerId });
  if (error) throw vertaalFout(error, 'stuurContactbericht');
}
