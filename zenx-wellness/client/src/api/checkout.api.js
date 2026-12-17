import { axiosClient } from './axiosClient';
export const createPaymentOrder = (amountMinor) => axiosClient.post('/billing/checkout/order', { amountMinor }).then((r) => r.data);
export const verifyPaymentOrder = (values) => axiosClient.post('/billing/checkout/verify', values).then((r) => r.data);

export const getPaymentOptions = (amountMinor) => axiosClient.post('/billing/checkout/options', { amountMinor }).then((r) => r.data);

export const createGatewayRequest = (kind, amountMinor) => axiosClient.post('/billing/checkout/request', { kind, amountMinor }).then(r => r.data);
export const checkGatewayRequest = (id) => axiosClient.post('/billing/checkout/status', { id }).then(r => r.data);
