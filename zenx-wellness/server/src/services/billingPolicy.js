export function localBillingDay(timezone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  return ['year', 'month', 'day'].map((key) => parts.find((p) => p.type === key).value).join('-');
}
export function billingState(config, payments = [], now = new Date()) {
  if (!config) return { configured: false, restricted: false };
  const paidMinor = payments.filter((p) => !p.voidedAt).reduce((sum, p) => sum + p.amountMinor, 0);
  const remainingMinor = Math.max(0, config.totalMinor - paidMinor);
  const today = localBillingDay(config.timezone, now);
  const cutoff = config.dueDate ? new Date(`${config.dueDate}T00:00:00Z`) : null;
  if (cutoff) cutoff.setUTCDate(cutoff.getUTCDate() + config.graceDays);
  const overdue = remainingMinor > 0 && cutoff !== null && today > cutoff.toISOString().slice(0, 10);
  const overrideActive = config.accessOverride && (!config.overrideUntil || today <= config.overrideUntil);
  const restricted = overrideActive ? config.accessOverride === 'inactive' : Boolean(config.autoDeactivate && overdue);
  return { configured: true, paidMinor, remainingMinor, status: remainingMinor === 0 ? 'Paid' : paidMinor ? 'Partially paid' : 'Pending', overdue, restricted, overrideActive: Boolean(overrideActive) };
}
