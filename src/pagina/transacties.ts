// Transacties: toevoegen, raadplegen, wijzigen, verwijderen (CRUD),
// zoeken en filteren, en BR-03 (controle bij invoer).
import { vereisLogin } from '../lib/auth.ts';
import { downloadTekst, maakCsv } from '../lib/export.ts';
import { AppFout, haalBudgetten, haalCategorieen, haalRekeningen, haalTransacties, verwijderTransactie, verwijderTransacties, voegTransactieToe, wijzigTransactie } from '../lib/data.ts';
import { berekenTotalen, controleerOverschrijding, isOverdracht, typeVan, zoekPartner } from '../lib/budgetregels.ts';
import { categorieOpties, legeStaat, transactieRij } from '../lib/componenten.ts';
import { centenNaarInvoer, huidigeMaand, leesMaand, toonEuro, toonMaand, vandaag } from '../lib/geld.ts';
import { valideerTransactie } from '../lib/validatie.ts';
import { bevestig, controleerConfiguratie, el, maandKnoppen, metBezigeKnop, toonKop, toonLaadFout, toonMelding, toonVeldFouten, veld, wisVeldFouten, zoek } from '../lib/ui.ts';
import type { Budget, Categorie, Rekening, Transactie, TransactieInvoer } from '../lib/types.ts';

// Toestand van de pagina
let categorieen: Categorie[] = [];
let rekeningen: Rekening[] = [];
let transacties: Transactie[] = [];
let budgetten: Budget[] = [];
let teWijzigenId: number | null = null; // null = nieuwe transactie

const formulier = zoek<HTMLFormElement>('transactie-form');
const filterForm = zoek<HTMLFormElement>('filter-form');

const categorieVan = (code: string) => categorieen.find((c) => c.categorie_code === code);

// ---------- Lijst + zoeken en filteren --------------------------------------------

function gefilterdeTransacties(): Transactie[] {
  const zoekterm = veld(filterForm, 'zoek').trim().toLowerCase();
  const maand = leesMaand(veld(filterForm, 'maand')) ?? ''; // '' = alle maanden (ook tijdens het typen van een onvolledige maand)
  const type = veld(filterForm, 'type');
  const categorie = veld(filterForm, 'categorie');

  return transacties.filter(
    (t) =>
      (zoekterm === '' || t.omschrijving.toLowerCase().includes(zoekterm)) &&
      (maand === '' || t.datum.startsWith(maand)) &&
      (type === '' || typeVan(t.categorie_code, categorieen) === type) &&
      (categorie === '' || t.categorie_code === categorie),
  );
}

function toonLijst(): void {
  const lijst = gefilterdeTransacties();
  const ul = zoek('transactie-lijst');

  // Zelfde berekening als het dashboard (BR-02): een overdracht (BR-04) telt niet als inkomst of uitgave
  const totalen = berekenTotalen(lijst, categorieen);
  const overgezet = totalen.overdrachtInCenten - totalen.overdrachtUitCenten;
  zoek('lijst-samenvatting').textContent =
    `${lijst.length} ${lijst.length === 1 ? 'transactie' : 'transacties'} · in ${toonEuro(totalen.inkomstenCenten)} · uit ${toonEuro(totalen.uitgavenCenten)}` +
    (overgezet !== 0 ? ` · overgezet ${overgezet > 0 ? '+' : '−'} ${toonEuro(Math.abs(overgezet))}` : '');

  if (lijst.length === 0) {
    const geenGegevens = transacties.length === 0;
    ul.replaceChildren(
      legeStaat(
        geenGegevens ? 'Nog geen transacties' : 'Geen transacties gevonden',
        geenGegevens ? 'Voeg links je eerste inkomst of uitgave toe.' : 'Pas je zoekterm of filters aan, of wis de filters.',
      ),
    );
    return;
  }

  ul.replaceChildren(
    ...lijst.map((t) => {
      const verwijder = el('button', { klasse: 'knop-gevaar', tekst: 'Verwijderen', attrs: { type: 'button', 'aria-label': `Verwijderen: ${t.omschrijving}` } });
      // Een overdracht (BR-04) wijzig je niet; verwijderen haalt beide helften weg.
      if (isOverdracht(t.categorie_code)) {
        verwijder.addEventListener('click', () => void verwijderOverdracht(t));
        return transactieRij(t, categorieVan(t.categorie_code), [verwijder]);
      }
      verwijder.addEventListener('click', () => void verwijderen(t));
      const wijzig = el('button', { klasse: 'knop-klein', tekst: 'Wijzigen', attrs: { type: 'button', 'aria-label': `Wijzigen: ${t.omschrijving}` } });
      wijzig.addEventListener('click', () => startWijzigen(t));
      return transactieRij(t, categorieVan(t.categorie_code), [wijzig, verwijder]);
    }),
  );
}

// ---------- Formulier: nieuw en wijzigen ---------------------------------------------

function zetFormulierNieuw(): void {
  teWijzigenId = null;
  formulier.reset();
  wisVeldFouten(formulier);
  (formulier.elements.namedItem('datum') as HTMLInputElement).value = vandaag();
  (formulier.elements.namedItem('rekening') as HTMLSelectElement).value = String(rekeningen[0]?.rekening_id ?? '');
  zoek('form-titel').textContent = 'Nieuwe transactie';
  zoek('annuleer-wijzigen').classList.add('hidden');
}

function startWijzigen(t: Transactie): void {
  teWijzigenId = t.transactie_id;
  wisVeldFouten(formulier);
  (formulier.elements.namedItem('datum') as HTMLInputElement).value = t.datum;
  (formulier.elements.namedItem('omschrijving') as HTMLInputElement).value = t.omschrijving;
  (formulier.elements.namedItem('bedrag') as HTMLInputElement).value = centenNaarInvoer(t.bedragCenten);
  (formulier.elements.namedItem('categorie') as HTMLSelectElement).value = t.categorie_code;
  (formulier.elements.namedItem('rekening') as HTMLSelectElement).value = String(t.rekening_id);
  zoek('form-titel').textContent = 'Transactie wijzigen';
  zoek('annuleer-wijzigen').classList.remove('hidden');
  formulier.scrollIntoView({ behavior: 'smooth', block: 'start' });
  (formulier.elements.namedItem('omschrijving') as HTMLInputElement).focus();
}

// BR-03: gaat deze uitgave over het budget van haar categorie en maand?
async function magOpslaan(invoer: TransactieInvoer): Promise<boolean> {
  if (typeVan(invoer.categorie_code, categorieen) !== 'uitgave') return true;

  const maand = invoer.datum.slice(0, 7);
  const budget = budgetten.find((b) => b.categorie_code === invoer.categorie_code && b.maand.startsWith(maand));
  if (!budget) return true;

  const reedsVerbruikt = transacties
    .filter((t) => t.categorie_code === invoer.categorie_code && t.datum.startsWith(maand) && t.transactie_id !== teWijzigenId)
    .reduce((som, t) => som + t.bedragCenten, 0);

  const controle = controleerOverschrijding(budget.budgetCenten, reedsVerbruikt, invoer.bedragCenten);
  if (!controle.overschrijdt) return true;

  const naam = categorieVan(invoer.categorie_code)?.categorienaam ?? invoer.categorie_code;
  return bevestig(
    'Budget overschreden',
    `Met deze uitgave ga je ${toonEuro(controle.tekortCenten)} boven je budget voor ${naam} (${toonEuro(budget.budgetCenten)}) in ${toonMaand(maand)}. Wil je ze toch opslaan?`,
    'Toch opslaan',
  );
}

async function opslaan(): Promise<void> {
  const resultaat = valideerTransactie(
    {
      datum: veld(formulier, 'datum'),
      omschrijving: veld(formulier, 'omschrijving'),
      bedrag: veld(formulier, 'bedrag'),
      categorie: veld(formulier, 'categorie'),
      rekening: veld(formulier, 'rekening'),
    },
    categorieen,
    rekeningen,
  );
  if (!resultaat.waarde) {
    toonVeldFouten(formulier, resultaat.fouten);
    return;
  }
  if (!(await magOpslaan(resultaat.waarde))) {
    toonMelding('Niet opgeslagen.', 'info');
    return;
  }

  const wasWijziging = teWijzigenId !== null;
  if (teWijzigenId === null) await voegTransactieToe(resultaat.waarde);
  else await wijzigTransactie(teWijzigenId, resultaat.waarde);

  transacties = await haalTransacties();
  zetFormulierNieuw();
  toonLijst();
  toonMelding(wasWijziging ? 'Transactie gewijzigd.' : 'Transactie toegevoegd.', 'succes');
}

// Overdracht ongedaan maken: beide helften samen verwijderen (zie BR-04)
async function verwijderOverdracht(t: Transactie): Promise<void> {
  const partner = zoekPartner(t, transacties);
  const ids = partner ? [t.transactie_id, partner.transactie_id] : [t.transactie_id];
  const ok = await bevestig(
    'Overdracht ongedaan maken?',
    partner
      ? `Beide delen van deze overdracht van ${toonEuro(t.bedragCenten)} worden verwijderd. Het bedrag gaat terug naar de vorige maand.`
      : `"${t.omschrijving}" van ${toonEuro(t.bedragCenten)} wordt definitief verwijderd.`,
    'Verwijderen',
  );
  if (!ok) return;
  try {
    await verwijderTransacties(ids);
    transacties = transacties.filter((x) => !ids.includes(x.transactie_id));
    toonLijst();
    toonMelding('Overdracht ongedaan gemaakt.', 'succes');
  } catch (fout) {
    toonMelding(fout instanceof AppFout ? fout.message : 'Verwijderen is niet gelukt.', 'fout');
  }
}

async function verwijderen(t: Transactie): Promise<void> {
  const ok = await bevestig('Transactie verwijderen?', `"${t.omschrijving}" van ${toonEuro(t.bedragCenten)} wordt definitief verwijderd.`, 'Verwijderen');
  if (!ok) return;
  try {
    await verwijderTransactie(t.transactie_id);
    if (teWijzigenId === t.transactie_id) zetFormulierNieuw();
    transacties = transacties.filter((x) => x.transactie_id !== t.transactie_id);
    toonLijst();
    toonMelding('Transactie verwijderd.', 'succes');
  } catch (fout) {
    toonMelding(fout instanceof AppFout ? fout.message : 'Verwijderen is niet gelukt.', 'fout');
  }
}

// ---------- Opstarten ---------------------------------------------------------------

async function start(): Promise<void> {
  if (!controleerConfiguratie()) return;
  try {
    const { profiel } = await vereisLogin();
    toonKop('transacties', profiel);

    [categorieen, rekeningen, transacties, budgetten] = await Promise.all([haalCategorieen(), haalRekeningen(), haalTransacties(), haalBudgetten()]);

    categorieOpties(formulier.elements.namedItem('categorie') as HTMLSelectElement, categorieen);
    categorieOpties(filterForm.elements.namedItem('categorie') as HTMLSelectElement, categorieen, false, 'Alle', true);
    (formulier.elements.namedItem('rekening') as HTMLSelectElement).replaceChildren(
      ...rekeningen.map((r) => el('option', { tekst: `${r.rekeningnaam} (${r.rekeningtype})`, attrs: { value: String(r.rekening_id) } })),
    );
    (filterForm.elements.namedItem('maand') as HTMLInputElement).value = huidigeMaand();
    maandKnoppen(filterForm.elements.namedItem('maand') as HTMLInputElement, true, true); // eigen rij: pijlen met tekst, maand goed leesbaar; leeg = alle maanden

    zetFormulierNieuw();
    toonLijst();
    if (rekeningen.length === 0) toonMelding('Je hebt nog geen rekening. Voeg eerst een rekening toe via "Rekeningen".', 'info');
  } catch (fout) {
    toonLaadFout(fout);
    return;
  }

  formulier.addEventListener('submit', (e) => {
    e.preventDefault();
    const knop = formulier.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    void metBezigeKnop(knop, async () => {
      try {
        await opslaan();
      } catch (fout) {
        toonMelding(fout instanceof AppFout ? fout.message : 'Opslaan is niet gelukt.', 'fout');
      }
    });
  });
  zoek('annuleer-wijzigen').addEventListener('click', zetFormulierNieuw);

  filterForm.addEventListener('input', toonLijst);
  filterForm.addEventListener('submit', (e) => e.preventDefault());
  // Exporteer precies wat nu in de lijst staat (zoekterm en filters tellen mee)
  zoek('exporteer').addEventListener('click', () => {
    const lijst = gefilterdeTransacties();
    if (lijst.length === 0) {
      toonMelding('Er zijn geen transacties om te exporteren. Pas je filters aan.', 'info');
      return;
    }
    const maand = leesMaand(veld(filterForm, 'maand')) ?? 'alle-maanden';
    downloadTekst(`maandbalans-${maand}.csv`, maakCsv(lijst, categorieen, rekeningen));
    toonMelding(`${lijst.length} ${lijst.length === 1 ? 'transactie' : 'transacties'} geëxporteerd.`, 'succes');
  });

  zoek('wis-filters').addEventListener('click', () => {
    filterForm.reset(); // alle filters leeg, ook de maand = alle maanden
    toonLijst();
  });
}

void start();
