import assert from "node:assert/strict"
import fs from "node:fs"
import vm from "node:vm"
import { createRequire } from "node:module"
import test from "node:test"
import ts from "typescript"
import { create } from "zustand"
import { renderToStaticMarkup } from "react-dom/server"
import { createElement } from "react"

const require = createRequire(import.meta.url)

test("guest quota badge shows five daily checks without a reputation rank", () => {
  const { ScamQuotaBadge } = load(
    "../src/components/features/check/scam-quota-strip.tsx",
    {
      "next/link": { __esModule: true, default: () => null },
      "motion/react": {},
      "@phosphor-icons/react": {
        ArrowClockwise: () => null,
        WarningCircle: () => null,
      },
      "@/lib/utils": { cn: (...parts) => parts.filter(Boolean).join(" ") },
    }
  )
  const snapshot = { rankName: "Tân Binh", limit: 5, remaining: 5 }
  const guest = renderToStaticMarkup(
    createElement(ScamQuotaBadge, {
      mode: "guest",
      quota: snapshot,
      onRefresh: () => {},
    })
  )
  assert.match(guest, /5\/5/)
  assert.doesNotMatch(guest, /Tân Binh/)
  const user = renderToStaticMarkup(
    createElement(ScamQuotaBadge, {
      mode: "user",
      quota: { ...snapshot, limit: 10, remaining: 10 },
      onRefresh: () => {},
    })
  )
  assert.match(user, /Tân Binh/)
  assert.match(user, /10\/10/)
})

test("public guest checker stays on the guest flow even with a registered session", () => {
  let registeredFlow = false
  const dependencies = new Proxy(
    {
      "react/jsx-runtime": require("react/jsx-runtime"),
      react: require("react"),
      "@/store/auth.store": {
        useAuthStore: (select) =>
          select({ token: "signed-in", user: { role: "REGISTERED_USER" } }),
      },
      "./user-scam-check": {
        UserScamCheck: () => {
          registeredFlow = true
          return null
        },
      },
    },
    { get: (target, id) => target[id] ?? {} }
  )
  const { GuestScamCheck } = load(
    "../src/components/features/check/guest-scam-check.tsx",
    dependencies
  )
  const element = GuestScamCheck({})
  assert.notEqual(element.type, dependencies["./user-scam-check"].UserScamCheck)
  assert.equal(registeredFlow, false)
})

test("guest quota is fetched from the guest API instead of the user quota API", async () => {
  const calls = []
  const { getGuestQuota } = load(
    "../src/features/check/services/guest-check.service.ts",
    {
      "@/lib/api/instance": {
        publicApi: {
          get: async (url, config) => {
            calls.push({ url, config })
            return {
              data: {
                isSuccess: true,
                data: { limit: 5, used: 0, remaining: 5 },
              },
            }
          },
        },
      },
    }
  )
  const result = await getGuestQuota("guest-session")
  assert.equal(result.limit, 5)
  assert.equal(result.remaining, 5)
  assert.deepEqual(calls, [
    {
      url: "/guest/quota",
      config: { headers: { "X-Guest-Session": "guest-session" } },
    },
  ])
})

function load(file, dependencies = {}, globals = {}) {
  const module = { exports: {} }
  const code = ts.transpileModule(
    fs.readFileSync(new URL(file, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }
  ).outputText
  vm.compileFunction(code, [
    "require",
    "module",
    "exports",
    ...Object.keys(globals),
  ])(
    (id) => dependencies[id] ?? require(id),
    module,
    module.exports,
    ...Object.values(globals)
  )
  return module.exports
}
function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}
const quota = (limit = 10) => ({
  userId: 1,
  rankName: "Tân Binh",
  limit,
  used: 8,
  remaining: limit - 8,
  resetsAt: "2026-12-05T00:00:00+07:00",
})
function setup() {
  const auth = create(() => ({ token: "account-a" }))
  const requests = []
  const { useUserQuotaStore: store } = load(
    "../src/features/check/store/user-quota.store.ts",
    {
      "@/store/auth.store": { useAuthStore: auth },
      "../services/user-quota.service": {
        getUserScamCheckQuota: () => {
          const r = deferred()
          requests.push(r)
          return r.promise
        },
      },
    }
  )
  return { auth, requests, store }
}

test("quota requests deduplicate and all callers await the same refresh", async () => {
  const { store, requests } = setup()
  const first = store.getState().fetchQuota()
  assert.equal(store.getState().fetchQuota(), first)
  assert.equal(requests.length, 1)
  requests[0].resolve(quota())
  await first
  assert.equal(store.getState().quota.remaining, 2)
  assert.equal(store.getState().isLoading, false)
})

test("account change while loading starts a new request and discards old data", async () => {
  const { store, requests, auth } = setup()
  const first = store.getState().fetchQuota()
  auth.setState({ token: "account-b" })
  assert.equal(requests.length, 2)
  assert.equal(store.getState().quota, null)
  const second = store.getState().fetchQuota()
  requests[0].resolve(quota(10))
  await first
  assert.equal(store.getState().isLoading, true)
  assert.equal(store.getState().quota, null)
  requests[1].resolve(quota(30))
  await second
  assert.equal(store.getState().quota.limit, 30)
  assert.equal(store.getState().sourceToken, "account-b")
  assert.equal(store.getState().isLoading, false)
  auth.setState({ token: null })
  assert.equal(store.getState().quota, null)
})

test("failed quota reads expose an error and allow a fresh retry", async () => {
  const { store, requests } = setup()
  const first = store.getState().fetchQuota()
  requests[0].reject(new Error("offline"))
  await first
  assert.ok(store.getState().error)
  assert.equal(store.getState().isLoading, false)
  const retry = store.getState().fetchQuota()
  requests[1].resolve(quota(20))
  await retry
  assert.equal(store.getState().quota.limit, 20)
  assert.equal(store.getState().error, null)
})

test("reset timestamps support offset API and legacy guest format", () => {
  const { quotaResetDate } = load("../src/features/check/utils/quota-time.ts")
  assert.equal(
    quotaResetDate("2026-12-05T00:00:00+07:00").toISOString(),
    "2026-12-04T17:00:00.000Z"
  )
  assert.equal(
    quotaResetDate("2026-12-05T00:00:00").toISOString(),
    "2026-12-04T17:00:00.000Z"
  )
})

test("quota lifecycle refreshes on entry, focus, visibility and reset time", () => {
  const effects = [],
    events = new Map(),
    timers = []
  let refreshes = 0
  const snapshot = {
    ...quota(),
    resetsAt: new Date(Date.now() + 60000).toISOString(),
  }
  const window = {
    addEventListener: (name, fn) => events.set(name, fn),
    removeEventListener: (name) => events.delete(name),
    setTimeout: (fn, ms) => {
      timers.push({ fn, ms })
      return 1
    },
    clearTimeout: () => {},
  }
  const document = {
    visibilityState: "visible",
    addEventListener: (name, fn) => events.set(name, fn),
    removeEventListener: (name) => events.delete(name),
  }
  const { useUserQuota } = load(
    "../src/features/check/hooks/use-user-quota.ts",
    {
      react: { useEffect: (fn) => effects.push(fn) },
      "@/store/auth.store": {
        useAuthStore: (select) => select({ token: "a" }),
      },
      "../store/user-quota.store": {
        useUserQuotaStore: () => ({
          sourceToken: "a",
          quota: snapshot,
          fetchQuota: () => {
            refreshes++
            return Promise.resolve()
          },
        }),
      },
      "../utils/quota-time": load("../src/features/check/utils/quota-time.ts"),
    },
    { window, document }
  )
  useUserQuota()
  const cleanups = effects.map((fn) => fn())
  events.get("focus")()
  events.get("visibilitychange")()
  assert.equal(timers.length, 1)
  assert.ok(timers[0].ms > 0 && timers[0].ms < 61000)
  timers[0].fn()
  assert.equal(refreshes, 4)
  cleanups.forEach((fn) => fn?.())
  assert.equal(events.size, 0)
})

test("reputation renders actual rank rights, highest rank, loading and error states", () => {
  const benefits = load(
    "../src/components/features/check/rank-benefits-table.tsx"
  )
  const ranks = [
    {
      id: 1,
      name: "Tân Binh",
      minPoints: 0,
      maxPoints: 99,
      dailyCheckLimit: 10,
    },
    {
      id: 2,
      name: "Hiệp Sĩ",
      minPoints: 100,
      maxPoints: 499,
      dailyCheckLimit: 20,
    },
    {
      id: 3,
      name: "Thủ Lĩnh",
      minPoints: 500,
      maxPoints: null,
      dailyCheckLimit: 30,
    },
  ]
  let state = {
    data: null,
    quota: null,
    error: null,
    isLoading: true,
    refresh: () => {},
  }
  const { UserReputation } = load(
    "../src/components/features/check/user-reputation.tsx",
    {
      "@phosphor-icons/react": {
        ArrowClockwise: () => null,
        ArrowRight: () => null,
        ShieldCheck: () => null,
      },
      "next/link": {
        __esModule: true,
        default: ({ children, ...props }) =>
          createElement("a", props, children),
      },
      "@/features/check/hooks/use-user-reputation": {
        useUserReputation: () => state,
      },
      "@/features/check/utils/quota-time": load(
        "../src/features/check/utils/quota-time.ts"
      ),
      "@/lib/utils": { cn: (...args) => args.join(" ") },
      "./scam-check-theme": {
        useScamCheckTheme: () => ({ theme: { surfaceCard: "" } }),
      },
      "./rank-benefits-table": benefits,
    }
  )
  assert.match(
    renderToStaticMarkup(createElement(UserReputation)),
    /Đang tải hạng uy tín/
  )
  state = { ...state, error: "Không thể tải" }
  assert.match(
    renderToStaticMarkup(createElement(UserReputation)),
    /role="alert"/
  )
  for (const rank of ranks) {
    const q = {
      ...quota(rank.dailyCheckLimit),
      rankName: rank.name,
      remaining: 0,
    }
    state = {
      ...state,
      error: null,
      isLoading: false,
      quota: q,
      data: {
        rankId: rank.id,
        ranks,
        reputationPoints: rank.minPoints,
        nextRank: ranks.find((r) => r.id > rank.id) ?? null,
      },
    }
    const html = renderToStaticMarkup(createElement(UserReputation))
    assert.match(html, /Hạng của bạn/)
    assert.match(html, /Bạn đã hết lượt hôm nay/)
    assert.doesNotMatch(html, /Sentinel|720|500 Lượt AI/)
    if (rank.id === 3) assert.match(html, /Bạn đã đạt hạng cao nhất/)
  }
})
