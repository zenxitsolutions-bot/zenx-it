# Company gateway payments

Client collection now uses only gateway-generated UPI QR codes, payment links, Card and Netbanking. Static UPI IDs and pasted hosted URLs are no longer presented to clients. Historical values are retained for compatibility but are not used by client checkout.

## Set up a company

1. Open ZenX Admin > Customers > Edit > Payment setup. Enable collection and enter that company's own Razorpay key ID, key secret and webhook secret. Only ZenX Super Admin / Admin can save these settings. Secrets are encrypted and never returned to the UI.
2. Both API servers need the same COMPANY_PAYMENTS_ENCRYPTION_KEY (64 random hex characters) and must run their database migrations. The admin API needs WELLNESS_MYSQL_URL for exact-company UUID sync. Check that settings have synced successfully. Pending sync retries every 30 seconds; the previous setup remains effective until sync completes.
3. Set VITE_WELLNESS_API_URL in the admin frontend build to the public wellness API origin. Configure the company-specific webhook URL shown in Edit with the matching secret. Subscribe to payment.captured, order.paid, qr_code.credited and payment_link.paid. Enable automatic capture and the QR/payment-link features on that merchant account.
4. Start with the company's actual test credentials. Credential validation is read-only; it does not prove QR feature activation or successful webhook delivery. Complete provider sandbox testing before using live credentials. No merchant credentials were supplied during implementation and no live payment has been made.

## Client flow

My payments > Pay now > Pay amount due or Other amount > Select payment method.

- UPI QR: Generate UPI QR creates a gateway single-use, fixed-amount INR QR. Scan in a supported UPI app. The company gateway confirms the captured payment automatically.
- Payment link: Generate payment link creates an amount-specific gateway URL. Open Pay to complete payment on the provider page. It is linked to this authenticated client and selected amount.
- Card / Netbanking: Pay opens the respective secure gateway checkout. Card or bank credentials are entered with the provider/bank, not in this application.
- Method selection starts blank. QR is shown only for UPI. Client checkout has no cash or manual-bank-record options.

Amounts must be positive, have at most two decimals and not exceed the unpaid bill. Gateway minimum is 1.00; QR requires INR. QR/links are requested with a 20-minute expiry. A pending request is reused for repeated taps with the same amount and credentials. The page checks status every eight seconds while open and offers Refresh payment status. Webhooks can confirm after the client leaves. Expired requests can be replaced; clients should not pay again if funds were already debited.

## Confirmation and records

The server validates the raw webhook signature and independently fetches the payment and its QR/link/order using that company's credentials. Amount, currency, captured status and resource membership must match. Payment links also require the exact local reference and paid amount. Only then is a receipt recorded and the balance updated. Unique provider/payment identifiers and shared billing locks prevent duplicate receipts on webhook/poll/callback replay.

Test captures are stored separately and never reduce actual fees or issue referral rewards. Real receipts preserve the existing referral reward policy. If the bill changed and the payment no longer fits, the captured payment is retained for review and the client is told not to pay again. Authorised staff reconcile it using the existing payment review action. Refunds/disputes still require merchant-dashboard handling and manual accounting reconciliation.

Admins and assigned dietitians with payments.manage can still record externally received money as a fallback. Clients cannot create manual receipts. Do not duplicate automatically recorded payments. Staff receipt notes and references retain existing privacy controls.

The encrypted credential snapshot on each request allows verification against its original merchant credentials. Do not rotate the vault key without re-encrypting stored settings and pending orders. Resolve pending requests before revoking merchant keys. Provider URL/API hosts are restricted, and company identity comes from the authenticated user rather than browser fields.

## Local demonstration and testing

The existing payment-demo tenant is a no-money UI preview. Its generated QR contains labelled demo text, and Pay (demo) does not create a real payment, receipt or balance change. Real gateway testing requires real provider-issued test credentials; invented credentials cannot create a genuine UPI QR.

Run npm run test:payments in the wellness server for isolated-database tests with mocked provider calls. Coverage includes generated QR/link receipt automation, signatures, tenant isolation, amount validation, duplicate confirmation, partial payment, refunded transactions, review handling, test/live separation and staff permissions. Admin tests cover encrypted setup, credential verification, secret redaction, exact-UUID sync and post-commit sync failure. Both deployment roots carry identical security adapters checked by a parity test.

Provider references:
- https://github.com/razorpay/razorpay-node/blob/master/lib/resources/qrCode.js
- https://github.com/razorpay/razorpay-node/blob/master/documents/qrcode.md
- https://github.com/razorpay/markdown-docs/blob/master/api/payments/payment-links/create-standard.md
- https://github.com/razorpay/markdown-docs/blob/master/webhooks/payment-links.md
