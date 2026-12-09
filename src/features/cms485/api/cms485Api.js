import http from "../../../api/httpClient";

export const startCms485Fill = (data) => http.post("/v1/get_filled_485", data, { withAuth: true });

export const getCms485Progress = (jobId) => http.get(`/v1/form_485/progress/${jobId}`);

export const extractCms485 = (data) => http.post("/v1/cms485/extract", data, { withAuth: true });

export const getCms485Status = (jobId) => http.get(`/v1/cms485/status/${jobId}`, { withAuth: true });

export const saveCms485 = (data) => http.post("/v1/cms485/save", data, { withAuth: true });

export const createCms485Pdf = (data) => http.post("/v1/cms485/pdf", data, { withAuth: true });
