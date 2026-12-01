// Herbruikbare stukjes gebruikersinterface.
//
// Veiligheid (XSS): we zetten tekst van gebruikers ALTIJD met textContent
// in de pagina, nooit met innerHTML. Zo wordt "<script>" gewoon als tekst
// getoond en nooit uitgevoerd.

import { isGeconfigureerd } from './supabase.ts';
import { uitloggen } from './auth.ts';
import { huidigeMaand, leesMaand, volgendeMaand, vorigeMaand } from './geld.ts';
import type { Gebruiker } from './types.ts';

// ---------- Elementen maken ----------------------------------------------------

interface ElOpties {
  klasse?: string;
  tekst?: string;
  attrs?: Record<string, string>;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  opties: ElOpties = {},
  kinderen: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (opties.klasse) element.className = opties.klasse;
  if (opties.tekst !== undefined) element.textContent = opties.tekst;
  for (const [naam, waarde] of Object.entries(opties.attrs ?? {})) element.setAttribute(naam, waarde);
  element.append(...kinderen);
  return element;
}

// Element opzoeken via id; geeft een duidelijke fout als het in de HTML ontbreekt
export function zoek<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Element #${id} ontbreekt in de HTML`);
  return element as T;
}

// ---------- Meldingen (succes / fout) ------------------------------------------

export function toonMelding(tekst: string, soort: 'succes' | 'fout' | 'info' = 'info'): void {
  let zone = document.getElementById('meldingen');
  if (!zone) {
    zone = el('div', {
      klasse: 'fixed bottom-4 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:w-96',
      attrs: { id: 'meldingen', 'aria-live': 'polite' },
    });
    document.body.append(zone);
  }
  const kleur = { succes: 'border-goed', fout: 'border-fout', info: 'border-accent' }[soort];
  const melding = el('div', {
    klasse: `rounded-xl border-l-4 ${kleur} bg-kaart px-4 py-3 text-sm shadow-lg ring-1 ring-rand`,
    tekst,
    attrs: { role: soort === 'fout' ? 'alert' : 'status' },
  });
  zone.append(melding);
  setTimeout(() => melding.remove(), soort === 'fout' ? 7000 : 4000);
}

// ---------- Veldfouten in formulieren --------------------------------------------

export function toonVeldFouten(formulier: HTMLFormElement, fouten: Record<string, string>): void {
  wisVeldFouten(formulier);
  let eerste: HTMLElement | null = null;
  for (const [veld, boodschap] of Object.entries(fouten)) {
    const invoer = formulier.elements.namedItem(veld);
    if (!(invoer instanceof HTMLElement)) continue;
    invoer.setAttribute('aria-invalid', 'true');
    const foutId = `${formulier.id}-${veld}-fout`;
    invoer.setAttribute('aria-describedby', foutId);
    // Staat het veld samen met knoppen op 1 rij (bv. "Toon" bij een wachtwoord)? Dan de fout onder die rij.
    const anker = invoer.closest('[data-veldrij]') ?? invoer;
    anker.insertAdjacentElement('afterend', el('p', { klasse: 'veld-fout', tekst: boodschap, attrs: { id: foutId } }));
    eerste ??= invoer;
  }
  eerste?.focus();
}

export function wisVeldFouten(formulier: HTMLFormElement): void {
  formulier.querySelectorAll('.veld-fout').forEach((p) => p.remove());
  formulier.querySelectorAll('[aria-invalid]').forEach((v) => v.removeAttribute('aria-invalid'));
}

// ---------- Toegankelijkheid (ook voor senioren) -------------------------------------

// Tekstgrootte zelf kiezen: A− en A+ in de bovenbalk van elke pagina.
// De keuze wordt in de browser bewaard (localStorage) en geldt op alle pagina's.
// Een klein script in de <head> van elke HTML-pagina zet de grootte al vóór de
// pagina getekend wordt, zodat de tekst niet eerst klein en dan groot verschijnt.
const TEKSTGROOTTE_SLEUTEL = 'maandbalans-tekstgrootte';
const TEKSTGROOTTES = [100, 112.5, 125, 137.5, 150]; // procent; 100 = normaal (16 px)

function bewaardeTekstgrootte(): number {
  try {
    const waarde = Number(localStorage.getItem(TEKSTGROOTTE_SLEUTEL));
    return TEKSTGROOTTES.includes(waarde) ? waarde : 100;
  } catch {
    return 100; // localStorage geblokkeerd: gewoon normale grootte
  }
}

export function tekstgrootteKnoppen(extraKlasse = ''): HTMLElement {
  // Zichtbaar "A−" / "A+"; een schermlezer leest "A− tekst kleiner" (de zichtbare tekst staat vooraan in de naam).
  const knop = (teken: string, uitleg: string, grootte: string) =>
    el('button', { klasse: `knop-secundair min-w-11 px-2 ${grootte}`, attrs: { type: 'button', title: `Tekst ${uitleg}` } }, [
      teken,
      el('span', { klasse: 'sr-only', tekst: ` tekst ${uitleg}` }),
    ]);
  const kleiner = knop('A−', 'kleiner', 'text-sm');
  const groter = knop('A+', 'groter', 'text-lg');
  let huidig = 100;
  const zet = (grootte: number) => {
    huidig = grootte;
    document.documentElement.style.fontSize = `${grootte}%`;
    try {
      localStorage.setItem(TEKSTGROOTTE_SLEUTEL, String(grootte));
    } catch {
      // niet bewaren lukt niet: de keuze geldt dan enkel voor deze pagina
    }
    const stap = TEKSTGROOTTES.indexOf(grootte);
    kleiner.disabled = stap === 0;
    groter.disabled = stap === TEKSTGROOTTES.length - 1;
  };
  kleiner.addEventListener('click', () => zet(TEKSTGROOTTES[Math.max(TEKSTGROOTTES.indexOf(huidig) - 1, 0)]));
  groter.addEventListener('click', () => zet(TEKSTGROOTTES[Math.min(TEKSTGROOTTES.indexOf(huidig) + 1, TEKSTGROOTTES.length - 1)]));
  zet(bewaardeTekstgrootte());
  return el('div', { klasse: `flex items-center gap-1 ${extraKlasse}`.trim(), attrs: { role: 'group', 'aria-label': 'Tekstgrootte' } }, [kleiner, groter]);
}

// Openbare pagina's (start, inloggen, registreren, contact) hebben een vaste bovenbalk
// in de HTML met een plaatshouder <div data-tekstgrootte>. Die vullen we hier in.
// (Dit stukje loopt bij het laden van ui.ts; module-scripts lopen pas als de HTML gelezen is.)
document.querySelectorAll<HTMLElement>('[data-tekstgrootte]').forEach((plek) => plek.replaceWith(tekstgrootteKnoppen(plek.className)));

// Zet een veld samen met knoppen op 1 rij. data-veldrij: zo weet toonVeldFouten
// dat een foutmelding onder de hele rij moet komen.
function zetOpRij(veld: HTMLElement, voor: HTMLElement[], na: HTMLElement[]): void {
  // flex-wrap: bij een heel grote letter op een smal scherm mag een knop naar de volgende regel
  const rij = el('div', { klasse: 'flex flex-wrap items-center gap-2', attrs: { 'data-veldrij': '' } });
  veld.replaceWith(rij);
  veld.classList.add('min-w-0', 'flex-1');
  rij.append(...voor, veld, ...na);
}

// Knop "Toon" naast elk wachtwoordveld: zo zie je wat je typt en vermijd je typfouten.
export function wachtwoordKnoppen(): void {
  document.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((veld) => {
    const knop = el('button', {
      klasse: 'knop-secundair shrink-0 min-h-11',
      tekst: 'Toon',
      attrs: { type: 'button', 'aria-controls': veld.id, 'aria-pressed': 'false', 'aria-label': 'Toon wachtwoord' },
    });
    knop.addEventListener('click', () => {
      const tonen = veld.type === 'password';
      veld.type = tonen ? 'text' : 'password';
      knop.textContent = tonen ? 'Verberg' : 'Toon';
      knop.setAttribute('aria-pressed', String(tonen));
      knop.setAttribute('aria-label', tonen ? 'Verberg wachtwoord' : 'Toon wachtwoord');
    });
    zetOpRij(veld, [], [knop]);
  });
}

// Knoppen "vorige maand" en "volgende maand" rond een maandveld.
// Zo hoef je niet met de kleine kalender van de browser te werken.
// metTekst: toon ook de woorden "Vorige" en "Volgende" (vanaf tabletbreedte).
// magLeeg: een leeg veld betekent "alle maanden" (filter op de transactiepagina).
//
// Firefox en Safari op Mac tonen een gewoon tekstvak. Daarom zetten we een getypte
// maand ('december 2026') om naar '2026-12' VOOR de pagina ze gebruikt. Is het geen
// maand, dan zetten we de vorige geldige maand terug en tonen we een duidelijke melding.
export function maandKnoppen(veld: HTMLInputElement, metTekst = true, magLeeg = false): void {
  veld.placeholder = 'jjjj-mm';
  let laatsteGeldige = leesMaand(veld.value) ?? (magLeeg ? '' : huidigeMaand());
  // Deze luisteraar komt vóór die van de pagina (maandKnoppen wordt eerst opgeroepen).
  veld.addEventListener('change', (e) => {
    const tekst = veld.value.trim();
    if (tekst === '' && magLeeg) {
      laatsteGeldige = '';
      return;
    }
    const maand = leesMaand(tekst);
    if (maand) {
      veld.value = maand;
      laatsteGeldige = maand;
      return;
    }
    e.stopImmediatePropagation(); // de pagina krijgt de foute waarde niet
    veld.value = laatsteGeldige;
    veld.dispatchEvent(new Event('input', { bubbles: true }));
    toonMelding('Dat is geen maand. Kies een maand, of typ ze zoals 2026-12 of december 2026.', 'fout');
  });
  const knop = (pijl: string, woord: string, label: string) => {
    const delen: (HTMLElement | string)[] = [el('span', { tekst: pijl, attrs: { 'aria-hidden': 'true' } })];
    if (metTekst) delen.push(el('span', { klasse: 'hidden sm:inline', tekst: woord, attrs: { 'aria-hidden': 'true' } }));
    return el('button', { klasse: 'knop-secundair shrink-0 min-h-11 px-3', attrs: { type: 'button', 'aria-label': label, title: label } }, pijl === '←' ? delen : delen.reverse());
  };
  const vorige = knop('←', 'Vorige', 'Vorige maand');
  const volgende = knop('→', 'Volgende', 'Volgende maand');
  const stap = (nieuw: (m: string) => string) => {
    veld.value = nieuw(leesMaand(veld.value) ?? (laatsteGeldige || huidigeMaand()));
    laatsteGeldige = veld.value;
    // Zelfde gebeurtenissen als wanneer je zelf een maand kiest
    veld.dispatchEvent(new Event('input', { bubbles: true }));
    veld.dispatchEvent(new Event('change', { bubbles: true }));
  };
  vorige.addEventListener('click', () => stap(vorigeMaand));
  volgende.addEventListener('click', () => stap(volgendeMaand));
  // Met tekst (dashboard, budgetten): het veld blijft breed genoeg om de maand te lezen.
  // Is er te weinig plaats (heel grote letter op een gsm), dan schuift een pijl naar de volgende regel.
  if (metTekst) veld.classList.add('min-w-[11em]');
  zetOpRij(veld, [vorige], [volgende]);
}

// Waarde van een formulierveld als tekst
export function veld(formulier: HTMLFormElement, naam: string): string {
  const invoer = formulier.elements.namedItem(naam);
  return invoer instanceof HTMLInputElement || invoer instanceof HTMLSelectElement || invoer instanceof HTMLTextAreaElement ? invoer.value : '';
}

// Knop tijdelijk uitschakelen tijdens het opslaan (geen dubbele registraties)
export async function metBezigeKnop(knop: HTMLButtonElement, actie: () => Promise<void>): Promise<void> {
  const tekst = knop.textContent;
  knop.disabled = true;
  knop.textContent = 'Even geduld…';
  try {
    await actie();
  } finally {
    knop.disabled = false;
    knop.textContent = tekst;
  }
}

// ---------- Bevestigingsvenster (bv. voor verwijderen) ---------------------------

export function bevestig(titel: string, tekst: string, knopTekst: string): Promise<boolean> {
  return new Promise((klaar) => {
    const ja = el('button', { klasse: 'knop', tekst: knopTekst, attrs: { value: 'ja' } });
    const nee = el('button', { klasse: 'knop-secundair', tekst: 'Annuleren', attrs: { value: 'nee' } });
    const venster = el('dialog', { klasse: 'venster', attrs: { 'aria-labelledby': 'venster-titel' } }, [
      el('form', { attrs: { method: 'dialog' }, klasse: 'space-y-4' }, [
        el('h2', { klasse: 'font-display text-2xl uppercase', tekst: titel, attrs: { id: 'venster-titel' } }),
        el('p', { klasse: 'text-grijs', tekst }),
        el('div', { klasse: 'flex justify-end gap-3' }, [nee, ja]),
      ]),
    ]);
    venster.addEventListener('close', () => {
      klaar(venster.returnValue === 'ja');
      venster.remove();
    });
    document.body.append(venster);
    venster.showModal();
    nee.focus();
  });
}

// ---------- Kop van de beschermde pagina's -----------------------------------------

type Pagina = 'dashboard' | 'transacties' | 'budgetten' | 'rekeningen' | 'contact';

export function toonKop(actief: Pagina, profiel: Gebruiker): void {
  const links: [Pagina, string][] = [
    ['dashboard', 'Dashboard'],
    ['transacties', 'Transacties'],
    ['budgetten', 'Budgetten'],
    ['rekeningen', 'Rekeningen'],
    ['contact', 'Contact'],
  ];

  const nav = el(
    'nav',
    { klasse: 'hidden flex-col gap-1 lg:flex lg:flex-row lg:items-center', attrs: { id: 'hoofdmenu', 'aria-label': 'Hoofdmenu' } },
    links.map(([pagina, label]) =>
      el('a', {
        klasse: `nav-link ${pagina === actief ? 'nav-link-actief' : ''}`,
        tekst: label,
        attrs: { href: `${pagina}.html`, ...(pagina === actief ? { 'aria-current': 'page' } : {}) },
      }),
    ),
  );

  const uitlogKnop = el('button', { klasse: 'knop-secundair text-sm px-3', tekst: 'Uitloggen' });
  uitlogKnop.addEventListener('click', () => void uitloggen());

  const menuKnop = el('button', {
    klasse: 'lg:hidden knop-secundair text-sm px-3',
    tekst: 'Menu',
    attrs: { 'aria-expanded': 'false', 'aria-controls': 'hoofdmenu' },
  });
  menuKnop.addEventListener('click', () => {
    // Op smartphone: menu onder elkaar tonen (flex-col) of verbergen
    const dicht = nav.classList.toggle('hidden');
    nav.classList.toggle('flex', !dicht);
    menuKnop.setAttribute('aria-expanded', String(!dicht));
    menuKnop.textContent = dicht ? 'Menu' : 'Sluiten';
  });

  const kop = zoek('kop');
  kop.replaceChildren(
    // Volgorde op desktop: logo - menu - account. Op smartphone en tablet (< 1024 px) schuift het menu onderaan (order-last) achter de knop Menu.
    el('div', { klasse: 'mx-auto max-w-6xl px-4 py-4 flex flex-wrap items-center gap-x-4 gap-y-3' }, [
      logo('dashboard.html'),
      el('div', { klasse: 'order-last basis-full lg:order-none lg:basis-auto lg:ml-6' }, [nav]),
      el('div', { klasse: 'ml-auto flex flex-wrap items-center justify-end gap-2' }, [
        el('span', { klasse: 'hidden sm:inline text-sm text-grijs mr-1', tekst: `Hallo, ${profiel.voornaam}` }),
        tekstgrootteKnoppen(),
        menuKnop,
        uitlogKnop,
      ]),
    ]),
  );
}

export function logo(href: string): HTMLAnchorElement {
  return el('a', { klasse: 'flex min-h-11 items-center gap-3 shrink-0', attrs: { href, 'aria-label': 'Maandbalans — startpagina' } }, [
    el('img', { klasse: 'h-8 w-8 sm:h-9 sm:w-9', attrs: { src: 'img/logo.svg', alt: '', width: '36', height: '36' } }),
    el('span', { klasse: 'font-display text-xl sm:text-2xl tracking-wide uppercase', tekst: 'Maandbalans' }),
  ]);
}

// ---------- Supabase nog niet ingesteld -------------------------------------------

// Geeft true als de app kan starten; anders toont ze uitleg en geeft ze false.
export function controleerConfiguratie(): boolean {
  if (isGeconfigureerd) return true;
  const hoofd = document.querySelector('main') ?? document.body;
  hoofd.replaceChildren(
    el('section', { klasse: 'kaart max-w-xl mx-auto mt-16 space-y-3' }, [
      el('h1', { klasse: 'font-display text-3xl uppercase', tekst: 'Supabase is nog niet ingesteld' }),
      el('p', { klasse: 'text-grijs', tekst: 'Vul in src/config.ts de URL en de publishable key van jullie Supabase-project in en voer "npm run build" uit (of kopieer ze rechtstreeks in js/config.js). Zie README.md.' }),
    ]),
  );
  return false;
}

// Fout bij het laden van een pagina: toon ze in de pagina zelf
export function toonLaadFout(fout: unknown): void {
  const boodschap = fout instanceof Error ? fout.message : 'Er ging iets mis.';
  toonMelding(boodschap, 'fout');
}
