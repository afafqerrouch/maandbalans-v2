// Registratiepagina
import { isIngelogd, registreer } from '../lib/auth.ts';
import { AppFout } from '../lib/data.ts';
import { valideerRegistratie } from '../lib/validatie.ts';
import { controleerConfiguratie, metBezigeKnop, toonMelding, toonVeldFouten, veld, wachtwoordKnoppen, wisVeldFouten, zoek } from '../lib/ui.ts';

async function start(): Promise<void> {
  wachtwoordKnoppen();
  if (!controleerConfiguratie()) return;
  if (await isIngelogd()) {
    location.replace('dashboard.html');
    return;
  }

  const formulier = zoek<HTMLFormElement>('registratie-form');
  formulier.addEventListener('submit', (gebeurtenis) => {
    gebeurtenis.preventDefault();
    wisVeldFouten(formulier);

    const velden = {
      voornaam: veld(formulier, 'voornaam'),
      achternaam: veld(formulier, 'achternaam'),
      email: veld(formulier, 'email'),
      wachtwoord: veld(formulier, 'wachtwoord'),
      herhaal: veld(formulier, 'herhaal'),
    };
    const fouten = valideerRegistratie(velden);
    if (Object.keys(fouten).length > 0) {
      toonVeldFouten(formulier, fouten);
      return;
    }

    const knop = formulier.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    void metBezigeKnop(knop, async () => {
      try {
        const resultaat = await registreer(velden.voornaam, velden.achternaam, velden.email, velden.wachtwoord);
        if (resultaat === 'ingelogd') {
          location.replace('dashboard.html');
        } else {
          formulier.reset();
          toonMelding('Account gemaakt. Bevestig je e-mailadres via de mail en log daarna in.', 'succes');
        }
      } catch (fout) {
        toonMelding(fout instanceof AppFout ? fout.message : 'Registreren is niet gelukt.', 'fout');
      }
    });
  });
}

void start();
