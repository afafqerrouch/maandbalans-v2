// Onderdelen die op meer dan één pagina terugkomen (minder herhaling, PDF §6.2).

import { isOverdracht, type BudgetResultaat, type BudgetStatus } from './budgetregels.ts';
import { toonDatum, toonEuro } from './geld.ts';
import type { Categorie, Transactie } from './types.ts';
import { el } from './ui.ts';

const statusTekst: Record<BudgetStatus, string> = {
  ok: 'Binnen budget',
  waarschuwing: 'Bijna op',
  overschreden: 'Overschreden',
};
const statusKleur: Record<BudgetStatus, { tekst: string; balk: string }> = {
  ok: { tekst: 'text-goed', balk: 'bg-goed' },
  waarschuwing: { tekst: 'text-accent', balk: 'bg-accent' },
  overschreden: { tekst: 'text-fout', balk: 'bg-fout' },
};

// Eén budget met naam, voortgangsbalk en status (BR-01)
export function budgetBlok(categorienaam: string, budgetCenten: number, resultaat: BudgetResultaat, acties: HTMLElement[] = []): HTMLElement {
  const kleur = statusKleur[resultaat.status];
  const breedte = Math.min(resultaat.procent, 100);
  const resterend = budgetCenten - resultaat.verbruiktCenten;

  return el('li', { klasse: 'space-y-2' }, [
    el('div', { klasse: 'flex flex-wrap items-baseline gap-x-3 gap-y-1' }, [
      el('span', { klasse: 'font-semibold', tekst: categorienaam }),
      el('span', { klasse: `text-sm ${kleur.tekst}`, tekst: `${statusTekst[resultaat.status]} · ${resultaat.procent.toLocaleString('nl-BE')} %` }),
      el('span', { klasse: 'ml-auto text-sm text-grijs tabular-nums', tekst: `${toonEuro(resultaat.verbruiktCenten)} van ${toonEuro(budgetCenten)}` }),
    ]),
    el(
      'div',
      {
        klasse: 'balk',
        attrs: { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(breedte)), 'aria-label': `Verbruik ${categorienaam}` },
      },
      [el('div', { klasse: `balk-vulling ${kleur.balk}`, attrs: { style: `width: ${breedte}%` } })],
    ),
    el('div', { klasse: 'flex flex-wrap items-center gap-2' }, [
      el('span', {
        klasse: 'text-sm text-grijs',
        tekst: resterend >= 0 ? `Nog ${toonEuro(resterend)} over` : `${toonEuro(-resterend)} te veel uitgegeven`,
      }),
      el('span', { klasse: 'ml-auto flex gap-1' }, acties),
    ]),
  ]);
}

// Eén transactie in een lijst; werkt op smartphone én desktop (geen brede tabel nodig)
export function transactieRij(t: Transactie, categorie: Categorie | undefined, acties: HTMLElement[] = []): HTMLElement {
  const isInkomst = categorie?.type === 'inkomst';
  // Smartphone: omschrijving op een eigen regel, bedrag + knoppen eronder. Groter scherm: alles op 1 regel.
  return el('li', { klasse: 'flex flex-wrap items-center gap-x-4 gap-y-1 py-3' }, [
    el('div', { klasse: 'min-w-0 basis-full sm:basis-0 sm:flex-1' }, [
      el('p', { klasse: 'truncate font-medium', tekst: t.omschrijving }),
      el('p', { klasse: 'text-sm text-grijs', tekst: `${toonDatum(t.datum)} · ${categorie?.categorienaam ?? t.categorie_code}` }),
    ]),
    el('p', {
      klasse: `font-semibold tabular-nums ${isInkomst ? 'text-goed' : 'text-wit'}`,
      tekst: `${isInkomst ? '+' : '−'} ${toonEuro(t.bedragCenten)}`,
    }),
    acties.length > 0 ? el('div', { klasse: 'ml-auto flex gap-1 sm:ml-0' }, acties) : '',
  ]);
}

// Lege toestand: titel + uitleg + eventueel een knop.
// Een <li>, want ze komt altijd in een lijst (<ul>) in de plaats van de rijen.
export function legeStaat(titel: string, uitleg: string, knop?: HTMLElement): HTMLElement {
  return el('li', { klasse: 'rounded-xl border border-dashed border-rand px-4 py-10 text-center' }, [
    el('p', { klasse: 'font-semibold', tekst: titel }),
    el('p', { klasse: 'mt-1 text-sm text-grijs', tekst: uitleg }),
    ...(knop ? [el('div', { klasse: 'mt-4' }, [knop])] : []),
  ]);
}

// <option>-lijst met categorieën, gegroepeerd per type.
// De overdracht-categorieën (BR-04) maakt enkel de knop op het dashboard aan,
// daarom staan ze standaard niet in de lijst (wel in de filter: metOverdracht).
export function categorieOpties(select: HTMLSelectElement, alleCategorieen: Categorie[], enkelUitgaven = false, eersteOptie = 'Kies een categorie', metOverdracht = false): void {
  const categorieen = metOverdracht ? alleCategorieen : alleCategorieen.filter((c) => !isOverdracht(c.categorie_code));
  const groepen: [string, Categorie[]][] = [
    ['Uitgaven', categorieen.filter((c) => c.type === 'uitgave')],
    ...(enkelUitgaven ? [] : ([['Inkomsten', categorieen.filter((c) => c.type === 'inkomst')]] as [string, Categorie[]][])),
  ];
  select.replaceChildren(
    el('option', { tekst: eersteOptie, attrs: { value: '' } }),
    ...groepen.map(([label, lijst]) =>
      el('optgroup', { attrs: { label } }, lijst.map((c) => el('option', { tekst: c.categorienaam, attrs: { value: c.categorie_code } }))),
    ),
  );
}
