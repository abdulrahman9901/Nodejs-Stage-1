import { z } from "zod";
import { isValidObjectId } from "./error-handler.js";

export const objectIdSchema = z
  .string()
  .refine(isValidObjectId, { message: "Must be a valid 24-hex MongoDB ObjectId" });

export const createTaskSchema = z.object({
  params: z.object({
    workspaceId: objectIdSchema,
  }),
  body: z.object({
    title: z.string().trim().min(3, "Title must be at least 3 characters").max(120),
    priority: z.number().int().min(1).max(5).default(3),
    status: z.enum(["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"]).default("TODO"),
  }),
});

export const registerSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email("Valid email is required"),
    name: z.string().trim().min(1).max(80).default("Member"),
    password: z.string().min(6, "Password must be at least 6 characters"),
    role: z.enum(["ADMIN", "MANAGER", "MEMBER"]).default("MEMBER"),
  }),
});

export const taskQuerySchema = z.object({
  params: z.object({
    workspaceId: objectIdSchema,
  }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    status: z.string().optional(),
    priority: z.coerce.number().int().min(1).max(5).optional(),
    minPriority: z.coerce.number().int().min(1).max(5).optional(),
    maxPriority: z.coerce.number().int().min(1).max(5).optional(),
    search: z.string().max(100).optional(),
    sortBy: z.string().optional(),
    order: z.enum(["asc", "desc"]).optional(),
  }),
});

/**
 * Reusable Express 5 Zod validation gate middleware.
 * Validates { body, params, query } and returns 422 VALIDATION_ERROR on failure.
 * Note: Express 5 defines `req.query` as a read-only getter on IncomingMessage,
 * so we store parsed values on `req.validated` and redefine `req.query` safely.
 */
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse({
      body: req.body ?? {},
      params: req.params ?? {},
      query: req.query ?? {},
    });

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }));
      return res.status(422).json({
        success: false,
        errorCode: "VALIDATION_ERROR",
        message: "Request validation failed",
        errors,
      });
    }

    req.validated = result.data;
    if (result.data.body) req.body = result.data.body;
    if (result.data.params) req.params = result.data.params;
    if (result.data.query) {
      Object.defineProperty(req, "query", {
        value: result.data.query,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }
    return next();
  };
}
