// Budgetten: per maand een budget per uitgavecategorie (CRUD) met BR-01.
import { vereisLogin } from '../lib/auth.ts';
import { AppFout, haalBudgetten, haalCategorieen, haalTransacties, kopieerBudgetten, verwijderBudget, voegBudgetToe, wijzigBudget } from '../lib/data.ts';
import { budgetStatus, verbruikVoorCategorie } from '../lib/budgetregels.ts';
import { budgetBlok, categorieOpties, legeStaat } from '../lib/componenten.ts';
import { centenNaarInvoer, eersteDag, eersteDagVolgendeMaand, huidigeMaand, toonEuro, toonMaand, vorigeMaand } from '../lib/geld.ts';
import { valideerBudget } from '../lib/validatie.ts';
import { bevestig, controleerConfiguratie, el, maandKnoppen, metBezigeKnop, toonKop, toonLaadFout, toonMelding, toonVeldFouten, veld, wisVeldFouten, zoek } from '../lib/ui.ts';
import type { Budget, Categorie } from '../lib/types.ts';

let gebruikerId = '';
let categorieen: Categorie[] = [];
let teWijzigenId: number | null = null;

const formulier = zoek<HTMLFormElement>('budget-form');
const maandVeld = zoek<HTMLInputElement>('maand');

const naamVan = (code: string) => categorieen.find((c) => c.categorie_code === code)?.categorienaam ?? code;

async function toonBudgetten(): Promise<void> {
  const maand = maandVeld.value;
  zoek('maand-naam').textContent = toonMaand(maand);
  // Volledige knoptekst (geen <span> erin: metBezigeKnop vervangt de tekst tijdelijk)
  zoek('kopieer').textContent = `Kopieer van ${toonMaand(vorigeMaand(maand))}`;

  const [budgetten, transacties] = await Promise.all([
    haalBudgetten(eersteDag(maand)),
    haalTransacties(eersteDag(maand), eersteDagVolgendeMaand(maand)),
  ]);

  const lijst = zoek('budget-lijst');
  if (budgetten.length === 0) {
    lijst.replaceChildren(legeStaat('Nog geen budgetten', `Stel links een budget in voor ${toonMaand(maand)}.`));
    return;
  }

  lijst.replaceChildren(
    ...budgetten
      .sort((a, b) => naamVan(a.categorie_code).localeCompare(naamVan(b.categorie_code)))
      .map((b) => {
        const wijzig = el('button', { klasse: 'knop-klein', tekst: 'Wijzigen', attrs: { type: 'button', 'aria-label': `Wijzigen: budget ${naamVan(b.categorie_code)}` } });
        wijzig.addEventListener('click', () => startWijzigen(b));
        const verwijder = el('button', { klasse: 'knop-gevaar', tekst: 'Verwijderen', attrs: { type: 'button', 'aria-label': `Verwijderen: budget ${naamVan(b.categorie_code)}` } });
        verwijder.addEventListener('click', () => void verwijderen(b));
        const resultaat = budgetStatus(verbruikVoorCategorie(transacties, b.categorie_code), b.budgetCenten);
        return budgetBlok(naamVan(b.categorie_code), b.budgetCenten, resultaat, [wijzig, verwijder]);
      }),
  );
}

function zetFormulierNieuw(): void {
  teWijzigenId = null;
  formulier.reset();
  wisVeldFouten(formulier);
  (formulier.elements.namedItem('maand') as HTMLInputElement).value = maandVeld.value;
  zoek('form-titel').textContent = 'Nieuw budget';
  zoek('annuleer-wijzigen').classList.add('hidden');
}

function startWijzigen(b: Budget): void {
  teWijzigenId = b.budget_id;
  wisVeldFouten(formulier);
  (formulier.elements.namedItem('categorie') as HTMLSelectElement).value = b.categorie_code;
  (formulier.elements.namedItem('maand') as HTMLInputElement).value = b.maand.slice(0, 7);
  (formulier.elements.namedItem('bedrag') as HTMLInputElement).value = centenNaarInvoer(b.budgetCenten);
  zoek('form-titel').textContent = 'Budget wijzigen';
  zoek('annuleer-wijzigen').classList.remove('hidden');
  formulier.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function opslaan(): Promise<void> {
  const resultaat = valideerBudget(
    { categorie: veld(formulier, 'categorie'), maand: veld(formulier, 'maand'), bedrag: veld(formulier, 'bedrag') },
    categorieen,
  );
  if (!resultaat.waarde) {
    toonVeldFouten(formulier, resultaat.fouten);
    return;
  }
  const wasWijziging = teWijzigenId !== null;
  if (teWijzigenId === null) await voegBudgetToe(gebruikerId, resultaat.waarde);
  else await wijzigBudget(teWijzigenId, resultaat.waarde);

  // Toon de maand waarvoor het budget werd opgeslagen
  maandVeld.value = resultaat.waarde.maand.slice(0, 7);
  zetFormulierNieuw();
  await toonBudgetten();
  toonMelding(wasWijziging ? 'Budget gewijzigd.' : 'Budget opgeslagen.', 'succes');
}

// Kopieer de budgetten van de vorige maand naar de gekozen maand.
// Budgetten die al bestaan in de gekozen maand blijven ongewijzigd.
async function kopieerVorigeMaand(): Promise<void> {
  const maand = maandVeld.value;
  const vorige = vorigeMaand(maand);
  const aantal = await kopieerBudgetten(gebruikerId, eersteDag(vorige), eersteDag(maand));
  await toonBudgetten();
  if (aantal === 0) toonMelding(`Niets te kopiëren: ${toonMaand(vorige)} heeft geen budgetten die nog ontbreken in ${toonMaand(maand)}.`, 'info');
  else toonMelding(`${aantal} ${aantal === 1 ? 'budget' : 'budgetten'} gekopieerd van ${toonMaand(vorige)}.`, 'succes');
}

async function verwijderen(b: Budget): Promise<void> {
  const ok = await bevestig('Budget verwijderen?', `Het budget van ${toonEuro(b.budgetCenten)} voor ${naamVan(b.categorie_code)} wordt verwijderd. Je transacties blijven bestaan.`, 'Verwijderen');
  if (!ok) return;
  try {
    await verwijderBudget(b.budget_id);
    if (teWijzigenId === b.budget_id) zetFormulierNieuw();
    await toonBudgetten();
    toonMelding('Budget verwijderd.', 'succes');
  } catch (fout) {
    toonMelding(fout instanceof AppFout ? fout.message : 'Verwijderen is niet gelukt.', 'fout');
  }
}

async function start(): Promise<void> {
  if (!controleerConfiguratie()) return;
  try {
    const { profiel } = await vereisLogin();
    gebruikerId = profiel.gebruiker_id;
    toonKop('budgetten', profiel);
    categorieen = await haalCategorieen();
    categorieOpties(formulier.elements.namedItem('categorie') as HTMLSelectElement, categorieen, true);
    maandVeld.value = huidigeMaand();
    maandKnoppen(maandVeld);
    zetFormulierNieuw();
    await toonBudgetten();
  } catch (fout) {
    toonLaadFout(fout);
    return;
  }

  maandVeld.addEventListener('change', () => {
    if (!maandVeld.value) return;
    if (teWijzigenId === null) (formulier.elements.namedItem('maand') as HTMLInputElement).value = maandVeld.value;
    toonBudgetten().catch(toonLaadFout);
  });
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
  const kopieerKnop = zoek<HTMLButtonElement>('kopieer');
  kopieerKnop.addEventListener('click', () => {
    void metBezigeKnop(kopieerKnop, async () => {
      try {
        await kopieerVorigeMaand();
      } catch (fout) {
        toonMelding(fout instanceof AppFout ? fout.message : 'Kopiëren is niet gelukt.', 'fout');
      }
    });
  });
}

void start();
