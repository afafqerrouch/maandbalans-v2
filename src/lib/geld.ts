// Bedragen en datums.
//
// Waarom centen? In JavaScript is 0.1 + 0.2 = 0.30000000000000004.
// Met gehele getallen (centen) is 10 + 20 altijd exact 30.

const euroFormaat = new Intl.NumberFormat('nl-BE', { style: 'currency', currency: 'EUR' });
const maandFormaat = new Intl.DateTimeFormat('nl-BE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const datumFormaat = new Intl.DateTimeFormat('nl-BE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });

export const MAX_CENTEN = 9_999_999_999; // NUMERIC(10,2): hoogstens 99.999.999,99

// "12,50" of "12.50" -> 1250. Ongeldige tekst -> null.
// Maximaal 2 cijfers na de komma (de database zou meer cijfers stilletjes afronden).
export function tekstNaarCenten(tekst: string): number | null {
  const schoon = tekst.trim();
  if (!/^\d{1,8}([.,]\d{1,2})?$/.test(schoon)) {
    return null;
  }
  const [euro, decimalen = ''] = schoon.split(/[.,]/);
  return Number(euro) * 100 + Number(decimalen.padEnd(2, '0'));
}

// Waarde uit de database (bv. 64.35 of "64.35") -> 6435
export function databaseNaarCenten(waarde: number | string): number {
  return Math.round(Number(waarde) * 100);
}

// 6435 -> "64.35" (tekst, zodat er geen afrondingsfout in kan sluipen)
export function centenNaarDatabase(centen: number): string {
  const euro = Math.floor(centen / 100);
  const rest = String(centen % 100).padStart(2, '0');
  return `${euro}.${rest}`;
}

// 6435 -> "€ 64,35"
export function toonEuro(centen: number): string {
  return euroFormaat.format(centen / 100);
}

// 6435 -> "64,35" (om in een invoerveld te zetten)
export function centenNaarInvoer(centen: number): string {
  return centenNaarDatabase(centen).replace('.', ',');
}

// ---------- Datums -------------------------------------------------------

// Vandaag als 'JJJJ-MM-DD' (lokale tijd)
export function vandaag(): string {
  const nu = new Date();
  const maand = String(nu.getMonth() + 1).padStart(2, '0');
  const dag = String(nu.getDate()).padStart(2, '0');
  return `${nu.getFullYear()}-${maand}-${dag}`;
}

// Huidige maand als 'JJJJ-MM' (formaat van <input type="month">)
export function huidigeMaand(): string {
  return vandaag().slice(0, 7);
}

// '2026-11' -> '2026-11-01'
export function eersteDag(maand: string): string {
  return `${maand}-01`;
}

// '2026-11' -> '2026-12-01' ; '2026-12' -> '2027-01-01'
export function eersteDagVolgendeMaand(maand: string): string {
  const [jaar, nummer] = maand.split('-').map(Number);
  return nummer === 12 ? `${jaar + 1}-01-01` : `${jaar}-${String(nummer + 1).padStart(2, '0')}-01`;
}

// '2026-11' -> '2026-11-30' ; '2028-02' -> '2028-02-29' (schrikkeljaar)
export function laatsteDag(maand: string): string {
  const d = new Date(`${eersteDagVolgendeMaand(maand)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Een maand die de gebruiker getypt heeft -> 'JJJJ-MM', of null als het geen maand is.
// Nodig voor Firefox en Safari op Mac: die kennen <input type="month"> niet en tonen
// een gewoon tekstvak. Aanvaard: '2026-12', '2026-1', '12/2026', '12-2026', '12.2026',
// 'december 2026', 'dec 2026', 'dec. 2026'.
const MAANDNAMEN = ['jan', 'feb', 'maa', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

export function leesMaand(tekst: string): string | null {
  const t = tekst.trim().toLowerCase();
  const maak = (jaar: number, nummer: number) =>
    nummer >= 1 && nummer <= 12 && jaar >= 1900 && jaar <= 2100 ? `${jaar}-${String(nummer).padStart(2, '0')}` : null;

  let m = /^(\d{4})-(\d{1,2})$/.exec(t);
  if (m) return maak(Number(m[1]), Number(m[2]));
  m = /^(\d{1,2})[/.\-\s](\d{4})$/.exec(t);
  if (m) return maak(Number(m[2]), Number(m[1]));
  m = /^([a-zë]{3,})\.?\s+(\d{4})$/.exec(t);
  if (m) {
    const naam = m[1] === 'mrt' ? 'maa' : m[1].slice(0, 3);
    const index = MAANDNAMEN.indexOf(naam);
    return index === -1 ? null : maak(Number(m[2]), index + 1);
  }
  return null;
}

// '2026-12' -> '2027-01'
export function volgendeMaand(maand: string): string {
  return eersteDagVolgendeMaand(maand).slice(0, 7);
}

// '2026-01' -> '2025-12'
export function vorigeMaand(maand: string): string {
  const [jaar, m] = maand.split('-').map(Number);
  return m === 1 ? `${jaar - 1}-12` : `${jaar}-${String(m - 1).padStart(2, '0')}`;
}

// '2026-11' of '2026-11-01' -> 'november 2026'
export function toonMaand(maand: string): string {
  return maandFormaat.format(new Date(`${maand.slice(0, 7)}-01T00:00:00Z`));
}

// '2026-11-08' -> '08/11/2026'
export function toonDatum(datum: string): string {
  return datumFormaat.format(new Date(`${datum}T00:00:00Z`));
}

// Is dit een echte datum? ('2026-02-30' bestaat niet)
export function isGeldigeDatum(datum: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) {
    return false;
  }
  const d = new Date(`${datum}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === datum;
}
