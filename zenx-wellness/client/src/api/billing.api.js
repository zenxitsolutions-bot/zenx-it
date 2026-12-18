import { axiosClient } from './axiosClient';
const path = (id) => id ? `/billing/clients/${id}` : '/billing/me';
export const getBilling = (id) => axiosClient.get(path(id)).then((r) => r.data);
export const getBillingOverview = (params) => axiosClient.get('/billing/overview', {params}).then((r) => r.data);
export const saveBilling = ({ clientId, action, values }) => {
  const url = `${path(clientId)}${action ? `/${action}` : ''}`;
  const method = !action ? 'put' : ['automation', 'access'].includes(action) ? 'patch' : 'post';
  return axiosClient[method](url, values).then((r) => r.data);
};
