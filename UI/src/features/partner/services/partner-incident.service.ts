import axios from "axios"
import { authorizeApi } from "@/lib/api/instance"
import type {
  PartnerIncident,
  IncidentPage,
  PartnerIncidentSummary,
  PartnerSuggestion,
  PartnerSuggestionContext,
} from "../types/partner-incident.types"
export function incidentError(error: unknown): string {
  return axios.isAxiosError(error)
    ? error.response?.data?.message ||
        "Không thể tải dữ liệu. Vui lòng thử lại."
    : error instanceof Error
      ? error.message
      : "Không thể tải dữ liệu. Vui lòng thử lại."
}
async function get<T>(url: string, params?: Record<string, string | number>) {
  return (await authorizeApi.get<{ data: T }>(url, { params })).data.data
}
export const getPartnerIncidents = (params: Record<string, string | number>) =>
  get<IncidentPage<PartnerIncident>>("/partner/incidents", params)
export const getPartnerIncidentSummary = (
  params: Record<string, string | number> = {}
) => get<PartnerIncidentSummary>("/partner/incidents/summary", params)
export const getPartnerIncident = (id: number) =>
  get<PartnerIncident>(`/partner/incidents/${id}`)
export const getConfirmedIndicator = (id: number) =>
  get<PartnerIncident>(`/moderator/confirmed-indicators/${id}`)
export async function getIncidentPartnerSuggestions(
  context: PartnerSuggestionContext
) {
  return (
    await authorizeApi.post<{ data: PartnerSuggestion[] }>(
      "/moderator/confirmed-indicators/partner-suggestions",
      context
    )
  ).data.data
}
