// Never pass enquiry fields or identifiers to advertising tracking.
// A blocked/unavailable pixel must not prevent a successful enquiry.
export function trackMetaEvent(event, target = globalThis.window) {
  if (!['PageView', 'Lead'].includes(event)) return;
  try {
    if (typeof target?.fbq !== 'function') {
      if (event === 'Lead') target?.console?.warn('[Meta Pixel] Enquiry saved, but fbq is unavailable; Lead was not called.');
      return;
    }
    target.fbq('track', event);
    // This confirms invocation, not delivery/acceptance by Meta. No enquiry data is logged.
    if (event === 'Lead') target.console?.log('[Meta Pixel] Enquiry saved: fbq("track", "Lead") called (delivery not confirmed).');
  } catch {
    if (event === 'Lead') target?.console?.warn('[Meta Pixel] Enquiry saved, but Lead tracking threw an error.');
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
