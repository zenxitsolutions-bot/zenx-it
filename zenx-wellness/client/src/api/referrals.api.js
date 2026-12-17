import { axiosClient } from './axiosClient';
export const getReferrals = () => axiosClient.get('/referrals').then((r) => r.data);
export const saveReferralSettings = (values) => axiosClient.put('/referrals/settings', values).then((r) => r.data);
