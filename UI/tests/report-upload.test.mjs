import assert from "node:assert/strict"
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import vm from "node:vm"
import test from "node:test"
import axios from "axios"
import ts from "typescript"

const root = fileURLToPath(new URL("../", import.meta.url))
const require = createRequire(import.meta.url)

function loadTypeScript(relativePath, mocks = {}) {
  const filename = path.join(root, relativePath)
  const loaded = { exports: {} }
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText
  vm.compileFunction(source, ["require", "module", "exports"], { filename })(
    (id) => {
      if (Object.hasOwn(mocks, id)) return mocks[id]
      if (id.startsWith("@/"))
        return loadTypeScript(`src/${id.slice(2)}.ts`, mocks)
      return require(id)
    },
    loaded,
    loaded.exports
  )
  return loaded.exports
}

const upload = loadTypeScript("src/features/report/utils/report-upload.ts")
const { evidenceMasksOverlap, findEvidenceSuggestions, normalizeEvidencePhone, suggestEvidenceMasks } = loadTypeScript("src/features/report/utils/evidence-ocr.ts")
const { disputeUploadFiles } = loadTypeScript("src/features/dispute/utils/dispute-evidence.ts")

test("OCR masks cover the number and email without covering surrounding words", () => {
  const words = (texts, y) => texts.map((text, index) => ({
    text,
    bbox: { x0: index * 25, y0: y, x1: index * 25 + 20, y1: y + 12 },
  }))
  assert.deepEqual(findEvidenceSuggestions([
    words(["OTP:", "135790"], 1),
    words(["123456", "là", "mã", "OTP"], 20),
    words(["Email", "user@example.test", "để", "liên hệ"], 38),
    words(["SĐT", "090", "123", "4567"], 56),
  ], 100, 70), [
    { text: "135790", mask: { x: 22, y: 0, width: 26, height: 16 } },
    { text: "123456", mask: { x: 0, y: 17, width: 23, height: 18 } },
    { text: "user@example.test", mask: { x: 22, y: 35, width: 26, height: 18 } },
    { text: "090 123 4567", mask: { x: 22, y: 53, width: 76, height: 17 } },
  ])
})

test("OCR keeps the phone leading zero when it is read as O", () => {
  const suggestions = findEvidenceSuggestions([
    [
      { text: "O", bbox: { x0: 10, y0: 8, x1: 17, y1: 20 } },
      { text: "912345678", bbox: { x0: 18, y0: 8, x1: 70, y1: 20 } },
    ],
    [{ text: "912345678", bbox: { x0: 10, y0: 30, x1: 65, y1: 42 } }],
  ], 100, 70)

  assert.deepEqual(suggestions, [
    { text: "0 912345678", mask: { x: 7, y: 5, width: 66, height: 18 } },
    { text: "912345678", mask: { x: 7, y: 27, width: 61, height: 18 } },
  ])
})

test("OCR does not flag short numbers without context", () => {
  assert.deepEqual(findEvidenceSuggestions([
    [{ text: "1234", bbox: { x0: 0, y0: 0, x1: 20, y1: 10 } }],
  ], 100, 70), [])
})

test("dispute OCR keeps equivalent subscriber numbers and suggests masking unrelated data", () => {
  const row = (texts, y) => texts.map((text, index) => ({
    text,
    bbox: { x0: index * 32, y0: y, x1: index * 32 + 25, y1: y + 12 },
  }))
  const words = [
    row(["SĐT", "+84", "90", "123-4567"], 3),
    row(["SĐT", "090.123.4567"], 25),
    row(["Email", "demo@example.test"], 48),
    row(["OTP:", "135790"], 70),
    row(["Liên hệ", "0912345678"], 92),
    row(["SĐT", "84901234567"], 115),
    row(["SĐT", "0084901234567"], 138),
  ]
  for (const number of ["0901234567", "+84 90 123 4567", "0084901234567", "84901234567"]) {
    assert.equal(normalizeEvidencePhone(number), "0901234567")
    const matches = findEvidenceSuggestions(words, 170, 160, number)
    const kept = matches.filter(({ keep }) => keep)
    assert.deepEqual(kept.map(({ text }) => text), ["+84 90 123-4567", "090.123.4567", "84901234567", "0084901234567"])
    assert.deepEqual(matches.filter(({ keep }) => !keep).map(({ text }) => text), [
      "demo@example.test", "135790", "0912345678",
    ])
    assert.ok(evidenceMasksOverlap(kept[0].mask, { x: 55, y: 5, width: 55, height: 12 }))
  }
  assert.equal(normalizeEvidencePhone("842812345678"), "02812345678")
  assert.equal(normalizeEvidencePhone("8412345678"), "8412345678")
  assert.equal(normalizeEvidencePhone("8412345678901"), "8412345678901")
})

test("a dispute image can be masked and undone using the keyboard", () => {
  const state = [{ naturalWidth: 100, naturalHeight: 100 }]
  let hook = 0
  const { EvidenceImageEditor } = loadTypeScript("src/components/features/report/evidence-image-editor.tsx", {
    react: {
      useEffect() {},
      useId: () => "test-label",
      useRef: current => ({ current }),
      useState(initial) {
        const index = hook++
        if (!(index in state)) state[index] = initial
        return [state[index], value => {
          state[index] = typeof value === "function" ? value(state[index]) : value
        }]
      },
    },
    "@phosphor-icons/react": new Proxy({}, { get: () => () => null }),
  })

  function find(node, predicate) {
    if (Array.isArray(node)) return node.map(child => find(child, predicate)).find(Boolean)
    if (!node?.props) return undefined
    return predicate(node) ? node : find(node.props.children, predicate)
  }

  function editor() {
    hook = 0
    return EvidenceImageEditor({ disputeEvidence: { protectedPhone: "" }, fileName: "proof.png", saveLabel: "Lưu ảnh đã che" })
  }

  function press(key) {
    const canvas = find(editor(), node => node.type === "canvas")
    let prevented = false
    let stopped = false
    canvas.props.onKeyDown({ key, currentTarget: { width: 100, height: 100 },
      preventDefault: () => { prevented = true }, stopPropagation: () => { stopped = true } })
    return { prevented, stopped }
  }

  const save = () => find(editor(), node => node.type === "button" &&
    Array.isArray(node.props.children) && node.props.children.includes("Lưu ảnh đã che"))
  assert.equal(save().props.disabled, true)
  press("Enter")
  assert.equal(press("Escape").stopped, true)
  assert.equal(save().props.disabled, true)
  assert.equal(press("Tab").prevented, false)
  press("Enter")
  press("ArrowRight")
  press("ArrowDown")
  assert.equal(press(" ").prevented, true)
  assert.equal(save().props.disabled, false)
  const undo = find(editor(), node => node.props["aria-keyshortcuts"] === "Control+Z")
  undo.props.onClick()
  assert.equal(save().props.disabled, true)

  const canvas = find(editor(), node => node.type === "canvas")
  const currentTarget = { width: 100, height: 100, focus() {}, setPointerCapture() {},
    getBoundingClientRect: () => ({ width: 100, height: 100, left: 0, top: 0 }) }
  canvas.props.onPointerDown({ button: 0, pointerId: 1, currentTarget, clientX: 10, clientY: 10 })
  canvas.props.onPointerUp({ pointerId: 1, currentTarget, clientX: 30, clientY: 30 })
  assert.equal(save().props.disabled, false)
})

test("dispute submission uses only saved redactions in the original attachment order", () => {
  const original = new File(["original"], "photo.png", { type: "image/png" })
  const redacted = new File(["redacted"], "photo.png", { type: "image/png" })
  const originalPdf = new File(["pdf"], "proof.pdf", { type: "application/pdf" })
  const target = normalizeEvidencePhone("+84 90 123 4567")
  const pending = [{ file: original, description: "Xác minh thuê bao" }, { file: originalPdf }]
  assert.equal(disputeUploadFiles(pending, target), null)

  const reviewed = [{ ...pending[0], redaction: { file: redacted, protectedPhone: target } }, pending[1]]
  const files = disputeUploadFiles(reviewed, normalizeEvidencePhone("090.123.4567"))
  assert.equal(files[0], redacted)
  assert.equal(files[1], originalPdf)
  assert.equal(disputeUploadFiles(reviewed, "0912345678"), null)
  assert.equal(disputeUploadFiles(reviewed, ""), null)
})

test("OCR uses OTP context from the adjacent line and masks only the code", () => {
  assert.deepEqual(findEvidenceSuggestions([
    [{ text: "OTP:", bbox: { x0: 20, y0: 0, x1: 45, y1: 10 } }],
    [{ text: "123456", bbox: { x0: 0, y0: 20, x1: 40, y1: 30 } }],
  ], 100, 70), [{ text: "123456", mask: { x: 0, y: 17, width: 43, height: 16 } }])
})

test("OCR abort terminates the worker even while language data is loading", async () => {
  const originalWorker = globalThis.Worker
  const originalWindow = globalThis.window
  const controller = new AbortController()
  let terminated = false
  globalThis.window = { location: { origin: "http://localhost" } }
  globalThis.Worker = class {
    postMessage({ action, jobId }) {
      queueMicrotask(() => {
        if (action === "load") this.onmessage({ data: { jobId, status: "resolve" } })
        if (action === "loadLanguage") controller.abort()
      })
    }
    terminate() {
      terminated = true
    }
  }

  try {
    await assert.rejects(suggestEvidenceMasks({
      toBlob: callback => callback(new Blob(["demo"], { type: "image/png" })),
    }, controller.signal), { name: "AbortError" })
    assert.equal(terminated, true)
  } finally {
    globalThis.Worker = originalWorker
    globalThis.window = originalWindow
  }
})

const image = () =>
  new File(
    [
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP1sAAAAASUVORK5CYII=",
        "base64"
      ),
    ],
    "ảnh-minh-chứng.png",
    { type: "image/png" }
  )
const pdf = () =>
  new File(["%PDF-1.4\nEvidence fixture\n%%EOF"], "bien-lai.pdf", {
    type: "application/pdf",
  })
const payload = (attachments = [image()]) => ({
  threatType: "PHONE",
  targetIdentifier: " 0912345678 ",
  category: "Mạo danh ngân hàng",
  regionCode: "01",
  description: " Gửi SMS yêu cầu cung cấp mã OTP. ",
  isConfirmed: true,
  attachments,
})
const success = {
  isSuccess: true,
  message: "Đã lưu báo cáo",
  data: {
    categoryName: "Giả danh cơ quan chức năng",
    id: 42,
    reportCode: "#RPT-0042",
    evidenceCount: 2,
    rewardPoints: 50,
  },
}

function createHarness(reply = success) {
  const requests = []
  const service = loadTypeScript(
    "src/features/report/services/report.service.ts",
    {
      "@/lib/api/instance": {
        authorizeApi: {
          async post(url, body, config) {
            requests.push({ url, body, config })
            if (reply instanceof Error) throw reply
            return { data: reply }
          },
          async get(url) {
            requests.push({ url })
            return { data: reply }
          },
        },
      },
    }
  )
  return { ...service, requests }
}

test("accept PNG, JPEG and PDF, including uppercase extensions and missing MIME metadata", () => {
  assert.equal(
    upload.validateReportFiles([
      image(),
      pdf(),
      new File(["jpeg"], "receipt.JPG", { type: "image/jpeg" }),
      new File(["data"], "receipt.pdf"),
    ]),
    null
  )
})

test("reject unsupported files and misleading extensions", () => {
  for (const file of [
    new File(["<svg/>"], "image.svg", { type: "image/svg+xml" }),
    new File(["script"], "image.png.exe"),
    new File(["pdf"], "image.png", { type: "application/pdf" }),
  ])
    assert.match(upload.validateReportFiles([file]), /không được hỗ trợ/)
})

test("reject empty files", () => {
  assert.match(
    upload.validateReportFiles([
      new File([], "empty.pdf", { type: "application/pdf" }),
    ]),
    /đang trống/
  )
})

test("accept a 5 MB file and reject larger files", () => {
  const size = 5 * 1024 * 1024
  assert.equal(upload.MAX_REPORT_FILE_BYTES, size)
  assert.equal(
    upload.validateReportFiles([
      new File([new Uint8Array(size)], "ok.pdf", { type: "application/pdf" }),
    ]),
    null
  )
  assert.match(
    upload.validateReportFiles([
      new File([new Uint8Array(size + 1)], "large.pdf", {
        type: "application/pdf",
      }),
    ]),
    /vượt quá 5 MB/
  )
})

test("require evidence and enforce the five-file limit", () => {
  assert.match(upload.validateReportFiles([]), /ít nhất một tệp minh chứng/)
  assert.equal(
    upload.validateReportFiles(Array.from({ length: 5 }, image)),
    null
  )
  assert.match(
    upload.validateReportFiles(Array.from({ length: 6 }, image)),
    /tối đa 5 tệp/
  )
})

test("send JSON metadata and original file bytes in separate multipart parts", async () => {
  const files = [image(), pdf()]
  const h = createHarness()
  const result = await h.submitScamReport(payload(files))
  const { url, body, config } = h.requests[0]
  assert.equal(url, "/reports")
  assert.ok(body instanceof FormData)
  const request = body.get("request")
  assert.equal(request.type, "application/json")
  assert.deepEqual(JSON.parse(await request.text()), {
    threatType: "PHONE",
    targetIdentifier: "0912345678",
    category: "Mạo danh ngân hàng",
  regionCode: "01",
    description: "Gửi SMS yêu cầu cung cấp mã OTP.",
    isConfirmed: true,
  })
  const sent = body.getAll("files")
  assert.equal(sent.length, 2)
  for (let i = 0; i < sent.length; i++) {
    assert.equal(sent[i].name, files[i].name)
    assert.equal(sent[i].type, files[i].type)
    assert.deepEqual(await sent[i].arrayBuffer(), await files[i].arrayBuffer())
  }
  assert.equal(config.headers["Content-Type"], undefined)
  assert.equal(config.timeout, 120_000)
  assert.equal(result.reportId, "#RPT-0042")
  assert.equal(result.evidenceCount, 2)
})

test("a report without evidence is rejected before contacting the backend", async () => {
  const h = createHarness()
  await assert.rejects(
    h.submitScamReport(payload([])),
    /ít nhất một tệp minh chứng/
  )
  assert.equal(h.requests.length, 0)
})

test("invalid attachments stop before contacting the backend", async () => {
  const h = createHarness()
  await assert.rejects(
    h.submitScamReport(payload([new File(["exe"], "malware.exe")])),
    /không được hỗ trợ/
  )
  assert.equal(h.requests.length, 0)
})

test("unsuccessful and malformed responses never report a successful submission", async () => {
  for (const reply of [
    { isSuccess: false, message: "Không thể lưu báo cáo" },
    { isSuccess: true, data: {} },
  ]) {
    const h = createHarness(reply)
    await assert.rejects(h.submitScamReport(payload([image()])))
  }
})

test("translate upload, authentication and storage failures into Vietnamese", async () => {
  for (const [status, expected] of [
    [413, /Dung lượng/],
    [401, /đăng nhập/],
    [503, /Máy chủ/],
  ]) {
    const error = Object.assign(new Error("Request failed"), {
      isAxiosError: true,
      response: { status, data: {} },
    })
    const h = createHarness(error)
    await assert.rejects(h.submitScamReport(payload([image()])), expected)
  }
})

test("display the backend self-report error without replacing it with a generic message", async () => {
  const message = "Không thể tự báo cáo chính mình."
  const error = Object.assign(
    new Error("Request failed with status code 400"),
    {
      isAxiosError: true,
      response: { status: 400, data: { isSuccess: false, message } },
    }
  )
  const h = createHarness(error)
  await assert.rejects(h.submitScamReport(payload([image()])), { message })
})

test("timeouts and network failures explain checking existing reports before retrying", async () => {
  for (const code of ["ECONNABORTED", "ERR_NETWORK"]) {
    const error = Object.assign(new Error("Request failed"), {
      isAxiosError: true,
      code,
    })
    const h = createHarness(error)
    await assert.rejects(
      h.submitScamReport(payload([image()])),
      /Báo cáo của tôi trước khi gửi lại/
    )
  }
})

test("surface progress safely and do not treat 100 percent upload as submission success", async () => {
  const h = createHarness()
  const progress = []
  await h.submitScamReport(payload([image()]), (value) => progress.push(value))
  const { onUploadProgress } = h.requests[0].config
  onUploadProgress({ loaded: 25, total: 100 })
  onUploadProgress({ loaded: 120, total: 100 })
  onUploadProgress({ loaded: 50 })
  assert.deepEqual(progress, [25, 100])
})

test("recent reports use the configured API prefix once and the backend success field", async () => {
  const h = createHarness({
    isSuccess: true,
    data: [
      {
        id: 42,
        targetIdentifier: "0912345678",
        evidenceCount: 2,
        status: "PENDING",
      },
    ],
  })
  const reports = await h.getMyReports()
  assert.equal(h.requests[0].url, "/reports/my-reports")
  assert.equal(reports[0].evidenceCount, 2)
})

test("actual Axios transport sends a valid multipart boundary, auth header and binary bytes", async (t) => {
  let received
  const server = http.createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    received = {
      url: request.url,
      headers: request.headers,
      body: Buffer.concat(chunks),
    }
    response.writeHead(201, { "Content-Type": "application/json" })
    response.end(JSON.stringify(success))
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  t.after(() => {
    server.closeAllConnections()
    return new Promise((resolve) => server.close(resolve))
  })
  const client = axios.create({
    baseURL: `http://127.0.0.1:${server.address().port}/api`,
    proxy: false,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer test-token",
    },
  })
  const service = loadTypeScript(
    "src/features/report/services/report.service.ts",
    {
      "@/lib/api/instance": { authorizeApi: client },
    }
  )
  const file = image()
  await service.submitScamReport(payload([file, pdf()]))
  assert.equal(received.url, "/api/reports")
  assert.equal(received.headers.authorization, "Bearer test-token")
  assert.match(
    received.headers["content-type"],
    /^multipart\/form-data; boundary=/
  )
  assert.ok(received.body.includes(Buffer.from('name="request"')))
  assert.ok(
    received.body.includes(Buffer.from("Content-Type: application/json"))
  )
  assert.ok(received.body.includes(Buffer.from('name="files"')))
  assert.ok(received.body.includes(Buffer.from(await file.arrayBuffer())))
  assert.ok(received.body.includes(Buffer.from("%PDF-1.4")))
})

test("report description accepts 2000 characters and rejects 2001 before upload", async () => {
  const accepted = createHarness()
  await accepted.submitScamReport({ ...payload(), description: "a".repeat(2000) })
  assert.equal(accepted.requests.length, 1)
  const rejected = createHarness()
  await assert.rejects(rejected.submitScamReport({ ...payload(), description: "x".repeat(2001) }), /2\.000 ký tự/)
  assert.equal(rejected.requests.length, 0)
})

test("submitted report exposes the friendly category name returned by the API", async () => {
  const h = createHarness()
  const result = await h.submitScamReport({ ...payload(), category: "GIA_DANH_CQCN" })
  assert.equal(result.categoryName, success.data.categoryName ?? "Chưa phân loại")
  assert.notEqual(result.categoryName, "GIA_DANH_CQCN")
})
