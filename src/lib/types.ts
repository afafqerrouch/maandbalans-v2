// Gegevensmodellen van de app.
// Elke interface hoort bij een tabel uit database/01_schema.sql.
// Enige bewuste verschil: bedragen bewaren we in de app als CENTEN
// (gehele getallen), in de database als NUMERIC(10,2) in euro.

export type CategorieType = 'inkomst' | 'uitgave';
export type RekeningType = 'zicht' | 'spaar';

// tabel gebruiker (e-mail en wachtwoord staan in Supabase Auth)
export interface Gebruiker {
  gebruiker_id: string; // UUID = id van het account in Supabase Auth
  voornaam: string;
  achternaam: string;
}

// tabel rekening
export interface Rekening {
  rekening_id: number;
  gebruiker_id: string;
  rekeningnaam: string;
  rekeningtype: RekeningType;
}

// tabel categorie
export interface Categorie {
  categorie_code: string; // bv. 'BOO'
  categorienaam: string; // bv. 'Boodschappen'
  type: CategorieType;
}

// tabel transactie
export interface Transactie {
  transactie_id: number;
  rekening_id: number;
  categorie_code: string;
  datum: string; // 'JJJJ-MM-DD'
  omschrijving: string;
  bedragCenten: number; // altijd positief; plus of min volgt uit categorie.type
}

// tabel budget
export interface Budget {
  budget_id: number;
  gebruiker_id: string;
  categorie_code: string;
  maand: string; // altijd de 1e van de maand: 'JJJJ-MM-01'
  budgetCenten: number;
}

// Wat een formulier aanlevert om een transactie op te slaan (nog zonder id)
export interface TransactieInvoer {
  rekening_id: number;
  categorie_code: string;
  datum: string;
  omschrijving: string;
  bedragCenten: number;
}

// Wat een formulier aanlevert om een budget op te slaan (nog zonder id)
export interface BudgetInvoer {
  categorie_code: string;
  maand: string;
  budgetCenten: number;
}

// Wat het rekeningformulier aanlevert
export interface RekeningInvoer {
  rekeningnaam: string;
  rekeningtype: RekeningType;
}

// tabel contactbericht (zonder id en tijdstip: die vult de database in)
export interface ContactInvoer {
  naam: string;
  email: string;
  onderwerp: Onderwerp;
  bericht: string;
}
export type Onderwerp = 'vraag' | 'probleem' | 'account' | 'suggestie';
