// Dashboard: statistieken van de gekozen maand, berekend uit de opgeslagen
// gegevens van de ingelogde gebruiker (niets is vast ingetypt).
import { vereisLogin } from '../lib/auth.ts';
import { AppFout, haalBudgetten, haalCategorieen, haalRekeningen, haalTransacties, verwijderTransacties, voegOverdrachtToe } from '../lib/data.ts';
import { berekenTotalen, budgetStatus, maakOverdracht, OVERDRACHT_IN, teOverdragen, typeVan, uitgavenPerCategorie, verbruikVoorCategorie, zoekPartner } from '../lib/budgetregels.ts';
import { budgetBlok, legeStaat, transactieRij } from '../lib/componenten.ts';
import { eersteDag, eersteDagVolgendeMaand, huidigeMaand, toonEuro, toonMaand, vorigeMaand } from '../lib/geld.ts';
import { bevestig, controleerConfiguratie, el, metBezigeKnop, toonKop, maandKnoppen, toonLaadFout, toonMelding, zoek } from '../lib/ui.ts';
import type { Categorie, Rekening, Transactie } from '../lib/types.ts';

let categorieen: Categorie[] = [];
let rekeningen: Rekening[] = [];

// ---------- BR-04: overschot van de vorige maand overzetten (knop) ------------------

function toon(id: string, zichtbaar: boolean, flex = false): void {
  const blok = zoek(id);
  blok.classList.toggle('hidden', !zichtbaar);
  if (flex) blok.classList.toggle('flex', zichtbaar);
}

function toonOverdracht(maand: string, dezeMaand: Transactie[], vorige: Transactie[]): void {
  const vanMaand = vorigeMaand(maand);
  // Niet naar een maand in de toekomst overzetten
  const magOverzetten = maand <= huidigeMaand() && rekeningen.length > 0;
  const bedrag = magOverzetten ? teOverdragen(vorige, categorieen) : 0;

  // Al gedaan? Dan zijn er OVV-transacties in deze maand, met hun partner in de vorige maand.
  const binnen = dezeMaand.filter((t) => t.categorie_code === OVERDRACHT_IN);
  const paren = binnen.map((t) => [t, zoekPartner(t, vorige)] as const).filter(([, p]) => p !== undefined);
  const gedaanCenten = paren.reduce((som, [t]) => som + t.bedragCenten, 0);

  toon('overdracht', bedrag > 0 || paren.length > 0);
  toon('overdracht-voorstel', bedrag > 0);
  toon('overdracht-gedaan', paren.length > 0, true);

  if (bedrag > 0) {
    zoek('overdracht-tekst').textContent =
      `In ${toonMaand(vanMaand)} bleef ${toonEuro(bedrag)} over. Wil je dat naar ${toonMaand(maand)} overzetten? ` +
      `Dan komt ${toonMaand(vanMaand)} op ${toonEuro(0)}.`;
    zoek('overdracht-knop').textContent = `Zet ${toonEuro(bedrag)} over naar ${toonMaand(maand)}`;
    // Rekening kiezen is enkel nodig als je er meer dan 1 hebt
    const keuze = zoek<HTMLSelectElement>('overdracht-rekening');
    keuze.replaceChildren(...rekeningen.map((r) => el('option', { tekst: r.rekeningnaam, attrs: { value: String(r.rekening_id) } })));
    keuze.value = String((rekeningen.find((r) => r.rekeningtype === 'zicht') ?? rekeningen[0]).rekening_id);
    toon('overdracht-rekening-label', rekeningen.length > 1);
    zoek<HTMLButtonElement>('overdracht-knop').onclick = (e) =>
      void overzetten(e.currentTarget as HTMLButtonElement, maand, Number(keuze.value), bedrag);
  }

  if (paren.length > 0) {
    zoek('overdracht-gedaan-tekst').textContent = `${toonEuro(gedaanCenten)} overgezet van ${toonMaand(vanMaand)}.`;
    const ids = paren.flatMap(([t, p]) => [t.transactie_id, p!.transactie_id]);
    zoek<HTMLButtonElement>('overdracht-ongedaan').onclick = (e) =>
      void ongedaanMaken(e.currentTarget as HTMLButtonElement, maand, ids, gedaanCenten);
  }
}

async function overzetten(knop: HTMLButtonElement, maand: string, rekeningId: number, centen: number): Promise<void> {
  const vanMaand = vorigeMaand(maand);
  const ok = await bevestig(
    'Overschot overzetten?',
    `${toonEuro(centen)} gaat van ${toonMaand(vanMaand)} naar ${toonMaand(maand)}. ${toonMaand(vanMaand)} komt dan op ${toonEuro(0)}. Je kan dit later ongedaan maken.`,
    'Overzetten',
  );
  if (!ok) return;
  let gelukt = false;
  await metBezigeKnop(knop, async () => {
    try {
      await voegOverdrachtToe(maakOverdracht(maand, rekeningId, centen));
      gelukt = true;
      toonMelding(`${toonEuro(centen)} overgezet naar ${toonMaand(maand)}.`, 'succes');
    } catch (fout) {
      toonMelding(fout instanceof AppFout ? fout.message : 'Overzetten is niet gelukt.', 'fout');
    }
  });
  if (gelukt) await toonMaandOverzicht(maand);
}

async function ongedaanMaken(knop: HTMLButtonElement, maand: string, ids: number[], centen: number): Promise<void> {
  const vanMaand = vorigeMaand(maand);
  const ok = await bevestig(
    'Overdracht ongedaan maken?',
    `${toonEuro(centen)} gaat terug naar ${toonMaand(vanMaand)}. Je andere transacties blijven gewoon staan.`,
    'Ongedaan maken',
  );
  if (!ok) return;
  let gelukt = false;
  await metBezigeKnop(knop, async () => {
    try {
      await verwijderTransacties(ids);
      gelukt = true;
      toonMelding('Overdracht ongedaan gemaakt.', 'succes');
    } catch (fout) {
      toonMelding(fout instanceof AppFout ? fout.message : 'Ongedaan maken is niet gelukt.', 'fout');
    }
  });
  if (gelukt) await toonMaandOverzicht(maand);
}

async function toonMaandOverzicht(maand: string): Promise<void> {
  zoek('maand-naam').textContent = toonMaand(maand);

  const [transacties, vorige, budgetten] = await Promise.all([
    haalTransacties(eersteDag(maand), eersteDagVolgendeMaand(maand)),
    haalTransacties(eersteDag(vorigeMaand(maand)), eersteDag(maand)), // voor de overdracht (BR-04)
    haalBudgetten(eersteDag(maand)),
  ]);

  // Kaarten: inkomsten, uitgaven, saldo (BR-02). Overdrachten tellen enkel in het saldo.
  const totalen = berekenTotalen(transacties, categorieen);
  zoek('kaart-inkomsten').textContent = toonEuro(totalen.inkomstenCenten);
  zoek('kaart-uitgaven').textContent = toonEuro(totalen.uitgavenCenten);
  const saldo = zoek('kaart-saldo');
  saldo.textContent = toonEuro(totalen.saldoCenten);
  saldo.classList.toggle('text-fout', totalen.saldoCenten < 0);
  saldo.classList.toggle('text-accent', totalen.saldoCenten >= 0);
  zoek('saldo-waarschuwing').classList.toggle('hidden', totalen.saldoCenten >= 0);
  toon('saldo-overdracht', totalen.overdrachtInCenten > 0 || totalen.overdrachtUitCenten > 0);
  toon('rij-overdracht-in', totalen.overdrachtInCenten > 0, true);
  toon('rij-overdracht-uit', totalen.overdrachtUitCenten > 0, true);
  zoek('kaart-overdracht-in').textContent = `+ ${toonEuro(totalen.overdrachtInCenten)}`;
  zoek('kaart-overdracht-uit').textContent = `− ${toonEuro(totalen.overdrachtUitCenten)}`;
  toonOverdracht(maand, transacties, vorige);

  // Budgetten met status (BR-01)
  const uitgaven = transacties.filter((t) => typeVan(t.categorie_code, categorieen) === 'uitgave');
  const budgetLijst = zoek('budget-lijst');
  budgetLijst.replaceChildren(
    ...budgetten.map((b) => {
      const naam = categorieen.find((c) => c.categorie_code === b.categorie_code)?.categorienaam ?? b.categorie_code;
      return budgetBlok(naam, b.budgetCenten, budgetStatus(verbruikVoorCategorie(uitgaven, b.categorie_code), b.budgetCenten));
    }),
  );
  if (budgetten.length === 0) {
    budgetLijst.replaceChildren(
      legeStaat('Nog geen budget voor deze maand', 'Stel een budget in om te zien hoeveel er nog over is.', el('a', { klasse: 'knop-secundair text-sm', tekst: 'Budget instellen', attrs: { href: 'budgetten.html' } })),
    );
  }

  // Uitgaven per categorie (balk t.o.v. de grootste categorie)
  const perCategorie = uitgavenPerCategorie(transacties, categorieen);
  const grootste = perCategorie[0]?.totaalCenten ?? 1;
  const categorieLijst = zoek('categorie-lijst');
  categorieLijst.replaceChildren(
    ...perCategorie.map(({ categorie, totaalCenten }) =>
      el('li', { klasse: 'space-y-1.5' }, [
        el('div', { klasse: 'flex justify-between gap-3 text-sm' }, [
          el('span', { tekst: categorie.categorienaam }),
          el('span', { klasse: 'tabular-nums text-grijs', tekst: toonEuro(totaalCenten) }),
        ]),
        el('div', { klasse: 'balk' }, [el('div', { klasse: 'balk-vulling bg-accent/80', attrs: { style: `width: ${(totaalCenten / grootste) * 100}%` } })]),
      ]),
    ),
  );
  if (perCategorie.length === 0) {
    categorieLijst.replaceChildren(legeStaat('Nog geen uitgaven', `Er zijn geen uitgaven in ${toonMaand(maand)}.`));
  }

  // Laatste 5 transacties van de maand
  const recentLijst = zoek('recent-lijst');
  recentLijst.replaceChildren(
    ...transacties.slice(0, 5).map((t) => transactieRij(t, categorieen.find((c) => c.categorie_code === t.categorie_code))),
  );
  if (transacties.length === 0) {
    recentLijst.replaceChildren(
      legeStaat('Nog geen transacties', `Voeg je eerste inkomst of uitgave van ${toonMaand(maand)} toe.`, el('a', { klasse: 'knop text-sm', tekst: '+ Transactie', attrs: { href: 'transacties.html' } })),
    );
  }
}

async function start(): Promise<void> {
  if (!controleerConfiguratie()) return;
  try {
    const { profiel } = await vereisLogin();
    toonKop('dashboard', profiel);
    [categorieen, rekeningen] = await Promise.all([haalCategorieen(), haalRekeningen()]);

    const maandVeld = zoek<HTMLInputElement>('maand');
    maandVeld.value = huidigeMaand();
    maandKnoppen(maandVeld);
    maandVeld.addEventListener('change', () => {
      if (maandVeld.value) toonMaandOverzicht(maandVeld.value).catch(toonLaadFout);
    });
    await toonMaandOverzicht(maandVeld.value);
  } catch (fout) {
    toonLaadFout(fout);
  }
}

void start();
