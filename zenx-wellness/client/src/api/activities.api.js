import { axiosClient } from './axiosClient';
export const listActivities = () => axiosClient.get('/activities').then((r) => r.data);
export const saveActivity = ({ _id, ...data }) => (_id ? axiosClient.put(`/activities/${_id}`,data) : axiosClient.post('/activities',data)).then((r) => r.data);
export const listActivityAssignments = (params) => axiosClient.get('/activities/assignments',{params}).then((r) => r.data);
export const assignActivity = (data) => axiosClient.post('/activities/assignments',data).then((r) => r.data);
export const removeActivityAssignment = (id) => axiosClient.delete(`/activities/assignments/${id}`);
export const setActivityStatus = ({id,...data}) => axiosClient.patch(`/activities/assignments/${id}/status`,data);
