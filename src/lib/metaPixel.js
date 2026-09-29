// Never pass enquiry fields or identifiers to advertising tracking.
// A blocked/unavailable pixel must not prevent a successful enquiry.
export function trackMetaEvent(event, target = globalThis.window) {
  if (!['PageView', 'Lead'].includes(event)) return;
  try {
    target?.fbq?.('track', event);
  } catch {
    // Advertising is best effort; the enquiry remains successful.
  }
}

export function createMetaPageTracker(initialLocation) {
  let previous = initialLocation;
  return (location, target = globalThis.window) => {
    if (location === previous) return;
    previous = location;
    trackMetaEvent('PageView', target);
  };
}
