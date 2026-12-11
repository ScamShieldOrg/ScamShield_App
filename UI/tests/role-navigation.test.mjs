import assert from "node:assert/strict"
import fs from "node:fs"
import vm from "node:vm"
import { createRequire } from "node:module"
import test from "node:test"
import ts from "typescript"

const require = createRequire(import.meta.url)
function load(file, dependencies = {}, browser = {}) {
  const loaded = { exports: {} }
  const code = ts.transpileModule(
    fs.readFileSync(new URL(file, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }
  ).outputText
  vm.compileFunction(code, ["require", "module", "exports", "window"])(
    (id) => dependencies[id] ?? require(id),
    loaded,
    loaded.exports,
    browser
  )
  return loaded.exports
}

const navigation = load("../src/lib/auth/role-navigation.ts")
const { getRoleRedirect, ROLE_HOME } = navigation

test("all role pairs: own layout allowed, other layouts redirect home", () => {
  for (const [role, home] of Object.entries(ROLE_HOME)) {
    for (const [area, pathname] of Object.entries(ROLE_HOME)) {
      const expected = role === area ? null : role === "GUEST" ? "/login" : home
      assert.equal(
        getRoleRedirect(role, role !== "GUEST", [area], pathname),
        expected,
        `${role} visiting ${pathname}`
      )
    }
  }
})

test("guest subpages map to existing user pages with the same suffix", () => {
  for (const suffix of [
    "",
    "/check",
    "/blacklist",
    "/dashboard",
    "/education",
    "/leaderboard",
    "/dispute",
  ]) {
    assert.equal(
      getRoleRedirect("REGISTERED_USER", true, ["GUEST"], `/guest${suffix}`),
      `/user${suffix}`
    )
    const page = suffix || "/"
    assert.ok(
      fs.existsSync(
        new URL(`../src/app/(user)/user${page}/page.tsx`, import.meta.url)
      )
    )
  }
  assert.equal(
    getRoleRedirect("REGISTERED_USER", true, ["GUEST"], "/"),
    "/user"
  )
})

test("anonymous and unresolved authenticated sessions fail closed", () => {
  assert.equal(getRoleRedirect(null, false, ["GUEST"], "/guest"), null)
  assert.equal(
    getRoleRedirect("ADMINISTRATOR", false, ["ADMINISTRATOR"], "/admin"),
    "/login"
  )
  assert.equal(
    getRoleRedirect(null, true, ["REGISTERED_USER"], "/user"),
    "/forbidden"
  )
})

test("guard waits for session restore, preserves URL suffix, and hides disallowed UI immediately", () => {
  let session = { isInitialized: false, token: null, role: null }
  let pathname = "/guest/blacklist"
  const redirects = []
  let effects = []
  const router = { replace: (url) => redirects.push(url) }
  const { RoleGuard } = load(
    "../src/components/shared/role-guard.tsx",
    {
      react: { useEffect: (callback) => effects.push(callback) },
      "next/navigation": {
        useRouter: () => router,
        usePathname: () => pathname,
      },
      "@/providers/auth-provider": { useAuthSession: () => session },
      "@/lib/auth/role-navigation": navigation,
    },
    { location: { search: "?tab=whitelist&search=abc", hash: "#results" } }
  )
  function render(allowedRoles) {
    effects = []
    const result = RoleGuard({ allowedRoles, children: "protected-content" })
    effects.forEach((effect) => effect())
    return result
  }
  assert.notEqual(render(["GUEST"]).props.children, "protected-content")
  assert.deepEqual(redirects, [])
  session = { isInitialized: true, token: "token", role: "REGISTERED_USER" }
  assert.notEqual(render(["GUEST"]).props.children, "protected-content")
  assert.deepEqual(redirects, [
    "/user/blacklist?tab=whitelist&search=abc#results",
  ])
  pathname = "/user/blacklist"
  assert.equal(render(["REGISTERED_USER"]).props.children, "protected-content")
  session = { ...session, role: "ADMINISTRATOR" }
  assert.notEqual(
    render(["REGISTERED_USER"]).props.children,
    "protected-content"
  )
  assert.equal(redirects.at(-1), "/admin")
  session = { isInitialized: true, token: null, role: null }
  assert.notEqual(
    render(["REGISTERED_USER"]).props.children,
    "protected-content"
  )
  assert.equal(redirects.at(-1), "/login")
  assert.equal(render(["GUEST"]).props.children, "protected-content")
})
