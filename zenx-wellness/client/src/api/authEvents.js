let passwordChangeRequiredHandler = null;
let sessionEndedHandler = null;
let billingRequiredHandler = null;
export function onBillingRequired(handler) { billingRequiredHandler = handler; return () => { if (billingRequiredHandler === handler) billingRequiredHandler = null; }; }
export function notifyBillingRequired() { billingRequiredHandler?.(); }

export function onSessionEnded(handler) {
  sessionEndedHandler = handler;
  return () => { if (sessionEndedHandler === handler) sessionEndedHandler = null; };
}

export function notifySessionEnded() {
  sessionEndedHandler?.();
}

export function onPasswordChangeRequired(handler) {
  passwordChangeRequiredHandler = handler;
  return () => {
    if (passwordChangeRequiredHandler === handler) passwordChangeRequiredHandler = null;
  };
}

export function notifyPasswordChangeRequired() {
  passwordChangeRequiredHandler?.();
}
