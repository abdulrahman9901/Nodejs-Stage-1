import {
  validateUploadFile,
  buildSafeUploadFilename,
} from "../../middlewares/security-guards.js";

export class UploadService {
  processUpload({ originalName, mimetype, size, filename }) {
    const validation = validateUploadFile({ mimetype, size });
    if (!validation.ok) {
      const err = new Error("File upload rejected by security policy");
      err.statusCode = validation.statusCode;
      err.errorCode = validation.errorCode;
      throw err;
    }

    const storedFilename = filename || buildSafeUploadFilename(originalName);
    const result = {
      storedFilename,
      mimetype,
      size,
    };

    if (filename) {
      result.url = `/uploads/${storedFilename}`;
    }

    return result;
  }
}
