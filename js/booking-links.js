// Only recognize SquadTrip-owned HTTPS hosts as trip checkout destinations.
export function squadTripUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password &&
      (url.hostname === 'squadtrip.com' || url.hostname.endsWith('.squadtrip.com')) ? url.href : '';
  } catch { return ''; }
}

export function retiredDestination(value, origin = window.location.origin) {
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin) return value;
    const path = url.pathname.replace(/\.html$/, '');
    if (path === '/custom-trip-form') return '/request-travel';
    if (new Set(['/book-trip', '/join-group', '/group-deposit', '/payment-result',
      '/quote-checkout', '/proposal', '/update-payment-method', '/custom-payment-result',
      '/request-payment-result', '/pay/orlando-7q9k2m']).has(path)) return '/trips';
  } catch {}
  return value;
}
