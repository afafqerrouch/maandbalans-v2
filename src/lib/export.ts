// Export van transacties naar een CSV-bestand dat Excel (Belgische instellingen) meteen goed opent:
// puntkomma als scheidingsteken, komma in bedragen, UTF-8 met BOM zodat é en € juist tonen.

import { toonDatum } from './geld.ts';
import type { Categorie, Rekening, Transactie } from './types.ts';

// Eén cel veilig maken:
// - aanhalingstekens verdubbelen en alles tussen aanhalingstekens zetten (puntkomma's in tekst)
// - tekst die begint met = + - @ krijgt een ' ervoor, anders voert Excel ze uit als formule
//   ("CSV-injectie": een omschrijving zoals =HYPERLINK(...) mag nooit een formule worden)
//   Een gewoon (negatief) getal zoals -64,35 blijft wel een getal.
export function csvCel(waarde: string): string {
  const isGetal = /^-?\d+(,\d+)?$/.test(waarde);
  const veilig = !isGetal && /^[=+\-@\t\r]/.test(waarde) ? `'${waarde}` : waarde;
  return `"${veilig.replaceAll('"', '""')}"`;
}

// Centen -> '1234,56' (zonder euroteken, zodat Excel er een getal van maakt)
function bedragVoorCsv(centen: number): string {
  return (centen / 100).toFixed(2).replace('.', ',');
}

export function maakCsv(transacties: Transactie[], categorieen: Categorie[], rekeningen: Rekening[]): string {
  const kop = ['Datum', 'Omschrijving', 'Categorie', 'Type', 'Rekening', 'Bedrag (EUR)'];
  const regels = transacties.map((t) => {
    const categorie = categorieen.find((c) => c.categorie_code === t.categorie_code);
    const rekening = rekeningen.find((r) => r.rekening_id === t.rekening_id);
    const teken = categorie?.type === 'inkomst' ? '' : '-';
    return [
      toonDatum(t.datum),
      t.omschrijving,
      categorie?.categorienaam ?? t.categorie_code,
      categorie?.type ?? '',
      rekening?.rekeningnaam ?? '',
      `${teken}${bedragVoorCsv(t.bedragCenten)}`,
    ]
      .map(csvCel)
      .join(';');
  });
  return '﻿' + [kop.map(csvCel).join(';'), ...regels].join('\r\n') + '\r\n';
}

// Laat de browser het bestand downloaden (niets gaat naar een server)
export function downloadTekst(bestandsnaam: string, inhoud: string): void {
  const blob = new Blob([inhoud], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = bestandsnaam;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
