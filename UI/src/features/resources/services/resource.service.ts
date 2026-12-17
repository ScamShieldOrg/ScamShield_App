import { publicApi } from "@/lib/api/instance"
import {
  BlacklistApiResponse,
  BlacklistResourceFilterRequest,
  CommunityFeedApiResponse,
  CommunityFeedFilterRequest,
  PaginatedBlacklistResponse,
  PaginatedCommunityFeedResponse,
  PaginatedWhitelistResponse,
  WhitelistApiResponse,
  WhitelistResourceFilterRequest,
} from "@/types/resource"

export const resourceService = {
  getBlackList: async (
    params?: BlacklistResourceFilterRequest,
    signal?: AbortSignal
  ): Promise<PaginatedBlacklistResponse> => {
    const response = await publicApi.get<BlacklistApiResponse>(
      "/resources/blacklist",
      {
        params: {
          page: params?.page ?? 0,
          size: params?.size ?? 5,
          keyword: params?.keyword?.trim() ? params.keyword.trim() : undefined,
          resourceType: params?.resourceType?.trim()
            ? params.resourceType.trim()
            : undefined,
        },
        signal,
      }
    )
    return response.data.data
  },
  getBlacklistImages: async (
    id: number,
    signal?: AbortSignal
  ): Promise<string[]> => {
    const response = await publicApi.get<{ data: string[] }>(
      `/resources/blacklist/${id}/images`,
      { signal }
    )
    return response.data.data
  },
  getWhiteList: async (
    params?: WhitelistResourceFilterRequest,
    signal?: AbortSignal
  ): Promise<PaginatedWhitelistResponse> => {
    const response = await publicApi.get<WhitelistApiResponse>(
      "/resources/whitelist",
      {
        params: {
          page: params?.page ?? 0,
          size: params?.size ?? 5,
          keyword: params?.keyword?.trim() || undefined,
          sortBy: params?.sortBy ?? "newest",
        },
        signal,
      }
    )
    return response.data.data
  },
  getCommunityFeed: async (
    params?: CommunityFeedFilterRequest,
    signal?: AbortSignal
  ): Promise<PaginatedCommunityFeedResponse> => {
    const response = await publicApi.get<CommunityFeedApiResponse>(
      "/resources/community-feed",
      {
        params: {
          page: params?.page ?? 0,
          size: params?.size ?? 5,
          keyword: params?.keyword?.trim() || undefined,
          source: params?.source?.trim() || undefined,
          indicatorType: params?.indicatorType?.trim() || undefined,
          categoryCode: params?.categoryCode?.trim() || undefined,
        },
        signal,
      }
    )
    return response.data.data
  },
}
