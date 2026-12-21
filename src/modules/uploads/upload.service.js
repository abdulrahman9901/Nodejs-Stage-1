import {
  validateUploadFile,
  buildSafeUploadFilename,
} from "../../middlewares/security-guards.js";
import { APP_EVENTS } from "../../utils/event-bus.js";

export class UploadService {
  constructor(eventBus = null) {
    this.eventBus = eventBus;
  }

  processUpload({ originalName, mimetype, size, filename }) {
    const validation = validateUploadFile({ mimetype, size });
    if (!validation.ok) {
      this.eventBus?.emit(APP_EVENTS.UPLOAD_REJECTED, {
        errorCode: validation.errorCode,
        mimetype,
        size,
      });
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

    this.eventBus?.emit(APP_EVENTS.UPLOAD_COMPLETED, {
      storage: filename ? "disk" : "memory",
      storedFilename,
      mimetype,
      size,
    });

    return result;
  }
}
