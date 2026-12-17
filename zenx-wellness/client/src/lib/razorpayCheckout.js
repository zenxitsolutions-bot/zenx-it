let loading;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!loading) loading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'; script.async = true;
    const timeout = setTimeout(() => { loading = null; script.remove(); reject(new Error('Checkout took too long to load. Please try again.')); }, 20000);
    script.onload = () => { clearTimeout(timeout); resolve(); };
    script.onerror = () => { clearTimeout(timeout); loading = null; script.remove(); reject(new Error('Could not load secure checkout. Check your connection.')); };
    document.head.appendChild(script);
  });
  return loading;
}
export async function openPaymentCheckout(order, method) {
  await loadCheckout();
  return new Promise((resolve) => {
    const checkout = new window.Razorpay({ key: order.keyId, order_id: order.orderId, amount: order.amount,
      currency: order.currency, name: order.name, prefill: order.prefill,
      ...(['netbanking', 'card'].includes(method) ? { config: { display: {
        blocks: { banks: { name: method === 'card' ? 'Card' : 'Netbanking', instruments: [{ method }] } },
        sequence: ['block.banks'], preferences: { show_default_blocks: false },
      } } } : {}),
      handler: (result) => resolve(result), modal: { ondismiss: () => resolve(null) },
    });
    checkout.open();
  });
}
