// Ad consent. The ad network's script runs with full access to the page and may set cookies,
// so nothing from it loads until the visitor accepts. Shared by the home page and the static-page island.
const KEY = 'citn:ad-consent:v1';
type Choice = 'granted' | 'denied';

export function readConsent(): Choice | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}

function saveConsent(c: Choice) {
  try {
    localStorage.setItem(KEY, c);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
}

function button(label: string, onClick: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'consent-btn';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function showBanner(onChoice: (c: Choice) => void) {
  if (document.querySelector('.consent')) return;
  const bar = document.createElement('div');
  bar.className = 'consent';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Ad choices');
  const text = document.createElement('p');
  text.append('Ads keep this clock free. Our ad partner may use cookies and see your IP address. ');
  const link = document.createElement('a');
  link.href = '/privacy';
  link.textContent = 'Privacy details';
  text.append(link);
  const choose = (c: Choice) => {
    saveConsent(c);
    bar.remove();
    onChoice(c);
  };
  // Same style for both: declining must be as easy as accepting.
  bar.append(text, button('No ads', () => choose('denied')), button('Allow ads', () => choose('granted')));
  document.body.append(bar);
}

export function initAdConsent(o: { ask: boolean; onGranted: () => void; onDenied?: () => void }) {
  const apply = (c: Choice) => (c === 'granted' ? o.onGranted() : o.onDenied?.());
  const current = readConsent();
  if (current) apply(current);
  else if (o.ask) showBanner(apply);

  // "Change ad choice" button on the privacy page
  document.querySelector('[data-ad-choice]')?.addEventListener('click', () => showBanner(() => {}));
}
