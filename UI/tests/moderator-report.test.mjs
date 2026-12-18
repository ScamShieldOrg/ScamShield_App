import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import vm from "node:vm"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import test from "node:test"
import ts from "typescript"
const root = fileURLToPath(new URL("../", import.meta.url))
const require = createRequire(import.meta.url)
function load(file, api = {}, aliases = {}) {
  const filename = path.join(root, file)
  const module = { exports: {} }
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText
  vm.compileFunction(source, ["require", "module", "exports"], { filename })(id => aliases[id] ?? (id === "@/store/auth.store" ? { useAuthStore: { getState: () => ({ token: "test-token" }) } } : id === "@/lib/api/instance" ? { authorizeApi: api } : id === "@/features/report/utils/report-status" ? load("src/features/report/utils/report-status.ts") : require(id)), module, module.exports)
  return module.exports
}
const serviceFile = "src/features/moderator/services/moderator-report.service.ts"
const policy = load("src/features/moderator/report-review.ts")
const reasonCodes = load("src/features/moderator/constants/moderation-reason-codes.ts")
const icons = new Proxy({}, { get: () => () => null })
const cn = (...parts) => parts.filter(Boolean).join(" ")

test("similarity percentages distinguish missing scores from zero", () => {
  const { similarityPercentage } = load("src/features/moderator/evidence-analysis.ts")
  assert.equal(similarityPercentage(0.84375), "84,4%")
  assert.equal(similarityPercentage(1), "100%")
  assert.equal(similarityPercentage(0), "0%")
  for (const score of [null, undefined, NaN, Infinity, -0.1, 1.1])
    assert.equal(similarityPercentage(score), "Chưa có dữ liệu")
})

test("evidence preview renders image and OCR scores independently", () => {
  const React = require("react")
  const { renderToStaticMarkup } = require("react-dom/server")
  const { ReportEvidencePreview } = load("src/components/features/moderator/report-evidence-preview.tsx", {}, {
    "@phosphor-icons/react": icons,
    "next/link": { default: ({ children, ...props }) => React.createElement("a", props, children) },
    "@/components/features/report/evidence-viewer": { EvidenceViewerButton: ({ children }) => React.createElement("button", {}, children) },
    "@/components/features/report/evidence-image-editor": { EvidenceImageEditor: () => null },
    "@/components/features/report/report-privacy-notice": { ReportPrivacyNotice: () => null },
    "@/features/moderator/report-review": policy,
    "@/features/moderator/evidence-analysis": load("src/features/moderator/evidence-analysis.ts"),
    "@/features/moderator/services/moderator-report.service": {},
  })
  const html = renderToStaticMarkup(React.createElement(ReportEvidencePreview, { evidences: [{
    id: "ev-1", name: "proof.pdf", type: "PDF", analysisStatus: "PARTIAL",
    similarEvidenceCount: 1, similarEvidences: [{ evidenceId: 2, reportId: 3, sameReporter: false,
      matchTypes: ["PHASH", "OCR_TEXT"], imageSimilarity: 0.875, textSimilarity: 0.92 }],
  }] }))
  assert.match(html, /87,5%/)
  assert.match(html, /92%/)
  assert.match(html, /Phân tích chưa đầy đủ/)
  assert.match(html, /\/moderator\/reports\/3/)
  assert.doesNotMatch(html, /Chưa tìm thấy/)
})
test("review permissions use server capability without revealing moderator identities", () => {
  assert.equal(policy.ownsReportReview({ status: "In Review", canReview: true }), true)
  for (const item of [{ status: "Pending", canReview: true }, { status: "In Review", canReview: false }, { status: "In Review" }]) assert.equal(policy.ownsReportReview(item), false)
})

test("evidence URLs reject executable or malformed links", () => {
  for (const value of ["javascript:alert(1)", "data:text/html,test", "/local", undefined]) assert.equal(policy.safeEvidenceUrl(value), undefined)
  assert.equal(policy.safeEvidenceUrl("https://files.example/a.pdf"), "https://files.example/a.pdf")
})
test("decision sends the selected report, reason code and trimmed justification", async () => {
  const reason = "Đã đối chiếu bằng chứng lừa đảo với thông tin người báo cáo"
  const client = load(serviceFile, { put: async (url, body) => {
    assert.equal(url, "/moderator/reports/41")
    assert.deepEqual(body, {
      decision: "APPROVE", reasonCode: "VERIFIED_SCAM_EVIDENCE", reason,
      categoryId: 2, impersonatedPartnerId: undefined,
      publicReason: undefined, publicEvidenceSummary: undefined,
    })
    assert.equal(Object.hasOwn(body, "selectedTaxonomies"), false)
    return { data: { isSuccess: true, message: "Đã duyệt", data: { rawId: 41, status: "Approved" } } }
  } })
  assert.equal((await client.submitModerationDecision({
    reportId: "CS-2026-0041", decision: "APPROVE", reasonCode: "VERIFIED_SCAM_EVIDENCE",
    reason: `  ${reason}  `, categoryId: 2,
  })).data.status, "Approved")
})

test("API failures never fall back to mock reports", async () => {
  const client = load(serviceFile, { get: async () => ({ data: { isSuccess: false, message: "Không có quyền", data: null } }) })
  await assert.rejects(client.getModeratorReportById(41), /Không có quyền/)
  await assert.rejects(client.getModeratorReportQueue(), /Không có quyền/)
})
test("malformed report IDs cannot target another resource", () => {
  const client = load(serviceFile)
  for (const value of ["abc41", "41/../12", -1, 0, "9007199254740992"]) assert.throws(() => client.parseReportNumericId(value))
})

test("withdrawn status is normalized for Vietnamese labels and cannot be treated as pending", async () => {
  const client = load(serviceFile, { get: async () => ({ data: { success: true, data: { rawId: 41, status: "WITHDRAWN" } } }) })
  assert.equal((await client.getModeratorReportById(41)).status, "Withdrawn")
})

test("review detail enables only assigned owner while reviewing", () => {
  const React = require("react")
  const { renderToStaticMarkup } = require("react-dom/server")
  const { ReportQueueDetailView } = load("src/components/features/moderator/report-queue-detail-view.tsx", {}, {
    "@/features/moderator/report-review": policy,
    "@/store/auth.store": { useAuthStore: selector => selector({ user: { userId: "12" } }) },
    "@phosphor-icons/react": icons,
    "next/link": { default: ({ children, ...props }) => React.createElement("a", props, children) },
    "@/lib/utils": { cn },
    "@/features/report/utils/report-phone": load("src/features/report/utils/report-phone.ts"),
    "@/components/shared/expandable-icon-action": { ExpandableIconButton: ({ label, onClick }) => React.createElement("button", { onClick }, label) },
    "./confirmed-indicator-summary": { ConfirmedIndicatorSummary: () => null },
    "./abuse-escalation/moderator-escalate-modal": { ModeratorEscalateModal: () => null },
    "./report-evidence-preview": { ReportEvidencePreview: () => null },
    "@/components/features/report/report-audio-evidence": { ReportAudioEvidence: () => null },
    "./report-decision-form": { ReportDecisionForm: () => React.createElement("p", {}, "DECISION_FORM") },
  })
  const item = { id: "CS-2026-0041", status: "In Review", canReview: true, whitelisted: true, whitelistMatches: [{ whitelistEntryId: 7, legalName: "Doanh nghiệp tin cậy" }], evidences: [] }
  const render = (value, busy = false) => renderToStaticMarkup(React.createElement(ReportQueueDetailView, { item: value, busy, onStartReview: async () => {}, onDecisionSubmitted: async () => {} }))
  assert.match(render(item), /DECISION_FORM/)
  assert.match(render(item), /Doanh nghiệp tin cậy/)
  assert.doesNotMatch(render({ ...item, canReview: false }), /DECISION_FORM/)
  assert.doesNotMatch(render({ ...item, status: "Pending" }), /DECISION_FORM/)
  assert.match(render({ ...item, status: "Pending" }), /Kiểm duyệt báo cáo/)
  assert.match(render({ ...item, status: "Pending" }, true), /Đang mở phiên duyệt/)
  assert.doesNotMatch(render({ ...item, status: "Pending", canReview: false }), /Kiểm duyệt báo cáo/)
  assert.doesNotMatch(render({ ...item, status: "Approved" }), /DECISION_FORM/)
})



test("decision form tracks draft changes and submits without brand linking or reason dropdown", async () => {
  const React = require("react")
  const state = []
  let cursor = 0
  const changes = []
  const submissions = []
  const { ReportDecisionForm } = load("src/components/features/moderator/report-decision-form.tsx", {}, {
    "@phosphor-icons/react": icons,
    "@/features/moderator/constants/moderation-reason-codes": reasonCodes,
    "@/lib/utils": { cn },
    "@/features/report/services/report.service": { getReportCategories: async () => [] },
    react: { ...React, useEffect: () => {}, useRef: initial => ({ current: initial }), useState: initial => {
      const index = cursor++
      if (!(index in state)) state[index] = initial
      return [state[index], value => { state[index] = value }]
    } },
  })
  const render = () => { cursor = 0; return ReportDecisionForm({ reportId: 41, selectedTaxonomies: [], onSubmit: async payload => submissions.push(payload), onDirtyChange: dirty => changes.push(dirty) }) }
  const find = (node, predicate) => {
    if (!node || typeof node !== "object") return undefined
    if (predicate(node)) return node
    for (const child of React.Children.toArray(node.props?.children)) {
      const found = find(child, predicate)
      if (found) return found
    }
  }
  const textarea = () => find(render(), node => node.type === "textarea")
  render()
  assert.deepEqual(changes, [])
  textarea().props.onChange({ target: { value: "Ghi chú" } })
  assert.equal(changes.at(-1), true)
  textarea().props.onChange({ target: { value: "" } })
  assert.equal(changes.at(-1), false)
  const approve = find(render(), node => node.type === "button" && node.props.type === "button")
  approve.props.onClick()
  assert.equal(changes.at(-1), true)
  textarea().props.onChange({ target: { value: "" } })
  assert.equal(changes.at(-1), true)
  assert.equal(find(render(), node => node.type === "button" && find(node, child => child.props.children === "Gộp trùng")), undefined)
  assert.equal(find(render(), node => node.props.id === "moderation-merge-target"), undefined)
  for (const [label, action, code] of [["Chấp thuận", "APPROVE", "OTHER_APPROVE"], ["Từ chối", "REJECT", "OTHER_REJECT"]]) {
    const button = find(render(), node => node.type === "button" && find(node, child => child.props.children === label))
    button.props.onClick()
    assert.equal(find(render(), node => node.props.id === "moderation-reason-code"), undefined)
    assert.equal(find(render(), node => typeof node.type === "function" && node.type.name === "IncidentPublicationFields"), undefined)
    assert.equal(find(render(), node => node.props.type === "submit").props.disabled, action === "REJECT")
    if (action === "APPROVE") {
      const previousCount = submissions.length
      await find(render(), node => node.type === "form").props.onSubmit({ preventDefault() {} })
      assert.equal(submissions.length, previousCount + 1)
      assert.equal(submissions.at(-1).decision, "APPROVE")
      assert.equal(submissions.at(-1).reason, "")
    }
    textarea().props.onChange({ target: { value: "Ghi chú" } })
    assert.equal(find(render(), node => node.props.type === "submit").props.disabled, true)
    const reason = "Đã đối chiếu minh chứng và ghi nhận căn cứ xử lý"
    textarea().props.onChange({ target: { value: `  ${reason}  ` } })
    assert.equal(find(render(), node => node.props.type === "submit").props.disabled, false)
    await find(render(), node => node.type === "form").props.onSubmit({ preventDefault() {} })
    assert.equal(submissions.at(-1).decision, action)
    assert.equal(submissions.at(-1).reasonCode, code)
    assert.equal(submissions.at(-1).reason, reason)
    assert.equal(Object.hasOwn(submissions.at(-1), "impersonatedPartnerId"), false)
    assert.equal(Object.hasOwn(submissions.at(-1), "targetReportId"), false)
    textarea().props.onChange({ target: { value: "" } })
  }
})

test("opening a pending report persists IN_REVIEW without a session token", async () => {
  let calls = 0
  const client = load(serviceFile, { post: async url => {
    calls++
    assert.equal(url, "/moderator/reports/41/review")
    return { data: { isSuccess: true, data: { rawId: 41, status: "IN_REVIEW", canReview: true } } }
  } })
  assert.equal((await client.startModeratorReportReview(41)).status, "In Review")
  assert.equal(calls, 1)
})
