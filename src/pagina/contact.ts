// Contact en hulp: publieke pagina. Het bericht wordt bewaard in de tabel
// contactbericht. Ingelogd? Dan vullen we naam en e-mail al in en tonen we het menu.
import { haalIngelogd } from '../lib/auth.ts';
import { AppFout, stuurContactbericht } from '../lib/data.ts';
import { isGeconfigureerd } from '../lib/supabase.ts';
import { valideerContact } from '../lib/validatie.ts';
import { controleerConfiguratie, metBezigeKnop, toonKop, toonMelding, toonVeldFouten, veld, wisVeldFouten, zoek } from '../lib/ui.ts';

const formulier = zoek<HTMLFormElement>('contact-form');
const berichtVeld = zoek<HTMLTextAreaElement>('bericht');
let gebruikerId: string | null = null;

function zetWaarde(naam: string, waarde: string): void {
  (formulier.elements.namedItem(naam) as HTMLInputElement).value = waarde;
}

async function versturen(): Promise<void> {
  const resultaat = valideerContact({
    naam: veld(formulier, 'naam'),
    email: veld(formulier, 'email'),
    onderwerp: veld(formulier, 'onderwerp'),
    bericht: veld(formulier, 'bericht'),
  });
  if (!resultaat.waarde) {
    toonVeldFouten(formulier, resultaat.fouten);
    return;
  }
  await stuurContactbericht(resultaat.waarde, gebruikerId);
  wisVeldFouten(formulier);
  zoek('bedankt-email').textContent = resultaat.waarde.email;
  formulier.classList.add('hidden');
  const bedankt = zoek('bedankt');
  bedankt.classList.remove('hidden');
  bedankt.focus();
}

async function start(): Promise<void> {
  if (!controleerConfiguratie()) return;

  berichtVeld.addEventListener('input', () => {
    zoek('teller').textContent = String(berichtVeld.value.length);
  });

  formulier.addEventListener('submit', (e) => {
    e.preventDefault();
    const knop = formulier.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    void metBezigeKnop(knop, async () => {
      try {
        await versturen();
      } catch (fout) {
        toonMelding(fout instanceof AppFout ? fout.message : 'Versturen is niet gelukt. Probeer later opnieuw.', 'fout');
      }
    });
  });

  zoek('nog-een').addEventListener('click', () => {
    zetWaarde('onderwerp', '');
    berichtVeld.value = '';
    zoek('teller').textContent = '0';
    zoek('bedankt').classList.add('hidden');
    formulier.classList.remove('hidden');
  });

  // Ingelogd? Menu tonen en naam + e-mail invullen (de bezoeker kan ze nog aanpassen)
  if (!isGeconfigureerd) return;
  try {
    const ingelogd = await haalIngelogd();
    if (!ingelogd) return;
    gebruikerId = ingelogd.profiel.gebruiker_id;
    toonKop('contact', ingelogd.profiel);
    zetWaarde('naam', `${ingelogd.profiel.voornaam} ${ingelogd.profiel.achternaam}`.trim());
    zetWaarde('email', ingelogd.gebruiker.email ?? '');
  } catch {
    // Niet erg: het formulier werkt ook zonder login
  }
}

void start();
