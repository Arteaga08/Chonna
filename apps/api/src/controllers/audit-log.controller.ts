import type { Request, Response } from "express";
import * as auditService from "../services/audit.service.js";
import { asyncHandler } from "../utils/async-handler.js";
import { sendResponse } from "../utils/send-response.js";

const list = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as auditService.ListAuditLogsInput;
  const { items, meta } = await auditService.listAuditLogs(query);
  sendResponse(res, 200, "Actividad", items, meta);
});

export { list };
