import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/tickets/route";
import { catalog } from "@/data/catalog";
import { getTicket, reservePrivateMarker, saveTicket } from "@/lib/ticket-store";

vi.mock("@/lib/ticket-notification", () => ({ notifyTicketCreated: vi.fn() }));
vi.mock("@/lib/ticket-store", () => ({
  getTicket: vi.fn(),
  reservePrivateMarker: vi.fn(),
  saveTicket: vi.fn(),
  removePrivateBlobs: vi.fn().mockResolvedValue(undefined),
  writeAuditEvent: vi.fn().mockResolvedValue(undefined),
}));

const existingId = "SPNC-20000101-AAAAAA";

function submit() {
  const body = new FormData();
  for (const [field, value] of Object.entries({
    kind: "package-damage",
    orderNumber: "QA-synthetic",
    orderDate: "2000-01-01",
    productName: catalog[0].name,
    description: "这是本机回归测试，只使用虚构工单。",
    contactMethod: "email",
    contactValue: "fixture@example.invalid",
    consent: "on",
    submissionId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    "cf-turnstile-response": "local-test",
  })) body.set(field, value);
  return POST(new Request("http://127.0.0.1/api/tickets", { method: "POST", body }));
}

describe("工单回执", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "fixture");
    vi.stubEnv("TICKET_HASH_SALT", "fixture");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "fixture");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ success: true })));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("已有预留且尚未保存时不给工单号", async () => {
    vi.mocked(reservePrivateMarker).mockResolvedValue({ created: false, existing: { ticketId: existingId } });
    vi.mocked(getTicket).mockResolvedValue(null);
    const response = await submit();
    expect(response.status).toBe(409);
    expect(await response.json()).not.toHaveProperty("ticketId");
    expect(saveTicket).not.toHaveBeenCalled();
  });

  it("仅查到编号、没有完整提交内容时不给成功回执", async () => {
    vi.mocked(reservePrivateMarker).mockResolvedValue({ created: false, existing: { ticketId: existingId } });
    vi.mocked(getTicket).mockResolvedValue({ id: existingId } as Awaited<ReturnType<typeof getTicket>>);
    const response = await submit();
    expect(response.status).toBe(409);
    expect(await response.json()).not.toHaveProperty("ticketId");
    expect(saveTicket).not.toHaveBeenCalled();
  });

  it("已有实存的同一普通工单时返回原编号，不再写入", async () => {
    vi.mocked(reservePrivateMarker).mockResolvedValue({ created: false, existing: { ticketId: existingId } });
    vi.mocked(getTicket).mockResolvedValue({
      id: existingId, kind: "package-damage", status: "reviewing",
      orderNumber: "QA-synthetic", orderDate: "2000-01-01", productName: catalog[0].name,
      variant: "", campaignCode: "", description: "这是本机回归测试，只使用虚构工单。",
      contactMethod: "email", contactValue: "fixture@example.invalid", evidence: [], internalNotes: [],
      createdAt: "2000-01-01T00:00:00.000Z", updatedAt: "2000-01-02T00:00:00.000Z", requestHash: "fixture",
    });
    const response = await submit();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ticketId: existingId, duplicate: true });
    expect(saveTicket).not.toHaveBeenCalled();
  });

  it("写入报错且读不到工单状态时不确认收件", async () => {
    vi.mocked(reservePrivateMarker).mockResolvedValue({ created: true });
    vi.mocked(saveTicket).mockRejectedValue(new Error("mock write error"));
    vi.mocked(getTicket).mockRejectedValue(new Error("mock read error"));
    const response = await submit();
    expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty("ticketId");
  });
});
