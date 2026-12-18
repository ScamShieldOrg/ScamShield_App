import type { DashboardRegionOption } from "@/features/dashboard/types/dashboard.types"

function normalizeProvince(name: string) {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z]+/g, " ")
    .trim()
    .replace(/^(tinh|thanh pho|tp|city of) /, "")
    .replace(/ (province|city)$/, "")
}

export async function locateReportProvince(regions: DashboardRegionOption[]) {
  if (!navigator.geolocation) return undefined

  const { coords } = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      ({ code }) => {
        const message = {
          1: "Trình duyệt hoặc hệ điều hành đang chặn quyền vị trí.",
          2: "Thiết bị chưa xác định được tọa độ.",
          3: "Thiết bị chưa trả về tọa độ trong thời gian chờ.",
        }[code] ?? "Không lấy được tọa độ từ thiết bị."
        reject(new Error(message))
      },
      { timeout: 15000, maximumAge: 60000 }
    )
  })
  const params = new URLSearchParams({
    latitude: String(coords.latitude),
    longitude: String(coords.longitude),
    localityLanguage: "vi",
  })
  const location = await fetch(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?${params}`,
    {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(8000),
    }
  )
    .then((response) => {
      if (!response.ok) throw new Error(String(response.status))
      return response.json()
    })
    .catch(() => {
      throw new Error("Đã lấy được tọa độ nhưng dịch vụ tra cứu tỉnh/thành không phản hồi hợp lệ.")
    })
  if (
    location?.countryCode !== "VN" ||
    typeof location.principalSubdivision !== "string"
  ) {
    return undefined
  }

  const province = normalizeProvince(location.principalSubdivision)
  return regions.find((region) => normalizeProvince(region.name) === province)
}
