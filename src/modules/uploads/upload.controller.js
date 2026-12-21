export class UploadController {
  constructor(uploadService) {
    this.uploadService = uploadService;
  }

  uploadFile = (req, res, next) => {
    try {
      const fileInfo = req.file
        ? {
            originalName: req.file.originalname,
            mimetype: req.file.mimetype,
            size: req.file.size,
            filename: req.file.filename,
          }
        : {
            originalName: req.body?.originalName || "file.bin",
            mimetype: req.body?.mimetype || "",
            size: req.body?.size || 0,
          };

      const data = this.uploadService.processUpload(fileInfo);
      return res.status(201).json({
        success: true,
        message: "File upload validated",
        data,
      });
    } catch (err) {
      return next(err);
    }
  };
}
