// Rekeningen: toevoegen, hernoemen, soort wijzigen, verwijderen (CRUD),
// met per rekening het saldo van al haar transacties.
import { vereisLogin } from '../lib/auth.ts';
import { AppFout, haalCategorieen, haalRekeningen, haalTransacties, verwijderRekening, voegRekeningToe, wijzigRekening } from '../lib/data.ts';
import { typeVan } from '../lib/budgetregels.ts';
import { legeStaat } from '../lib/componenten.ts';
import { toonEuro } from '../lib/geld.ts';
import { valideerRekening } from '../lib/validatie.ts';
import { bevestig, controleerConfiguratie, el, metBezigeKnop, toonKop, toonLaadFout, toonMelding, toonVeldFouten, veld, wisVeldFouten, zoek } from '../lib/ui.ts';
import type { Categorie, Rekening, Transactie } from '../lib/types.ts';

let gebruikerId = '';
let categorieen: Categorie[] = [];
let rekeningen: Rekening[] = [];
let transacties: Transactie[] = [];
let teWijzigenId: number | null = null;

const formulier = zoek<HTMLFormElement>('rekening-form');

// Saldo van een rekening: inkomsten − uitgaven van alle transacties erop (zelfde regel als BR-02)
function saldoVan(rekeningId: number): { saldo: number; aantal: number } {
  let saldo = 0;
  let aantal = 0;
  for (const t of transacties) {
    if (t.rekening_id !== rekeningId) continue;
    aantal++;
    saldo += typeVan(t.categorie_code, categorieen) === 'inkomst' ? t.bedragCenten : -t.bedragCenten;
  }
  return { saldo, aantal };
}

function toonLijst(): void {
  const lijst = zoek('rekening-lijst');
  const totaal = rekeningen.reduce((som, r) => som + saldoVan(r.rekening_id).saldo, 0);
  zoek('totaal').textContent = `${rekeningen.length} ${rekeningen.length === 1 ? 'rekening' : 'rekeningen'} · samen ${toonEuro(totaal)}`;

  if (rekeningen.length === 0) {
    lijst.replaceChildren(legeStaat('Nog geen rekening', 'Voeg links een rekening toe. Zonder rekening kan je geen transacties opslaan.'));
    return;
  }

  lijst.replaceChildren(
    ...rekeningen.map((r) => {
      const { saldo, aantal } = saldoVan(r.rekening_id);
      const wijzig = el('button', { klasse: 'knop-klein', tekst: 'Wijzigen', attrs: { type: 'button', 'aria-label': `Wijzigen: ${r.rekeningnaam}` } });
      wijzig.addEventListener('click', () => startWijzigen(r));
      const verwijder = el('button', { klasse: 'knop-gevaar', tekst: 'Verwijderen', attrs: { type: 'button', 'aria-label': `Verwijderen: ${r.rekeningnaam}` } });
      verwijder.addEventListener('click', () => void verwijderen(r, aantal));
      return el('li', { klasse: 'flex flex-wrap items-center gap-x-4 gap-y-1 py-3' }, [
        el('div', { klasse: 'min-w-0 basis-full sm:basis-0 sm:flex-1' }, [
          el('p', { klasse: 'truncate font-medium', tekst: r.rekeningnaam }),
          el('p', { klasse: 'text-sm text-grijs', tekst: `${r.rekeningtype === 'spaar' ? 'Spaarrekening' : 'Zichtrekening'} · ${aantal} ${aantal === 1 ? 'transactie' : 'transacties'}` }),
        ]),
        el('p', { klasse: `font-semibold tabular-nums ${saldo < 0 ? 'text-fout' : 'text-wit'}`, tekst: toonEuro(saldo) }),
        el('div', { klasse: 'ml-auto flex gap-1 sm:ml-0' }, [wijzig, verwijder]),
      ]);
    }),
  );
}

function zetFormulierNieuw(): void {
  teWijzigenId = null;
  formulier.reset();
  wisVeldFouten(formulier);
  zoek('form-titel').textContent = 'Nieuwe rekening';
  zoek('annuleer-wijzigen').classList.add('hidden');
}

function startWijzigen(r: Rekening): void {
  teWijzigenId = r.rekening_id;
  wisVeldFouten(formulier);
  (formulier.elements.namedItem('naam') as HTMLInputElement).value = r.rekeningnaam;
  (formulier.elements.namedItem('type') as HTMLSelectElement).value = r.rekeningtype;
  zoek('form-titel').textContent = 'Rekening wijzigen';
  zoek('annuleer-wijzigen').classList.remove('hidden');
  formulier.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function herlaad(): Promise<void> {
  [rekeningen, transacties] = await Promise.all([haalRekeningen(), haalTransacties()]);
  toonLijst();
}

async function opslaan(): Promise<void> {
  const resultaat = valideerRekening({ naam: veld(formulier, 'naam'), type: veld(formulier, 'type') });
  if (!resultaat.waarde) {
    toonVeldFouten(formulier, resultaat.fouten);
    return;
  }
  const wasWijziging = teWijzigenId !== null;
  if (teWijzigenId === null) await voegRekeningToe(gebruikerId, resultaat.waarde);
  else await wijzigRekening(teWijzigenId, resultaat.waarde);
  zetFormulierNieuw();
  await herlaad();
  toonMelding(wasWijziging ? 'Rekening gewijzigd.' : 'Rekening toegevoegd.', 'succes');
}

async function verwijderen(r: Rekening, aantal: number): Promise<void> {
  if (aantal > 0) {
    toonMelding(`"${r.rekeningnaam}" heeft nog ${aantal} ${aantal === 1 ? 'transactie' : 'transacties'}. Verplaats of verwijder die eerst.`, 'fout');
    return;
  }
  const ok = await bevestig('Rekening verwijderen?', `De rekening "${r.rekeningnaam}" wordt verwijderd.`, 'Verwijderen');
  if (!ok) return;
  try {
    // De database controleert het opnieuw (ON DELETE RESTRICT): ook als de lijst verouderd is
    await verwijderRekening(r.rekening_id);
    if (teWijzigenId === r.rekening_id) zetFormulierNieuw();
    await herlaad();
    toonMelding('Rekening verwijderd.', 'succes');
  } catch (fout) {
    toonMelding(fout instanceof AppFout ? fout.message : 'Verwijderen is niet gelukt.', 'fout');
  }
}

async function start(): Promise<void> {
  if (!controleerConfiguratie()) return;
  try {
    const { profiel } = await vereisLogin();
    gebruikerId = profiel.gebruiker_id;
    toonKop('rekeningen', profiel);
    categorieen = await haalCategorieen();
    await herlaad();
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
}

void start();
