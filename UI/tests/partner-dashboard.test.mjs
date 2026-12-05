import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import vm from "node:vm"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import test from "node:test"
import ts from "typescript"
const require = createRequire(import.meta.url)
const root = fileURLToPath(new URL("../", import.meta.url))
function load(file, api = {}, aliases = {}) {
  const module = { exports: {} }
  const filename = path.join(root, file)
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText
  vm.compileFunction(source, ["require", "module", "exports"], { filename })(
    (id) =>
      aliases[id] ??
      (id === "@/lib/api/instance" ? { authorizeApi: api } : require(id)),
    module,
    module.exports
  )
  return module.exports
}
const file = "src/features/partner/services/partner-incident.service.ts"
test("incident list forwards filters without accepting a partner identity argument", async () => {
  let call
  const service = load(file, {
    get: async (url, config) => {
      call = { url, config }
      return { data: { data: { data: [] } } }
    },
  })
  await service.getPartnerIncidents({
    search: "fake.example",
    status: "RETRACTED",
    confirmedTo: "2026-11-28",
    page: 2,
  })
  assert.equal(call.url, "/partner/incidents")
  assert.equal(call.config.params.page, 2)
  assert.equal(call.config.params.partnerId, undefined)
})
test("dispute history filters by confirmed case", async () => {
  let query
  const service = load("src/features/dispute/services/dispute.service.ts", {
    get: async (url, config) => {
      query = config.params
      return {
        data: {
          isSuccess: true,
          data: { data: [], totalPages: 0, pageSize: 10 },
        },
      }
    },
  })
  await service.getMyDisputes({ confirmedIndicatorId: 5, page: 0 })
  assert.equal(query.confirmedIndicatorId, 5)
})
test("formal counter evidence reuses existing multipart API and locks case context", async () => {
  let call
  const service = load("src/features/dispute/services/dispute.service.ts", {
    post: async (url, body) => {
      call = { url, body }
      return { data: { data: { id: 9 } } }
    },
  })
  const body = {
    confirmedIndicatorId: 5,
    indicatorType: "URL",
    indicatorValue: "fake.example",
    legalRelationship: "LEGAL_REPRESENTATIVE",
    reason: "Reviewed counter evidence",
    agreeTerms: true,
  }
  await service.submitDispute(body, [
    new File(["proof"], "proof.pdf", { type: "application/pdf" }),
  ])
  assert.equal(call.url, "/disputes")
  assert.deepEqual(JSON.parse(await call.body.get("request").text()), body)
  assert.equal(call.body.getAll("files").length, 1)
})
test("retracted case renders history without submission or warning actions and never renders internal data", () => {
  const React = require("react")
  const { renderToStaticMarkup } = require("react-dom/server")
  const ui = load("src/components/features/partner/incident-ui.tsx")
  const { PartnerIncidentDetail } = load(
    "src/components/features/partner/partner-incident-detail.tsx",
    {},
    {
      "@phosphor-icons/react": new Proxy({}, { get: () => () => null }),
      "@/lib/utils": { cn: (...parts) => parts.filter(Boolean).join(" ") },
      "next/link": {
        default: ({ children, ...props }) =>
          React.createElement("a", props, children),
      },
      "@/features/partner/services/partner-incident.service": {},
      "@/features/dispute/services/dispute.service": {},
      "@/features/partner/hooks/use-incident-resource": {
        useIncidentResource: () => ({
          data: {
            incident: {
              id: 5,
              indicatorType: "URL",
              indicatorValue: "fake.example",
              status: "RETRACTED",
              confirmedAt: "2026-11-28T14:00:00",
              retractedAt: "2026-11-28T15:00:00",
              publicReason: "Safe reviewed reason",
              publicEvidenceSummary: "<script>unsafe text</script>",
              sourceReport: { private: "SECRET_REPORTER" },
            },
            disputes: { data: [], totalPages: 0 },
          },
          retry: () => {},
        }),
      },
      "@/components/features/dispute/dispute-submission-form": {
        DisputeSubmissionForm: () => null,
      },
      "./incident-ui": ui,
      "./partner-dispute-card": { PartnerDisputeCard: () => null },
    }
  )
  const html = renderToStaticMarkup(
    React.createElement(PartnerIncidentDetail, { id: 5 })
  )
  assert.match(html, /Đã rút lại xác nhận/)
  assert.doesNotMatch(
    html,
    /Gửi bằng chứng phản bác|Soạn cảnh báo chính thức|SECRET_REPORTER|<script>/
  )
  assert.match(html, /&lt;script&gt;/)
})
test("Vietnam local timestamps and explicit offsets display consistently", () => {
  const { incidentDate } = load(
    "src/components/features/partner/incident-ui.tsx"
  )
  assert.equal(
    incidentDate("2026-11-28T14:00:00"),
    incidentDate("2026-11-28T07:00:00Z")
  )
})

test("dispute verdict submits only decision and reason", async () => {
  let call
  const service = load(
    "src/features/moderator/services/moderator-dispute.service.ts",
    {
      put: async (url, body) => {
        call = { url, body }
        return {
          data: {
            isSuccess: true,
            data: { resolutionAction: "UPHOLD" },
          },
        }
      },
    }
  )
  await service.submitDisputeVerdict({
    disputeId: 41,
    verdict: "UPHOLD",
    correctedPartnerId: 10,
    expectedIndicatorVersion: 2,
    publicReason: "Reviewed brand",
    publicEvidenceSummary: "Safe summary",
    reason: "Brand association was incorrect",
  })
  assert.equal(call.url, "/moderator/disputes/41")
  assert.deepEqual(JSON.parse(JSON.stringify(call.body)), {
    verdict: "UPHOLD",
    reason: "Brand association was incorrect",
  })
})

test("partner suggestions send source identity instead of moderator search terms", async () => {
  let call
  const service = load(file, {
    post: async (url, body) => {
      call = { url, body }
      return {
        data: {
          data: [
            { id: 7, name: "VMOS", reasons: ["Tên thương hiệu xuất hiện"] },
          ],
        },
      }
    },
  })
  const result = await service.getIncidentPartnerSuggestions({ reportId: 41 })
  assert.equal(call.url, "/moderator/confirmed-indicators/partner-suggestions")
  assert.deepEqual(call.body, { reportId: 41 })
  assert.equal(result[0].name, "VMOS")
})
function renderSuggestionFields(suggestions) {
  const React = require("react")
  const { renderToStaticMarkup } = require("react-dom/server")
  let selections = 0
  const { IncidentPublicationFields } = load(
    "src/components/features/moderator/incident-publication-fields.tsx",
    {},
    {
      "@phosphor-icons/react": new Proxy({}, { get: () => () => null }),
      "@/lib/utils": { cn: (...parts) => parts.filter(Boolean).join(" ") },
      "@/features/partner/services/partner-incident.service": {
        getIncidentPartnerSuggestions: async () => suggestions,
      },
      "@/features/partner/hooks/use-partner-suggestions": {
        usePartnerSuggestions: () => ({ data: suggestions, retry: () => {} }),
      },
      "@/components/features/partner/incident-ui": load(
        "src/components/features/partner/incident-ui.tsx"
      ),
    }
  )
  const html = renderToStaticMarkup(
    React.createElement(IncidentPublicationFields, {
      value: { publicReason: "", publicEvidenceSummary: "" },
      suggestionContext: { reportId: 41 },
      onChange: () => {
        selections++
      },
    })
  )
  return { html, selections }
}
test("suggestions replace manual search and pagination without silently selecting a partner", () => {
  const { html, selections } = renderSuggestionFields([
    {
      id: 7,
      name: "VMOS",
      reasons: ["Tên thương hiệu xuất hiện trong nội dung hồ sơ"],
    },
  ])
  assert.match(html, /VMOS/)
  assert.match(html, /Tên thương hiệu xuất hiện/)
  assert.doesNotMatch(
    html,
    /<select|type="text"|>Trước<|>Sau<|Tên thương hiệu hoặc tên pháp lý/
  )
  assert.equal(selections, 0)
  assert.match(html, /Không liên kết đối tác/)
})
test("empty suggestions explain why no partner is linked", () => {
  const { html } = renderSuggestionFields([])
  assert.match(html, /Chưa tìm thấy đối tác đã xác minh phù hợp/)
  assert.match(html, /Không liên kết đối tác/)
})

test("dispute review exposes only retract and uphold without brand fields", () => {
  const React = require("react")
  const { renderToStaticMarkup } = require("react-dom/server")
  const { DisputeVerdictForm } = load(
    "src/components/features/moderator/dispute-verdict-form.tsx",
    {},
    {
      "@/features/moderator/constants/moderation-reason-codes": load("src/features/moderator/constants/moderation-reason-codes.ts"),
      "@phosphor-icons/react": {
        ArrowUUpLeft: () => null,
        ShieldCheck: () => null,
        Info: () => null,
      },
    }
  )
  const html = renderToStaticMarkup(
    React.createElement(DisputeVerdictForm, {
      disputeId: "AP-2026-0041",
      onSubmit: async () => {},
    })
  )
  assert.match(html, /Thu hồi chỉ số/)
  assert.match(html, /Duy trì quyết định/)
  assert.doesNotMatch(
    html,
    /liên kết thương hiệu|Gợi ý đối tác|Tóm tắt bằng chứng/
  )
  assert.equal((html.match(/type="button"/g) ?? []).length, 2)
})

test("confirmed partner summary displays approved publication without editing controls", () => {
  const React = require("react")
  const { renderToStaticMarkup } = require("react-dom/server")
  const ui = load("src/components/features/partner/incident-ui.tsx")
  const { ConfirmedIndicatorSummary } = load(
    "src/components/features/moderator/confirmed-indicator-summary.tsx",
    {},
    {
      "@/features/partner/services/partner-incident.service": {},
      "@/features/partner/hooks/use-incident-resource": {
        useIncidentResource: () => ({
          data: {
            partnerId: 7,
            partnerName: "FPT Software",
            status: "ACTIVE",
            partnerReviewedAt: "2026-11-29T14:00:00",
            publicReason: "Reviewed public reason",
            publicEvidenceSummary: "Safe evidence summary",
          },
        }),
      },
      "@/components/features/partner/incident-ui": ui,
    }
  )
  const html = renderToStaticMarkup(
    React.createElement(ConfirmedIndicatorSummary, { id: 5 })
  )
  assert.match(html, /FPT Software/)
  assert.match(html, /Reviewed public reason/)
  assert.match(html, /Safe evidence summary/)
  assert.doesNotMatch(html, /<form|<input|<textarea|<button|sticky/)
})

test("dispute card separates status, dates, required evidence and safe decision text", () => {
  const React = require("react")
  const { renderToStaticMarkup } = require("react-dom/server")
  const ui = load("src/components/features/partner/incident-ui.tsx")
  const icons = Object.fromEntries(
    [
      "Clock",
      "MagnifyingGlass",
      "WarningCircle",
      "CheckCircle",
      "XCircle",
      "FileText",
    ].map((name) => [name, () => null])
  )
  const { PartnerDisputeCard } = load(
    "src/components/features/partner/partner-dispute-card.tsx",
    {},
    {
      "@phosphor-icons/react": icons,
      "./incident-ui": ui,
    }
  )
  const render = (fields) =>
    renderToStaticMarkup(
      React.createElement(PartnerDisputeCard, {
        dispute: {
          disputeCode: "DSP-24",
          createdAt: "2026-11-29T14:00:00",
          ...fields,
        },
      })
    )
  const pending = render({ status: "PENDING" })
  assert.match(pending, /DSP-24/)
  assert.match(pending, /Chờ xét duyệt/)
  assert.match(pending, /Đã tiếp nhận hồ sơ/)
  assert.doesNotMatch(pending, /Đã xử lý:/)
  const supplement = render({
    status: "NEEDS_MORE_INFO",
    supplementReason: "Giấy ủy quyền",
    supplementDeadline: "2026-12-01T14:00:00",
  })
  assert.match(supplement, /Giấy ủy quyền/)
  assert.match(supplement, /Hạn bổ sung:/)
  const resolved = render({
    status: "REJECTED",
    progressMessage: "Old pending message",
    resolvedAt: "2026-11-30T14:00:00",
    resolutionReason: "<script>unsafe</script>",
  })
  assert.match(resolved, /Đã từ chối/)
  assert.match(resolved, /Đã xử lý:/)
  assert.match(resolved, /&lt;script&gt;/)
  assert.doesNotMatch(resolved, /Old pending message|<script>/)
})


test("partner suggestion explains matched OCR and indicator sources without selecting a partner", () => {
  const { html, selections } = renderSuggestionFields([{
    id: 7,
    name: "Viettel",
    reasons: ["Tên miền gần giống viettel.com.vn, khác 1 ký tự"],
    matchSources: [
      { sourceType: "INDICATOR", evidenceId: null, sourceLabel: "Đối tượng được báo cáo",
        sourceText: "viette1.com.vn", reasons: ["Tên miền gần giống viettel.com.vn, khác 1 ký tự"] },
      { sourceType: "EVIDENCE_OCR", evidenceId: 18, sourceLabel: "OCR bằng chứng #18 · sms.png",
        sourceText: "My Viettel <script>alert(1)</script>", reasons: ["Tên thương hiệu xuất hiện trong nội dung hồ sơ"] },
    ],
  }])
  assert.match(html, /Vì sao gợi ý đối tác này/)
  assert.match(html, /Đối tượng được báo cáo/)
  assert.match(html, /OCR bằng chứng #18/)
  assert.match(html, /viette1.com.vn/)
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(html, /<script>/)
  assert.equal(selections, 0)
})
