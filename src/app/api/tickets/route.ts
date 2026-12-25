import { createHash } from "node:crypto";
import { get, put } from "@vercel/blob";
import { NextResponse } from "next/server";
import { notifyTicketCreated } from "@/lib/ticket-notification";
import { anonymousRequestHash, createTicketId, markerHash } from "@/lib/ticket-server";
import {
  getTicket,
  removePrivateBlobs,
  reservePrivateMarker,
  saveTicket,
  writeAuditEvent,
  type TicketEvidence,
  type TicketRecord,
} from "@/lib/ticket-store";
import { complianceTicketKind, isTicketStatus, validateTicketInput, type ValidatedTicketInput } from "@/lib/tickets";

export const runtime = "nodejs";

const maxEvidenceFiles = 3;
const maxEvidenceSize = 1_050_000;
const allowedEvidenceTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const extensionByType: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const formString = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const ticketFields = [
  "kind", "orderNumber", "orderDate", "productKey", "productName", "variant", "campaignCode",
  "description", "contactMethod", "contactValue",
] as const;

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
type SubmittedFile = Omit<TicketEvidence, "pathname" | "sha256"> & { sha256: string };

function validEvidencePath(path: string, id: string, type: string) {
  const prefix = `tickets/evidence/${id}/`;
  const extension = `.${extensionByType[type]}`;
  return typeof path === "string" && path.startsWith(prefix) && path.endsWith(extension)
    && uuidV4.test(path.slice(prefix.length, -extension.length));
}

// Older support tickets have no digest. Read only the already matched record's
// private attachment, with an exact length bound, without rewriting the record.
async function matchesLegacyFile(saved: TicketEvidence, digest: string) {
  const result = await get(saved.pathname, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200) return false;
  const { blob, stream } = result;
  if (blob.pathname !== saved.pathname || blob.size !== saved.size || blob.contentType !== saved.contentType) {
    await stream.cancel();
    return false;
  }
  const hash = createHash("sha256");
  const reader = stream.getReader();
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return length === saved.size && hash.digest("hex") === digest;
      length += value.byteLength;
      if (!value.byteLength || length > saved.size || length > maxEvidenceSize) {
        await reader.cancel();
        return false;
      }
      hash.update(value);
    }
  } finally {
    reader.releaseLock();
  }
}

// Compare immutable fields only. A status change or a staff note is not a new request.
async function matchesSubmission(
  stored: TicketRecord | null,
  id: string,
  data: ValidatedTicketInput,
  files: SubmittedFile[],
  writeId: unknown,
) {
  const legacy = writeId === undefined && data.kind !== complianceTicketKind;
  if (!legacy && (typeof writeId !== "string" || !uuidV4.test(writeId))) return false;
  if (!stored || stored.id !== id || stored.writeId !== writeId
    || !isTicketStatus(stored.status) || typeof stored.requestHash !== "string" || !stored.requestHash || !Array.isArray(stored.internalNotes)
    || typeof stored.createdAt !== "string" || !Number.isFinite(Date.parse(stored.createdAt))
    || typeof stored.updatedAt !== "string" || !Number.isFinite(Date.parse(stored.updatedAt))
    || ticketFields.some((key) => stored[key] !== data[key])
    || (stored.batchCode ?? "") !== data.batchCode || (stored.documentTypes ?? "") !== data.documentTypes
    || !Array.isArray(stored.evidence) || stored.evidence.length !== files.length) return false;

  // Reject any bad path or metadata before reading even the first legacy file.
  const paths = new Set<string>();
  for (const [index, file] of files.entries()) {
    const saved = stored.evidence[index];
    if (!saved || !validEvidencePath(saved.pathname, id, file.contentType) || paths.has(saved.pathname)
      || saved.originalName !== file.originalName || saved.contentType !== file.contentType || saved.size !== file.size
      || (saved.sha256 !== file.sha256 && !(legacy && saved.sha256 === undefined))) return false;
    paths.add(saved.pathname);
  }
  for (const [index, saved] of stored.evidence.entries()) {
    if (saved.sha256 === undefined && !(await matchesLegacyFile(saved, files[index].sha256))) return false;
  }
  return true;
}

async function verifyTurnstile(token: string, remoteIp: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !token) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
    cache: "no-store",
  });
  if (!response.ok) return false;
  const result = await response.json() as { success?: boolean };
  return result.success === true;
}

export async function POST(request: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN || !process.env.TICKET_HASH_SALT || !process.env.TURNSTILE_SECRET_KEY) {
    return NextResponse.json({ error: "工单服务正在完成安全配置，请暂时通过淘宝订单联系售后。" }, { status: 503 });
  }

  const remoteIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "提交内容无法读取，请刷新后重试。" }, { status: 400 });
  }

  if (formString(form, "website")) return NextResponse.json({ error: "提交未通过安全检查。" }, { status: 400 });
  const turnstileValid = await verifyTurnstile(formString(form, "cf-turnstile-response"), remoteIp);
  if (!turnstileValid) return NextResponse.json({ error: "安全验证已失效，请刷新页面后重试。" }, { status: 400 });

  const singleFields = [...ticketFields, "batchCode", "submissionId", "consent"];
  const documents = form.getAll("documentTypes");
  if (singleFields.some((field) => form.getAll(field).length > 1 || form.get(field) instanceof File)
      || documents.some((value) => typeof value !== "string")) {
    return NextResponse.json({ error: "提交字段不正确，请核对表单后重试。" }, { status: 400 });
  }
  const validation = validateTicketInput({
    kind: formString(form, "kind"),
    orderNumber: formString(form, "orderNumber"),
    orderDate: formString(form, "orderDate"),
    productKey: formString(form, "productKey"),
    productName: formString(form, "productName"),
    variant: formString(form, "variant"),
    campaignCode: formString(form, "campaignCode"),
    batchCode: formString(form, "batchCode"),
    documentTypes: documents.join(","),
    description: formString(form, "description"),
    contactMethod: formString(form, "contactMethod"),
    contactValue: formString(form, "contactValue"),
    consent: formString(form, "consent") === "on",
  });
  if (!validation.data) return NextResponse.json({ error: validation.errors[0], errors: validation.errors }, { status: 400 });

  const submissionId = formString(form, "submissionId");
  if (!/^[a-f0-9-]{20,64}$/i.test(submissionId)) return NextResponse.json({ error: "提交标识无效，请刷新页面重试。" }, { status: 400 });

  const evidenceFiles = form.getAll("evidence").filter((value): value is File => value instanceof File && value.size > 0);
  if (evidenceFiles.length > maxEvidenceFiles) return NextResponse.json({ error: `最多上传 ${maxEvidenceFiles} 张图片。` }, { status: 400 });
  for (const file of evidenceFiles) {
    if (!allowedEvidenceTypes.has(file.type)) return NextResponse.json({ error: "证据图片只支持 JPG、PNG 或 WebP。" }, { status: 400 });
    if (file.size > maxEvidenceSize) return NextResponse.json({ error: "单张图片压缩后需小于 1 MB。" }, { status: 400 });
  }

  const ticketId = createTicketId();
  const submissionMarker = `tickets/submissions/${markerHash(`submission:${submissionId}`)}.json`;
  const cleanupPaths: string[] = [];
  const evidence: TicketEvidence[] = [];
  let saved = false;

  try {
    const files: SubmittedFile[] = [];
    for (const file of evidenceFiles) {
      files.push({
        originalName: file.name.replace(/[\\/]/g, "-").slice(0, 100),
        contentType: file.type,
        size: file.size,
        sha256: createHash("sha256").update(new Uint8Array(await file.arrayBuffer())).digest("hex"),
      });
    }
    const writeId = crypto.randomUUID();
    const marker = await reservePrivateMarker(submissionMarker, { ticketId, writeId, createdAt: new Date().toISOString() });
    if (!marker.created) {
      const existingTicketId = marker.existing?.ticketId;
      if (typeof existingTicketId === "string" && /^SPNC-\d{8}-[A-F0-9]{6}$/.test(existingTicketId)) {
        try {
          const existingTicket = await getTicket(existingTicketId);
          if (await matchesSubmission(existingTicket, existingTicketId, validation.data, files, marker.existing?.writeId)) {
            return NextResponse.json({ ticketId: existingTicketId, duplicate: true });
          }
          if (existingTicket) {
            return NextResponse.json({ error: "未能确认本次内容与原提交一致，请核对后重试。" }, { status: 409 });
          }
        } catch {
          return NextResponse.json({ error: "暂未确认这次提交已保存，请在当前页面稍后重试。" }, { status: 503 });
        }
      }
      return NextResponse.json({ error: "暂未确认这次提交已保存，请在当前页面稍后重试。" }, { status: 409 });
    }
    cleanupPaths.push(submissionMarker);

    if (validation.data.kind === "activity-benefit") {
      const claimMarker = `tickets/claims/${markerHash(`claim:${validation.data.orderNumber}:${validation.data.campaignCode.toLowerCase()}`)}.json`;
      const claim = await reservePrivateMarker(claimMarker, { ticketId, createdAt: new Date().toISOString() });
      if (!claim.created) {
        await removePrivateBlobs([submissionMarker]);
        return NextResponse.json({ error: "这个订单已经登记过相同活动权益，请勿重复提交。" }, { status: 409 });
      }
      cleanupPaths.push(claimMarker);
    }

    for (const [index, file] of evidenceFiles.entries()) {
      const pathname = `tickets/evidence/${ticketId}/${crypto.randomUUID()}.${extensionByType[file.type]}`;
      await put(pathname, file, {
        access: "private",
        contentType: file.type,
        cacheControlMaxAge: 60,
      });
      cleanupPaths.push(pathname);
      evidence.push({ pathname, ...files[index] });
    }

    const now = new Date().toISOString();
    const ticket: TicketRecord = {
      id: ticketId,
      writeId,
      kind: validation.data.kind,
      status: "submitted",
      orderNumber: validation.data.orderNumber,
      orderDate: validation.data.orderDate,
      ...(validation.data.productKey ? { productKey: validation.data.productKey } : {}),
      productName: validation.data.productName,
      variant: validation.data.variant,
      campaignCode: validation.data.campaignCode,
      batchCode: validation.data.batchCode,
      documentTypes: validation.data.documentTypes,
      description: validation.data.description,
      contactMethod: validation.data.contactMethod,
      contactValue: validation.data.contactValue,
      evidence,
      internalNotes: [],
      createdAt: now,
      updatedAt: now,
      requestHash: anonymousRequestHash(remoteIp || submissionId),
    };
    try {
      await saveTicket(ticket, { createOnly: true });
      saved = true;
    } catch {
      // A write can succeed even if its acknowledgement was lost.
    }
    let stored: TicketRecord | null;
    try {
      stored = await getTicket(ticketId);
    } catch {
      return NextResponse.json({ error: "暂未确认这次提交已保存，请在当前页面稍后重试。" }, { status: 503 });
    }
    if (!saved && !stored) throw new Error("Ticket was not saved");
    if (!saved && stored?.id === ticketId && stored.writeId !== writeId) {
      // The short public ID collided. Never claim or delete the pre-existing record.
      await removePrivateBlobs(cleanupPaths);
      return NextResponse.json({ error: "未能取得新的工单编号，请在当前页面重试。" }, { status: 409 });
    }
    if (!(await matchesSubmission(stored, ticketId, validation.data, files, writeId))) {
      // An acknowledged or ambiguous write may become visible later. Keep its reservation.
      return NextResponse.json({ error: "暂未确认这次提交已保存，请在当前页面稍后重试。" }, { status: 503 });
    }
    saved = true;
    await writeAuditEvent({ ticketId, at: now, actor: "public-form", action: "created", toStatus: "submitted" }).catch(() => undefined);
    await notifyTicketCreated(ticket).catch(() => undefined);
    return NextResponse.json({ ticketId }, { status: 201 });
  } catch {
    if (!saved) await removePrivateBlobs(cleanupPaths).catch(() => undefined);
    return NextResponse.json({ error: "工单暂时无法保存，请稍后重试或从淘宝订单联系售后。" }, { status: 500 });
  }
}
