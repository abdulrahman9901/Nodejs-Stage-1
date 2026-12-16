import { Router } from "express";
import { TaskRepository } from "./task.repository.js";
import { TaskService } from "./task.service.js";
import { TaskController } from "./task.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth-guards.js";
import { validate, createTaskSchema, taskQuerySchema } from "../../middlewares/validate.js";

/**
 * Composition root for the Tasks module (nested under /workspaces/:workspaceId/tasks):
 * authenticate (401) -> authorizeRoles (403) -> validate (422) -> Controller -> Service -> Repository
 */
export function createTaskRouter(jwtSecret, taskRepo = new TaskRepository()) {
  const service = new TaskService(taskRepo);
  const controller = new TaskController(service);

  const router = Router({ mergeParams: true });

  // TODO(student): SECURITY BUG (Unprotected Task Routes)!
  // Chain the middleware pipeline in strict order:
  // 1. GET  /: authenticate(jwtSecret) -> validate(taskQuerySchema) -> controller.list
  // 2. POST /: authenticate(jwtSecret) -> authorizeRoles("ADMIN", "MANAGER") -> validate(createTaskSchema) -> controller.create
  void jwtSecret;
  void authenticate;
  void authorizeRoles;
  void validate;
  void createTaskSchema;
  void taskQuerySchema;

  router.get("/", controller.list);
  router.post("/", controller.create);

  return router;
}
