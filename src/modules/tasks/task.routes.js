import { Router } from "express";
import { TaskRepository } from "./task.repository.js";
import { TaskService } from "./task.service.js";
import { TaskController } from "./task.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth-guards.js";
import { validate, createTaskSchema, taskQuerySchema } from "../../middlewares/validate.js";

/**
 * Single composition root for the Tasks module:
 * - Mounted at `/api/v1/workspaces/:workspaceId/tasks` (authenticated, scoped by workspaceId)
 * - Mounted at `/api/v1/tasks` (paginated query engine with optional `publicRead: true`)
 *
 * Route -> [Auth] -> [RBAC] -> [Validate] -> Controller -> Service -> QueryEngine -> Repository
 */
export function createTaskRouter(optionsOrJwtSecret = {}, maybeTaskRepo) {
  const isString = typeof optionsOrJwtSecret === "string";
  const jwtSecret = isString ? optionsOrJwtSecret : optionsOrJwtSecret.jwtSecret;
  const taskRepo = isString
    ? maybeTaskRepo || new TaskRepository()
    : optionsOrJwtSecret.taskRepo || new TaskRepository();
  const publicRead = isString ? false : Boolean(optionsOrJwtSecret.publicRead);
  const eventBus = isString ? null : optionsOrJwtSecret.eventBus || null;

  const service = new TaskService(taskRepo, eventBus);
  const controller = new TaskController(service);

  const router = Router({ mergeParams: true });

  const readMiddlewares = publicRead
    ? []
    : [authenticate(jwtSecret), validate(taskQuerySchema)];

  router.get("/", ...readMiddlewares, controller.list);
  router.post(
    "/",
    authenticate(jwtSecret),
    authorizeRoles("ADMIN", "MANAGER"),
    validate(createTaskSchema),
    controller.create
  );

  return router;
}
