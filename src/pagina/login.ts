// Loginpagina
import { isIngelogd, login } from '../lib/auth.ts';
import { AppFout } from '../lib/data.ts';
import { controleerConfiguratie, metBezigeKnop, toonMelding, toonVeldFouten, veld, wachtwoordKnoppen, wisVeldFouten, zoek } from '../lib/ui.ts';

// Waarom kwam de gebruiker hier terecht? (?reden=... in de URL)
const redenen: Record<string, string> = {
  login: 'Log in om deze pagina te bekijken.',
  verlopen: 'Je sessie is verlopen. Log opnieuw in.',
  uitgelogd: 'Je bent uitgelogd.',
};

async function start(): Promise<void> {
  wachtwoordKnoppen();
  if (!controleerConfiguratie()) return;
  if (await isIngelogd()) {
    location.replace('dashboard.html');
    return;
  }

  const reden = new URLSearchParams(location.search).get('reden');
  if (reden && redenen[reden]) {
    const kader = zoek('login-reden');
    kader.textContent = redenen[reden];
    kader.classList.remove('hidden');
  }

  const formulier = zoek<HTMLFormElement>('login-form');
  formulier.addEventListener('submit', (gebeurtenis) => {
    gebeurtenis.preventDefault();
    wisVeldFouten(formulier);

    const email = veld(formulier, 'email');
    const wachtwoord = veld(formulier, 'wachtwoord');
    const fouten: Record<string, string> = {};
    if (email.trim() === '') fouten.email = 'Vul je e-mailadres in.';
    if (wachtwoord === '') fouten.wachtwoord = 'Vul je wachtwoord in.';
    if (Object.keys(fouten).length > 0) {
      toonVeldFouten(formulier, fouten);
      return;
    }

    const knop = formulier.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    void metBezigeKnop(knop, async () => {
      try {
        await login(email, wachtwoord);
        location.replace('dashboard.html');
      } catch (fout) {
        toonMelding(fout instanceof AppFout ? fout.message : 'Inloggen is niet gelukt.', 'fout');
      }
    });
  });
}

void start();
