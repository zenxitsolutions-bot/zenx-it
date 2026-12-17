export const referralMoney = (minor, currency) => new Intl.NumberFormat(undefined, {
  style: 'currency', currency,
}).format(Number(minor) / 100);

export function referralShareLink(slug, code) {
  return `${window.location.origin}/${encodeURIComponent(slug)}/enquiry?ref=${encodeURIComponent(code)}`;
}
