export interface CompanyPaymentSettings {
  enabled: boolean;
  upiId: string;
  receiverName: string;
  hostedUrl: string;
  keyId: string;
  keySecret?: string;
  webhookSecret?: string;
  clearGateway?: boolean;
  gatewayVerified?: boolean;
  syncPending?: boolean;
}
export const emptyPayments = (): CompanyPaymentSettings => ({ enabled: false, upiId: '', receiverName: '', hostedUrl: '', keyId: '' });
