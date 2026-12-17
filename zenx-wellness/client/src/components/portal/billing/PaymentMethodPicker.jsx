import { QrCode, CreditCard, Landmark, Link2, Check } from 'lucide-react';
const icons = { upi: QrCode, UPI: QrCode, card: CreditCard, Card: CreditCard, netbanking: Landmark, Netbanking: Landmark, link: Link2 };
export function PaymentMethodPicker({ value, onChange, options }) {
  return <fieldset className="payment-method-picker"><legend>Select payment method</legend>
    <div className={`payment-method-grid ${options.length === 3 ? 'is-three' : ''}`} role="group" aria-label="Payment method">
      {options.map(({ value: key, label, description }) => {
        const Icon = icons[key] || CreditCard;
        return <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={`payment-method-option ${value === key ? 'is-selected' : ''}`}>
          <span className="payment-method-icon"><Icon className="size-5" aria-hidden="true" /></span>
          <span className="min-w-0"><strong>{label}</strong><small>{description}</small></span>
          <span className="payment-method-check" aria-hidden="true">{value === key && <Check className="size-3" />}</span>
        </button>;
      })}
    </div>
  </fieldset>;
}
