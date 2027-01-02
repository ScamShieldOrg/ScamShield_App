import { authorizeApi } from "@/lib/api/instance"
import {
  HistoryItem,
  ScamCheckRiskCounts,
  ScamCheckHistoryParams,
  ScamCheckHistoryResponse,
  HistoryApiResponse,
} from "../types/history.types"
import axios from "axios"

export const MOCK_HISTORY_ITEMS: HistoryItem[] = [
  {
    id: "1",
    timestamp: "12/05/2025 • 14:28:11",
    isRetroactive: true,
    targetType: "PHONE",
    targetValue: "+84 912.443.882",
    snippet: "+84 912.443.882",
    category: "Số điện thoại",
    verdictLabel: "Lừa Đảo Nguy Cơ Cao",
    verdictStatus: "DANGEROUS",
    riskScore: 98,
  },
  {
    id: "2",
    timestamp: "16/05/2025 • 09:14:02",
    targetType: "URL",
    targetValue: "https://dichvucong-vneid-capnhat.gov-vn.info/apl...",
    snippet: "https://dichvucong-vneid-capnhat.gov-vn.info/apl...",
    category: "Đường dẫn (URL)",
    verdictLabel: "Lừa Đảo Nguy Cơ Cao",
    verdictStatus: "DANGEROUS",
    riskScore: 99,
  },
  {
    id: "3",
    timestamp: "15/05/2025 • 18:40:55",
    targetType: "MESSAGE",
    targetValue:
      '"VCB Digibank: QK dang thuc hien giao dich 2,500,000 VND tai he thong POS..."',
    snippet:
      '"VCB Digibank: QK dang thuc hien giao dich 2,500,000 VND tai he thong POS..."',
    category: "Tin nhắn",
    verdictLabel: "An Toàn Chính Hãng",
    verdictStatus: "SAFE",
    riskScore: 3,
  },
  {
    id: "4",
    timestamp: "13/05/2025 • 11:22:40",
    targetType: "BANK_ACCOUNT",
    targetValue: "STK: 104889201992 - VPBank (VU HOANG ANH)",
    snippet: "STK: 104889201992 - VPBank (VU HOANG ANH)",
    category: "Tài khoản ngân hàng",
    verdictLabel: "Chưa Đủ Dữ Liệu",
    verdictStatus: "UNKNOWN",
    riskScore: 15,
  },
]

function extractErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data
    return data?.message || data?.error || fallback
  }
  return error instanceof Error ? error.message : fallback
}

/**
 * Lấy danh sách lịch sử kiểm tra lừa đảo của người dùng kèm phân trang và thống kê rủi ro
 */
export async function getScamCheckHistory(
  params?: ScamCheckHistoryParams
): Promise<ScamCheckHistoryResponse> {
  try {
    const queryParams: Record<string, unknown> = {
      page: params?.page ?? 0,
      size: params?.size ?? 10,
      timeRange: params?.timeRange || "all",
      targetType: params?.targetType || "all",
      riskStatus: params?.riskStatus || "ALL",
    }

    if (params?.search && params.search.trim()) {
      queryParams.search = params.search.trim()
    }

    const res = await authorizeApi.get<HistoryApiResponse<ScamCheckHistoryResponse>>(
      "/history",
      { params: queryParams }
    )

    if (res.data?.isSuccess && res.data?.data) {
      return res.data.data
    }

    return {
      items: {
        data: [],
        currentPage: 0,
        totalItems: 0,
        totalPages: 0,
        pageSize: 10,
        hasNext: false,
        hasPrevious: false,
      },
      riskCounts: {
        all: 0,
        dangerous: 0,
        suspicious: 0,
        safe: 0,
        unknown: 0,
      },
      periodLabel: "",
    }
  } catch (error) {
    console.error("Lỗi khi tải lịch sử kiểm tra:", error)
    throw new Error(
      extractErrorMessage(error, "Không thể tải lịch sử kiểm tra")
    )
  }
}

/**
 * Lấy số lượng thống kê theo phân loại rủi ro
 */
export async function getRiskCounts(): Promise<ScamCheckRiskCounts> {
  try {
    const res = await authorizeApi.get<HistoryApiResponse<ScamCheckRiskCounts>>(
      "/history/risk-counts"
    )

    if (res.data?.isSuccess && res.data?.data) {
      return res.data.data
    }

    return {
      all: 0,
      dangerous: 0,
      suspicious: 0,
      safe: 0,
      unknown: 0,
    }
  } catch (error) {
    console.error("Lỗi khi tải thống kê rủi ro:", error)
    throw new Error(
      extractErrorMessage(error, "Không thể tải thống kê rủi ro")
    )
  }
}

/**
 * Xóa/ẩn mềm danh sách các bản ghi lịch sử kiểm tra theo IDs
 */
export async function deleteHistoryItems(
  ids: (string | number)[]
): Promise<void> {
  try {
    const numericIds = ids.map((id) => Number(id)).filter((id) => !isNaN(id))
    if (numericIds.length === 0) return

    const res = await authorizeApi.delete<HistoryApiResponse<void>>(
      "/history",
      {
        data: numericIds,
        params: { ids: numericIds.join(",") },
      }
    )

    if (!res.data?.isSuccess && res.status >= 400) {
      throw new Error(res.data?.message || "Xóa lịch sử kiểm tra thất bại")
    }
  } catch (error) {
    console.error("Lỗi khi xóa lịch sử kiểm tra:", error)
    throw new Error(
      extractErrorMessage(error, "Không thể xóa các bản ghi lịch sử đã chọn")
    )
  }
}
