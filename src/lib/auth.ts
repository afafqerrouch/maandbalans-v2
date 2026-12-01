// Echte authenticatie met Supabase Auth.
// - Het wachtwoord gaat via HTTPS naar Supabase en wordt daar als bcrypt-hash bewaard.
// - Na het inloggen krijgt de browser een token; dat token gaat mee met elke
//   databasevraag, zodat RLS weet wie er vraagt.
// - Het doorsturen naar de loginpagina hieronder is GEBRUIKSGEMAK, geen beveiliging:
//   de echte beveiliging is RLS in de database.

import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase.ts';
import { AppFout, zorgVoorProfiel } from './data.ts';
import type { Gebruiker } from './types.ts';

export interface Ingelogd {
  gebruiker: User;
  profiel: Gebruiker;
}

export async function registreer(voornaam: string, achternaam: string, email: string, wachtwoord: string): Promise<'ingelogd' | 'bevestig-email'> {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password: wachtwoord,
    options: { data: { voornaam: voornaam.trim(), achternaam: achternaam.trim() } },
  });
  if (error) {
    console.error('[registreer]', error);
    if (error.code === 'user_already_exists' || error.message.toLowerCase().includes('already')) {
      throw new AppFout('Met dit e-mailadres bestaat al een account. Log in.');
    }
    if (error.code === 'weak_password') throw new AppFout('Dit wachtwoord is te zwak. Kies een langer wachtwoord.');
    if (error.status === 429) throw new AppFout('Te veel pogingen. Wacht even en probeer opnieuw.');
    throw new AppFout('Registreren is niet gelukt. Probeer later opnieuw.');
  }
  if (!data.session || !data.user) {
    // E-mailbevestiging staat aan in Supabase: eerst de mail bevestigen
    return 'bevestig-email';
  }
  await zorgVoorProfiel(data.user.id, voornaam.trim(), achternaam.trim());
  return 'ingelogd';
}

export async function login(email: string, wachtwoord: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: wachtwoord });
  if (error) {
    console.error('[login]', error);
    if (error.code === 'email_not_confirmed') throw new AppFout('Bevestig eerst je e-mailadres via de mail die je kreeg.');
    if (error.status === 429) throw new AppFout('Te veel pogingen. Wacht een paar minuten en probeer opnieuw.');
    // Zelfde boodschap voor "onbekend e-mailadres" en "fout wachtwoord":
    // zo verraden we niet welke e-mailadressen een account hebben.
    throw new AppFout('E-mailadres of wachtwoord is onjuist.');
  }
}

export async function uitloggen(): Promise<void> {
  await supabase.auth.signOut();
  location.replace('login.html?reden=uitgelogd');
}

// Voor beschermde pagina's: niet ingelogd -> naar de loginpagina.
export async function vereisLogin(): Promise<Ingelogd> {
  // getUser() vraagt aan de Supabase-server of het token nog geldig is
  // (getSession() zou enkel de browseropslag lezen).
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    const hadSessie = (await supabase.auth.getSession()).data.session !== null;
    location.replace(`login.html?reden=${hadSessie ? 'verlopen' : 'login'}`);
    return new Promise(() => {}); // de pagina wordt verlaten; niets meer doen
  }

  // Wordt de sessie elders beëindigd (uitloggen in een ander tabblad)? Dan ook hier weg.
  supabase.auth.onAuthStateChange((gebeurtenis) => {
    if (gebeurtenis === 'SIGNED_OUT') location.replace('login.html?reden=uitgelogd');
  });

  const meta = data.user.user_metadata as { voornaam?: string; achternaam?: string };
  const profiel = await zorgVoorProfiel(data.user.id, meta.voornaam || 'Gebruiker', meta.achternaam || '-');
  return { gebruiker: data.user, profiel };
}

// Voor login- en registratiepagina: wie al ingelogd is, gaat meteen naar het dashboard.
export async function isIngelogd(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return data.session !== null;
}

// Voor publieke pagina's (bv. contact): wie is er ingelogd, zonder door te sturen?
export async function haalIngelogd(): Promise<Ingelogd | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const meta = data.user.user_metadata as { voornaam?: string; achternaam?: string };
  const profiel = await zorgVoorProfiel(data.user.id, meta.voornaam || 'Gebruiker', meta.achternaam || '-');
  return { gebruiker: data.user, profiel };
}
