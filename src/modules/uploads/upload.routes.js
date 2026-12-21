import fs from "node:fs";
import { Router } from "express";
import multer from "multer";
import {
  authenticate,
  buildSafeUploadFilename,
  validateUploadFile,
} from "../../middlewares/security-guards.js";
import { UploadService } from "./upload.service.js";
import { UploadController } from "./upload.controller.js";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const UPLOAD_DIR = "uploads";

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

const diskUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      cb(null, UPLOAD_DIR);
    },
    filename: (_req, file, cb) => cb(null, buildSafeUploadFilename(file.originalname)),
  }),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    const check = validateUploadFile({ mimetype: file.mimetype, size: 0 });
    if (!check.ok) {
      const err = new Error("File upload rejected by security policy");
      err.statusCode = check.statusCode;
      err.errorCode = check.errorCode;
      return cb(err);
    }
    return cb(null, true);
  },
});

function createUploadParser(multerInstance) {
  return (req, res, next) => {
    if (req.is("multipart/form-data")) {
      return multerInstance.single("file")(req, res, next);
    }
    return next();
  };
}

/**
 * Composition root for the Uploads module:
 * UploadService -> UploadController -> Express Router
 * - POST /      : In-memory Multer (RAM buffer)
 * - POST /disk  : Disk Multer (saves to /uploads & returns public /uploads/<filename> URL)
 */
export function createUploadRouter(jwtSecret, eventBus = null) {
  const service = new UploadService(eventBus);
  const controller = new UploadController(service);

  const router = Router();
  router.post("/", authenticate(jwtSecret), createUploadParser(memoryUpload), controller.uploadFile);
  router.post("/disk", authenticate(jwtSecret), createUploadParser(diskUpload), controller.uploadFile);

  return router;
}
