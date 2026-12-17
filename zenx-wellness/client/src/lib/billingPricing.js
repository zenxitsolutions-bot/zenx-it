// All stored amounts use minor units; invalid previews never become a saved fee.
export function calculateFeePricing(total, discount = '0') {
  const valid = (value) => /^\d+(\.\d{1,2})?$/.test(String(value)) && Number(value) <= 10000000;
  if (!valid(total) || !valid(discount)) return null;
  const baseMinor = Math.round(Number(total) * 100);
  const discountMinor = Math.round(Number(discount) * 100);
  if (discountMinor > baseMinor) return null;
  return { baseMinor, discountMinor, totalMinor: baseMinor - discountMinor };
}
