import { useQuery } from "@tanstack/react-query";
import { getLatestAmbientVisit } from "./previsitApi";

export const ambientVisitKey = (patientKey) => ["ambientVisit", patientKey];

export default function useAmbientVisit(patientKey) {
  const query = useQuery({
    queryKey: ambientVisitKey(patientKey),
    queryFn: () =>
      getLatestAmbientVisit(patientKey).catch((err) => {
        if (err?.response?.status === 404) return null;
        throw err;
      }),
    enabled: !!patientKey,
    retry: false,
    staleTime: 0,
  });

  return {
    visit: query.data || null,
    isLoading: query.isLoading,
    error: query.isError ? query.error?.response?.data?.message || "Could not load the visit recording" : null,
  };
}
