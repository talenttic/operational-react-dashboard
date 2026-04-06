import { randomUUID, createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, stat, readFile } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import PDFDocument from "pdfkit";
import { DatabaseSync } from "node:sqlite";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";
import type { AppUser } from "@shared";
import { SqliteActivityAuditStore } from "../../activityAudit";

type PdfRenderOutput = "store" | "download";

type PdfFileRecord = {
  id: string;
  templateId: string;
  title: string;
  sourceType: string | null;
  sourceId: string | null;
  fileName: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  metadataJson: string;
  createdAt: string;
  createdByUserId: string | null;
};

type DiscoverySummaryInput = {
  name?: string;
  companyDisplayName?: string;
  projectHandlerName?: string;
  projectHandlerEmail?: string;
  projectHandlerPhone?: string;
  projectHandlerAddress?: string;
  automationDescription?: string;
  reportSummary?: string;
  triggers?: Array<{ channel?: string; description?: string }>;
  steps?: Array<{
    title?: string;
    description?: string;
    approvalRequired?: boolean;
    approverRole?: string;
    existingAutomation?: boolean;
    existingAutomationDetails?: string;
    outputs?: Array<{
      label?: string;
      createdBy?: string;
      requiresApproval?: boolean;
      approverRole?: string;
    }>;
    painPoints?: string[];
  }>;
  decisions?: Array<{ condition?: string; outcome?: string }>;
  outputs?: string[];
  outputsDetailed?: Array<{
    label?: string;
    createdBy?: string;
    requiresApproval?: boolean;
    approverRole?: string;
  }>;
  painPoints?: string[];
};

const MAX_METADATA_BYTES = 100_000;

const resolveStorageRoot = () => {
  const configured = process.env.PDF_STORAGE_PATH?.trim();
  const fallback = "apps/api/data/exports";
  return path.resolve(process.cwd(), configured && configured.length > 0 ? configured : fallback);
};

const safeText = (value: unknown, fallback = "") => (typeof value === "string" ? value.trim() : fallback);

const normalizeArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value.map((item) => safeText(item)).filter((item) => item.length > 0);
};

const sanitizeDiscoveryInput = (value: unknown): DiscoverySummaryInput => {
  const record = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  return {
    name: safeText(record.name),
    companyDisplayName: safeText(record.companyDisplayName),
    projectHandlerName: safeText(record.projectHandlerName),
    projectHandlerEmail: safeText(record.projectHandlerEmail),
    projectHandlerPhone: safeText(record.projectHandlerPhone),
    projectHandlerAddress: safeText(record.projectHandlerAddress),
    automationDescription: safeText(record.automationDescription),
    reportSummary: safeText(record.reportSummary),
    triggers: Array.isArray(record.triggers)
      ? record.triggers.map((item) => {
          const t = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
          return {
            channel: safeText(t.channel),
            description: safeText(t.description),
          };
        })
      : [
          {
            channel: safeText((record.trigger as Record<string, unknown> | undefined)?.channel),
            description: safeText((record.trigger as Record<string, unknown> | undefined)?.description),
          },
        ],
    steps: Array.isArray(record.steps)
      ? record.steps.map((step) => {
          const stepRecord = typeof step === "object" && step !== null ? (step as Record<string, unknown>) : {};
          const rawOutputs = Array.isArray(stepRecord.outputs) ? stepRecord.outputs : [];
          const rawPainPoints = normalizeArray(stepRecord.painPoints);
          return {
            title: safeText(stepRecord.title),
            description: safeText(stepRecord.description),
            approvalRequired: Boolean(stepRecord.approvalRequired),
            approverRole: safeText(stepRecord.approverRole),
            existingAutomation: Boolean(stepRecord.existingAutomation),
            existingAutomationDetails: safeText(stepRecord.existingAutomationDetails),
            outputs: rawOutputs
              .map((output) => {
                const outputRecord = typeof output === "object" && output !== null ? (output as Record<string, unknown>) : {};
                return {
                  label: safeText(outputRecord.label),
                  createdBy: safeText(outputRecord.createdBy),
                  requiresApproval: Boolean(outputRecord.requiresApproval),
                  approverRole: safeText(outputRecord.approverRole),
                };
              })
              .filter((output) => output.label.length > 0),
            painPoints: rawPainPoints,
          };
        })
      : [],
    decisions: Array.isArray(record.decisions)
      ? record.decisions.map((decision) => {
          const decisionRecord = typeof decision === "object" && decision !== null ? (decision as Record<string, unknown>) : {};
          return {
            condition: safeText(decisionRecord.condition),
            outcome: safeText(decisionRecord.outcome),
          };
        })
      : [],
    outputs: normalizeArray(record.outputs),
    outputsDetailed: Array.isArray(record.outputsDetailed)
      ? record.outputsDetailed
          .map((output) => {
            const outputRecord = typeof output === "object" && output !== null ? (output as Record<string, unknown>) : {};
            return {
              label: safeText(outputRecord.label),
              createdBy: safeText(outputRecord.createdBy),
              requiresApproval: Boolean(outputRecord.requiresApproval),
              approverRole: safeText(outputRecord.approverRole),
            };
          })
          .filter((output) => output.label.length > 0)
      : [],
    painPoints: normalizeArray(record.painPoints),
  };
};

const bufferFromPdf = (build: (doc: PDFDocument) => void): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", (error) => reject(error));
    build(doc);
    doc.end();
  });

const renderDiscoverySummaryPdf = async (input: DiscoverySummaryInput): Promise<Buffer> =>
  bufferFromPdf((doc) => {
    doc.fontSize(20).text(input.name || "Discovery Session", { align: "left" });
    if (input.companyDisplayName) {
      doc.moveDown(0.3).fontSize(12).fillColor("#475569").text(`Company: ${input.companyDisplayName}`);
    }
    doc.fillColor("#0f172a");
    doc.moveDown(0.5);

    if (input.projectHandlerName || input.projectHandlerEmail || input.projectHandlerPhone || input.projectHandlerAddress) {
      doc.fontSize(12).fillColor("#64748b").text("PROJECT HANDLER", { letterSpacing: 1 });
      doc.fillColor("#0f172a").moveDown(0.2);
      if (input.projectHandlerName) doc.text(input.projectHandlerName);
      if (input.projectHandlerEmail) doc.text(`Email: ${input.projectHandlerEmail}`);
      if (input.projectHandlerPhone) doc.text(`Phone: ${input.projectHandlerPhone}`);
      if (input.projectHandlerAddress) doc.text(`Address: ${input.projectHandlerAddress}`);
      doc.moveDown(0.6);
    }

    if (input.automationDescription) {
      doc.fontSize(12).fillColor("#64748b").text("AUTOMATION GOAL", { letterSpacing: 1 });
      doc.fillColor("#0f172a").moveDown(0.2).text(input.automationDescription);
      doc.moveDown(0.6);
    }

    if (input.reportSummary) {
      doc.fontSize(12).fillColor("#64748b").text("DISCOVERY REPORT", { letterSpacing: 1 });
      doc.fillColor("#0f172a").moveDown(0.2).text(input.reportSummary);
      doc.moveDown(0.6);
    }

    doc.fontSize(12).fillColor("#64748b").text("TRIGGERS", { letterSpacing: 1 });
    doc.fillColor("#0f172a").moveDown(0.2);
    if (input.triggers && input.triggers.length > 0) {
      input.triggers.forEach((trigger) => {
        const channel = trigger.channel || "";
        const description = trigger.description || "";
        doc.text(`${channel}: ${description}`);
      });
    } else {
      doc.text("Not described.");
    }
    doc.moveDown(0.6);

    doc.fontSize(12).fillColor("#64748b").text("MANUAL STEPS", { letterSpacing: 1 });
    doc.fillColor("#0f172a").moveDown(0.2);
    if (input.steps && input.steps.length > 0) {
      input.steps.forEach((step, index) => {
        doc.fontSize(11).text(`${index + 1}. ${step.title || "Untitled"}`);
        if (step.description) {
          doc.fontSize(10).fillColor("#475569").text(step.description, { indent: 12 });
          doc.fillColor("#0f172a");
        }
        if (step.approvalRequired) {
          doc
            .fontSize(9)
            .fillColor("#475569")
            .text(`Approval required: ${step.approverRole || "Approver not specified"}`, { indent: 12 });
          doc.fillColor("#0f172a");
        }
        if (step.existingAutomation) {
          doc
            .fontSize(9)
            .fillColor("#475569")
            .text(
              `Existing automation: ${step.existingAutomationDetails || "Details not specified"}`,
              { indent: 12 },
            );
          doc.fillColor("#0f172a");
        }
        if (step.outputs && step.outputs.length > 0) {
          doc.fontSize(9).fillColor("#475569").text("Outputs:", { indent: 12 });
          step.outputs.forEach((output) => {
            const approval = output.requiresApproval ? ` (Approval: ${output.approverRole || "Required"})` : "";
            doc.fontSize(9).fillColor("#475569").text(
              `- ${output.label}${output.createdBy ? ` (Created by ${output.createdBy})` : ""}${approval}`,
              { indent: 18 },
            );
          });
          doc.fillColor("#0f172a");
        }
        if (step.painPoints && step.painPoints.length > 0) {
          doc.fontSize(9).fillColor("#475569").text("Pain points:", { indent: 12 });
          step.painPoints.forEach((painPoint) => {
            doc.fontSize(9).fillColor("#475569").text(`- ${painPoint}`, { indent: 18 });
          });
          doc.fillColor("#0f172a");
        }
        doc.moveDown(0.2);
      });
    } else {
      doc.fontSize(10).fillColor("#475569").text("No steps captured.");
      doc.fillColor("#0f172a");
    }
    doc.moveDown(0.6);

    doc.fontSize(12).fillColor("#64748b").text("DECISIONS", { letterSpacing: 1 });
    doc.fillColor("#0f172a").moveDown(0.2);
    if (input.decisions && input.decisions.length > 0) {
      input.decisions.forEach((decision) => {
        doc.fontSize(10).text(`IF ${decision.condition || "..."} THEN ${decision.outcome || "..."}`);
      });
    } else {
      doc.fontSize(10).fillColor("#475569").text("No decisions captured.");
      doc.fillColor("#0f172a");
    }
    doc.moveDown(0.6);

    const renderList = (title: string, items: string[]) => {
      doc.fontSize(12).fillColor("#64748b").text(title, { letterSpacing: 1 });
      doc.fillColor("#0f172a").moveDown(0.2);
      if (items.length > 0) {
        items.forEach((item) => doc.fontSize(10).text(`• ${item}`));
      } else {
        doc.fontSize(10).fillColor("#475569").text("None.");
        doc.fillColor("#0f172a");
      }
      doc.moveDown(0.6);
    };

    const stepOutputs =
      input.steps?.flatMap((step) =>
        (step.outputs ?? []).map((output) => ({
          ...output,
          stepTitle: step.title || "Step",
        })),
      ) ?? [];
    if (stepOutputs.length > 0) {
      doc.fontSize(12).fillColor("#64748b").text("OUTPUTS BY STEP", { letterSpacing: 1 });
      doc.fillColor("#0f172a").moveDown(0.2);
      stepOutputs.forEach((output) => {
        const approval = output.requiresApproval ? ` (Approval: ${output.approverRole || "Required"})` : "";
        doc
          .fontSize(10)
          .text(
            `${output.stepTitle}: ${output.label}${output.createdBy ? ` (Created by ${output.createdBy})` : ""}${approval}`,
          );
      });
      doc.moveDown(0.6);
    }

    const additionalOutputs = (input.outputsDetailed ?? []).map((output) => {
      const approval = output.requiresApproval ? ` (Approval: ${output.approverRole || "Required"})` : "";
      return `${output.label}${output.createdBy ? ` (Created by ${output.createdBy})` : ""}${approval}`;
    });

    const outputsList = [...(input.outputs ?? []), ...additionalOutputs];
    renderList("OUTPUTS", outputsList);

    const stepPainPoints = input.steps?.flatMap((step) => step.painPoints ?? []) ?? [];
    const painPointList = [...(input.painPoints ?? []), ...stepPainPoints];
    renderList("PAIN POINTS", painPointList);
  });

class PdfStore {
  private readonly db: DatabaseSync;

  constructor(private readonly sqlitePath: string) {
    this.db = new DatabaseSync(sqlitePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS pdf_files (
        id TEXT PRIMARY KEY,
        template_id TEXT NOT NULL,
        title TEXT NOT NULL,
        source_type TEXT,
        source_id TEXT,
        file_name TEXT NOT NULL,
        storage_path TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        metadata_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        created_by_user_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_pdf_files_created_at ON pdf_files (created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_pdf_files_source ON pdf_files (source_type, source_id);
    `);
  }

  create(record: PdfFileRecord): PdfFileRecord {
    this.db
      .prepare(
        `
          INSERT INTO pdf_files (
            id,
            template_id,
            title,
            source_type,
            source_id,
            file_name,
            storage_path,
            mime_type,
            size_bytes,
            sha256,
            metadata_json,
            created_at,
            created_by_user_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        record.id,
        record.templateId,
        record.title,
        record.sourceType,
        record.sourceId,
        record.fileName,
        record.storagePath,
        record.mimeType,
        record.sizeBytes,
        record.sha256,
        record.metadataJson,
        record.createdAt,
        record.createdByUserId,
      );
    return record;
  }

  get(id: string): PdfFileRecord | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            template_id AS templateId,
            title,
            source_type AS sourceType,
            source_id AS sourceId,
            file_name AS fileName,
            storage_path AS storagePath,
            mime_type AS mimeType,
            size_bytes AS sizeBytes,
            sha256,
            metadata_json AS metadataJson,
            created_at AS createdAt,
            created_by_user_id AS createdByUserId
          FROM pdf_files
          WHERE id = ?
        `,
      )
      .get(id) as PdfFileRecord | undefined;
    return row ?? null;
  }
}

const storeByPath = new Map<string, PdfStore>();
const auditByPath = new Map<string, SqliteActivityAuditStore>();

const getStore = (sqlitePath: string) => {
  const existing = storeByPath.get(sqlitePath);
  if (existing) return existing;
  const created = new PdfStore(sqlitePath);
  storeByPath.set(sqlitePath, created);
  return created;
};

const getAuditStore = (sqlitePath: string) => {
  const existing = auditByPath.get(sqlitePath);
  if (existing) return existing;
  const created = new SqliteActivityAuditStore(sqlitePath);
  auditByPath.set(sqlitePath, created);
  return created;
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);
  const auditStore = getAuditStore(context.sqlitePath);

  router.post("/render", context.guards.permission("pdf:render"), async (req: any, res) => {
    const templateId = safeText(req.body?.templateId);
    const output: PdfRenderOutput = req.body?.output === "download" ? "download" : "store";
    const title = safeText(req.body?.title, "PDF Export");
    const sourceType = safeText(req.body?.source?.type) || null;
    const sourceId = safeText(req.body?.source?.id) || null;
    const metadata = req.body?.metadata ?? {};
    const metadataJson = JSON.stringify(metadata ?? {});
    if (!templateId) {
      res.status(400).json({ ok: false, error: "templateId is required" });
      return;
    }
    if (Buffer.byteLength(metadataJson, "utf8") > MAX_METADATA_BYTES) {
      res.status(413).json({ ok: false, error: "metadata too large" });
      return;
    }

    let pdfBuffer: Buffer;
    let fileName = "export.pdf";
    try {
      if (templateId === "discovery.summary") {
        const input = sanitizeDiscoveryInput(req.body?.data);
        pdfBuffer = await renderDiscoverySummaryPdf(input);
        fileName = `${(input.name || "discovery").replace(/[^a-z0-9-_]+/gi, "-").toLowerCase()}.pdf`;
      } else {
        res.status(400).json({ ok: false, error: "Unknown templateId" });
        return;
      }
    } catch (error) {
      res.status(500).json({ ok: false, error: "Unable to render PDF" });
      return;
    }

    const storageRoot = resolveStorageRoot();
    await mkdir(storageRoot, { recursive: true });
    const id = `pdf_${randomUUID()}`;
    const storagePath = path.join(storageRoot, `${id}.pdf`);
    await new Promise<void>((resolve, reject) => {
      const stream = createWriteStream(storagePath);
      stream.on("error", reject);
      stream.on("finish", () => resolve());
      stream.write(pdfBuffer);
      stream.end();
    });
    const stats = await stat(storagePath);
    const sha256 = createHash("sha256").update(pdfBuffer).digest("hex");
    const user = req.authUser ? (req.authUser as AppUser) : null;
    const createdAt = new Date().toISOString();
    const record = store.create({
      id,
      templateId,
      title,
      sourceType,
      sourceId,
      fileName,
      storagePath,
      mimeType: "application/pdf",
      sizeBytes: stats.size,
      sha256,
      metadataJson,
      createdAt,
      createdByUserId: user?.id ?? null,
    });

    auditStore.record({
      category: "admin",
      action: "pdf.rendered",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: { templateId, pdfId: record.id, sourceType, sourceId },
    });

    res.status(201).json({
      ok: true,
      data: {
        id: record.id,
        fileName: record.fileName,
        createdAt: record.createdAt,
        downloadPath: `/plugin/pdf/files/${record.id}`,
      },
    });
  });

  router.get("/files/:id", context.guards.permission("pdf:read"), async (req, res) => {
    const id = safeText(req.params.id);
    if (!id) {
      res.status(400).json({ ok: false, error: "File id is required" });
      return;
    }
    const record = store.get(id);
    if (!record) {
      res.status(404).json({ ok: false, error: "PDF not found" });
      return;
    }
    try {
      const fileBuffer = await readFile(record.storagePath);
      res.setHeader("Content-Type", record.mimeType);
      res.setHeader("Content-Length", fileBuffer.length.toString());
      res.setHeader("Content-Disposition", `inline; filename="${record.fileName}"`);
      res.send(fileBuffer);
    } catch (error) {
      res.status(500).json({ ok: false, error: "Unable to read PDF" });
    }
  });

  return router;
};

export const pdfGeneratorApiPlugin: ApiPluginDefinition = {
  id: "pdf-generator",
  mountPath: "/plugin/pdf",
  register: (app, context) => {
    app.use("/plugin/pdf", buildRouter(context));
  },
};
