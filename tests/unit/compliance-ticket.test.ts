import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/tickets/route";
import { catalog } from "@/data/catalog";
import { complianceProductOptions, type ComplianceProductOption } from "@/data/compliance";
import { notifyTicketCreated } from "@/lib/ticket-notification";
import { saveTicket, type TicketRecord } from "@/lib/ticket-store";

// Exercise the actual form parser, ticket validator, reservation and JSON storage
// code. Only the external services are replaced by local test doubles.
const store = vi.hoisted(() => ({
  objects: new Map<string, string>(), mode: "",
  evidenceReads: [] as { key: string; options: unknown }[],
}));
vi.mock("@/lib/ticket-notification", () => ({ notifyTicketCreated: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@vercel/blob", () => ({
  async put(key: string, body: string | File, options: { allowOverwrite?: boolean }) {
    const record = key.startsWith("tickets/records/");
    if (record && store.mode === "collision") {
      // Another submission won the same public ID, even with identical form fields.
      const previous: TicketRecord = JSON.parse(String(body));
      delete previous.writeId;
      previous.status = "reviewing";
      store.objects.set(key, JSON.stringify(previous));
    }
    if (store.objects.has(key) && !options.allowOverwrite) throw new Error("already reserved");
    if (record && store.mode === "reject") throw new Error("write failed");
    if (record && store.mode === "missing") return;
    store.objects.set(key, typeof body === "string" ? body : await body.text());
    if (record && store.mode === "lost-ack") throw new Error("response lost");
  },
  async get(key: string, options: unknown) {
    const record = key.startsWith("tickets/records/");
    if (record && store.mode === "unreadable") throw new Error("read failed");
    const body = store.objects.get(key);
    if (key.startsWith("tickets/evidence/")) {
      store.evidenceReads.push({ key, options });
      if (store.mode === "denied") throw new Error("read denied");
      if (body === undefined || store.mode === "absent") return null;
      const content = store.mode === "long" ? body + "!" : store.mode === "short" ? body.slice(1) : body;
      return {
        statusCode: 200,
        stream: new Response(content).body,
        blob: {
          pathname: store.mode === "other-path" ? "unrelated" : key,
          contentType: store.mode === "wrong-type" ? "image/png" : "image/jpeg",
          size: store.mode === "wrong-size" ? body.length + 1 : body.length,
        },
      };
    }
    if (body === undefined) return null;
    const stream = record && store.mode === "mismatch"
      ? JSON.stringify({ ...JSON.parse(body), batchCode: "OTHER-BATCH" })
      : body;
    return { statusCode: 200, stream };
  },
  async del(keys: string[]) {
    for (const key of keys) store.objects.delete(key);
  },
}));

const entries = (type: string) => [...store.objects.entries()].filter(([key]) => key.startsWith("tickets/" + type + "/"));
const selection = (product: ComplianceProductOption) => ({
  productKey: product.key, productName: product.productName, variant: product.variantLabel,
});
const support = { kind: "package-damage", productKey: "", productName: catalog[0].name, variant: "5 磅", batchCode: "", documentTypes: "" };

async function submit(overrides: Record<string, string> = {}, edit?: (form: FormData) => void) {
  const body = new FormData();
  for (const [name, value] of Object.entries({
    kind: "compliance-document", ...selection(complianceProductOptions[0]), orderNumber: "OFFLINE-12345",
    orderDate: "2000-01-01", batchCode: "lot-12345", documentTypes: "customs-declaration",
    description: "申请核验并回传所选商品与 Batch 对应的合规资料。",
    contactMethod: "email", contactValue: "fixture@example.invalid", consent: "on",
    submissionId: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "cf-turnstile-response": "fixture", ...overrides,
  })) body.set(name, value);
  edit?.(body);
  const response = await POST(new Request("http://127.0.0.1/api/tickets", { method: "POST", body }));
  return { status: response.status, body: await response.json() };
}

const attach = (text: string) => (body: FormData) =>
  body.append("evidence", new File([text], "batch-bottom.jpg", { type: "image/jpeg" }));

async function legacySupport() {
  const first = await submit(support, attach("local-A"));
  expect(first.status).toBe(201);
  const [recordPath, recordBody] = entries("records")[0];
  const [markerPath, markerBody] = entries("submissions")[0];
  const record: TicketRecord = JSON.parse(recordBody);
  const marker = JSON.parse(markerBody);
  expect(marker.writeId).toBeTruthy();
  expect(record.writeId).toBe(marker.writeId);
  expect(first.body).toEqual({ ticketId: record.id });
  // Reproduce only the original stored format in this in-memory fixture.
  delete record.writeId;
  delete record.evidence[0].sha256;
  delete marker.writeId;
  store.objects.set(recordPath, JSON.stringify(record));
  store.objects.set(markerPath, JSON.stringify(marker));
  return { recordPath, record };
}

describe("合规资料申请提交与保存回读", () => {
  beforeEach(() => {
    store.objects.clear();
    store.evidenceReads.length = 0;
    store.mode = "";
    vi.clearAllMocks();
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "fixture");
    vi.stubEnv("TICKET_HASH_SALT", "fixture");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "fixture");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ success: true })));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("保持既有 51 个独立合规条码，特别区分国产分离和两种跨境肌酸", () => {
    expect(complianceProductOptions).toHaveLength(51);
    expect(new Set(complianceProductOptions.map((product) => product.key)).size).toBe(51);
    for (const [sku, id, variant] of [
      ["6974913170287", "on-domestic-gold-standard-isolate", "1.8 千克－巧克力味"],
      ["6974913170294", "on-domestic-gold-standard-isolate", "800 克－巧克力味"],
      ["748927023848", "on-micronized-creatine", "300 克－无味"],
      ["748927069808", "on-flavored-creatine", "360 克－蓝莓柠檬味"],
    ]) {
      expect(complianceProductOptions.find((product) => product.key === "sku:" + sku))
        .toMatchObject({ productId: id, variantLabel: variant });
    }
  });

  it.each(complianceProductOptions)("按 $skuCode 原名和规格保存，重试只回原编号", async (product) => {
    const fields = selection(product);
    const first = await submit(fields, (body) => body.append("documentTypes", "quality-report"));
    expect(first.status).toBe(201);
    expect(first.body.ticketId).toMatch(/^SPNC-\d{8}-[A-F0-9]{6}$/);
    const stored: TicketRecord = JSON.parse(entries("records")[0][1]);
    expect(stored).toMatchObject({
      id: first.body.ticketId, kind: "compliance-document", productKey: "sku:" + product.skuCode,
      productName: product.productName, variant: [product.size, product.flavor].join("－"),
      batchCode: "LOT-12345", documentTypes: "customs-declaration,quality-report",
    });
    const retry = await submit({ ...fields, documentTypes: "quality-report" }, (body) => body.append("documentTypes", "customs-declaration"));
    expect(retry).toEqual({ status: 200, body: { ticketId: first.body.ticketId, duplicate: true } });
    expect(entries("records")).toHaveLength(1);
    expect(entries("submissions")).toHaveLength(1);
    expect(entries("audit")).toHaveLength(1);
    expect(notifyTicketCreated).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["productKey", ""], ["productKey", "sku:000000000000"], ["productKey", complianceProductOptions[1].key],
    ["productKey", complianceProductOptions[0].key + " "], ["productName", catalog[0].name],
    ["productName", complianceProductOptions[0].productName.replace(" ", "  ")],
    ["variant", complianceProductOptions[1].variantLabel], ["variant", complianceProductOptions[0].variantLabel + " "],
    ["orderNumber", "1".repeat(49)], ["orderDate", "2000-01-01extra"],
    ["batchCode", "-----"], ["batchCode", "A".repeat(49)], ["documentTypes", ""],
    ["documentTypes", "unknown"], ["documentTypes", "quality-report,unknown"], ["consent", ""],
    ["cf-turnstile-response", ""],
  ])("拒绝无效或错配的 %s %s，且不留预留", async (key, value) => {
    const result = await submit({ [key]: value });
    expect(result.status).toBe(400);
    expect(result.body).not.toHaveProperty("ticketId");
    expect(store.objects.size).toBe(0);
  });

  it.each(["productKey", "productName", "kind", "variant", "submissionId", "documentTypes"])("拒绝重复 %s", async (field) => {
    const result = await submit({}, (body) => body.append(field, String(body.get(field))));
    expect(result.status).toBe(400);
    expect(result.body).not.toHaveProperty("ticketId");
    expect(store.objects.size).toBe(0);
  });

  it("同标识换商品、订单、批次、资料类型、联系方式或表单时不能返回旧回执", async () => {
    expect((await submit()).status).toBe(201);
    const changes: Record<string, string>[] = [
      selection(complianceProductOptions[1]), { orderNumber: "OFFLINE-98765" }, { orderDate: "2000-01-02" },
      { batchCode: "LOT-99999" }, { documentTypes: "quality-report" }, { contactValue: "other@example.invalid" }, support,
    ];
    for (const change of changes) {
      const result = await submit(change);
      expect(result.status).toBe(409);
      expect(result.body).not.toHaveProperty("ticketId");
    }
    expect(entries("records")).toHaveLength(1);
    expect(notifyTicketCreated).toHaveBeenCalledTimes(1);
  });

  it("原售后可完整重试，合规申请和更改订单不能套用它的编号", async () => {
    const first = await submit(support);
    expect(first.status).toBe(201);
    expect(await submit(support)).toEqual({ status: 200, body: { ticketId: first.body.ticketId, duplicate: true } });
    for (const result of [await submit(), await submit({ ...support, orderNumber: "OFFLINE-00000" })]) {
      expect(result.status).toBe(409);
      expect(result.body).not.toHaveProperty("ticketId");
    }
    expect(entries("records")).toHaveLength(1);
  });

  it("同名等长但图片内容不同，不能套用原回执", async () => {
    const first = await submit({}, attach("local-A"));
    expect(first.status).toBe(201);
    expect((await submit({}, attach("local-A"))).status).toBe(200);
    const other = await submit({}, attach("local-B"));
    expect(other.status).toBe(409);
    expect(other.body).not.toHaveProperty("ticketId");
    expect(entries("evidence")).toHaveLength(1);
    expect(entries("records")).toHaveLength(1);
    expect(store.evidenceReads).toHaveLength(0);
  });

  it("旧售后同图只读确认回原号，换成同名等长的图片不回号，不改历史", async () => {
    const { record } = await legacySupport();
    const original = [...store.objects];
    const retry = await submit(support, attach("local-A"));
    expect(retry).toEqual({ status: 200, body: { ticketId: record.id, duplicate: true } });
    expect(store.evidenceReads).toEqual([{
      key: record.evidence[0].pathname, options: { access: "private", useCache: false },
    }]);
    const changed = await submit(support, attach("local-B"));
    expect(changed.status).toBe(409);
    expect(changed.body).not.toHaveProperty("ticketId");
    expect([...store.objects]).toEqual(original);
    expect(notifyTicketCreated).toHaveBeenCalledTimes(1);
  });

  it.each(["denied", "absent", "wrong-type", "wrong-size", "other-path", "long", "short"])("旧图 %s 时不发回执", async (mode) => {
    await legacySupport();
    const original = [...store.objects];
    store.mode = mode;
    const retry = await submit(support, attach("local-A"));
    expect(retry.status).toBe(mode === "denied" ? 503 : 409);
    expect(retry.body).not.toHaveProperty("ticketId");
    expect([...store.objects]).toEqual(original);
  });

  it("旧图仅在完整工单、原路径、规格和类型全部一致时才允许读取", async () => {
    const { record, recordPath } = await legacySupport();
    const file = record.evidence[0];
    for (const change of [
      { orderNumber: "OTHER-ORDER" }, { contactValue: "other@example.invalid" }, { status: undefined },
      ...[
        { pathname: file.pathname.replace(record.id, "SPNC-20000101-AAAAAA") },
        { pathname: file.pathname.replace(".jpg", ".png") }, { pathname: file.pathname + "/../other.jpg" },
        { pathname: "https://example.invalid/path.jpg" }, { size: file.size + 1 }, { contentType: "image/png" },
        { originalName: "different.jpg" }, { sha256: "" },
      ].map((fields) => ({ evidence: [{ ...file, ...fields }] })),
    ]) {
      store.objects.set(recordPath, JSON.stringify({ ...record, ...change }));
      const retry = await submit(support, attach("local-A"));
      expect(retry.status).toBe(409);
      expect(retry.body).not.toHaveProperty("ticketId");
    }
    store.objects.set(recordPath, JSON.stringify({ ...record, evidence: [file, { ...file, pathname: "../other.jpg" }] }));
    const invalidSecond = await submit(support, (body) => {
      attach("local-A")(body);
      attach("local-A")(body);
    });
    expect(invalidSecond.status).toBe(409);
    expect(invalidSecond.body).not.toHaveProperty("ticketId");
    expect(store.evidenceReads).toHaveLength(0);
  });

  it("预留与工单的内部写入标识不一致时，同内容也不能回号", async () => {
    const first = await submit(support);
    expect(first.status).toBe(201);
    const [key, raw] = entries("submissions")[0];
    store.objects.set(key, JSON.stringify({ ...JSON.parse(raw), writeId: crypto.randomUUID() }));
    const retry = await submit(support);
    expect(retry.status).toBe(409);
    expect(retry.body).not.toHaveProperty("ticketId");
    expect(retry.body).not.toHaveProperty("writeId");
    expect(entries("records")).toHaveLength(1);
  });

  it("首次写入重号时保护旧单且不发回执，清理本次预留后可重试，后台更新仍可保存", async () => {
    store.mode = "collision";
    const collision = await submit(support);
    expect(collision.status).toBe(409);
    expect(collision.body).not.toHaveProperty("ticketId");
    expect(entries("submissions")).toHaveLength(0);
    expect(entries("audit")).toHaveLength(0);
    expect(notifyTicketCreated).not.toHaveBeenCalled();
    const [path, body] = entries("records")[0];
    const previous: TicketRecord = JSON.parse(body);
    expect(previous.status).toBe("reviewing");
    expect(previous.writeId).toBeUndefined();
    store.mode = "";
    expect((await submit(support)).status).toBe(201);
    expect(entries("records")).toHaveLength(2);
    expect(store.objects.get(path)).toBe(body);
    await saveTicket({ ...previous, status: "resolved" });
    expect(JSON.parse(store.objects.get(path)!)).toMatchObject({ id: previous.id, status: "resolved" });
  });

  it("明确未保存时清理预留，可用原标识重试", async () => {
    store.mode = "reject";
    const failed = await submit();
    expect(failed.status).toBe(500);
    expect(failed.body).not.toHaveProperty("ticketId");
    expect(store.objects.size).toBe(0);
    store.mode = "";
    expect((await submit()).status).toBe(201);
  });

  it.each(["missing", "unreadable", "mismatch"])("保存回读 %s 时不回成功，也不删除未决预留", async (mode) => {
    store.mode = mode;
    const result = await submit();
    expect(result.status).toBe(503);
    expect(result.body).not.toHaveProperty("ticketId");
    expect(entries("submissions")).toHaveLength(1);
    expect(entries("audit")).toHaveLength(0);
    expect(notifyTicketCreated).not.toHaveBeenCalled();
    store.mode = "";
    const retry = await submit();
    expect(retry.status).toBe(mode === "missing" ? 409 : 200);
    if (mode === "missing") expect(retry.body).not.toHaveProperty("ticketId");
  });

  it("写入应答丢失但已查回同一工单时可确认成功", async () => {
    store.mode = "lost-ack";
    expect((await submit()).status).toBe(201);
    expect((await submit()).status).toBe(200);
    expect(entries("records")).toHaveLength(1);
  });
});
