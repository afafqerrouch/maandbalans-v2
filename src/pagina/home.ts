// Publieke startpagina. Wie al ingelogd is, krijgt een knop naar het dashboard.
import { isGeconfigureerd } from '../lib/supabase.ts';
import { isIngelogd } from '../lib/auth.ts';
import { el, zoek } from '../lib/ui.ts';

async function start(): Promise<void> {
  if (!isGeconfigureerd || !(await isIngelogd())) return;
  zoek('account-links').replaceChildren(el('a', { klasse: 'knop text-sm', tekst: 'Naar je dashboard', attrs: { href: 'dashboard.html' } }));
  zoek('hero-knoppen').replaceChildren(el('a', { klasse: 'knop', tekst: 'Naar je dashboard', attrs: { href: 'dashboard.html' } }));
}

void start();
