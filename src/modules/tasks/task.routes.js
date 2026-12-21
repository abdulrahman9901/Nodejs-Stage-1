import { Router } from "express";
import { TaskRepository } from "./task.repository.js";
import { TaskService } from "./task.service.js";
import { TaskController } from "./task.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth-guards.js";
import { validate, createTaskSchema, taskQuerySchema } from "../../middlewares/validate.js";

/**
 * Composition root for nested Workspace Tasks (/api/v1/workspaces/:workspaceId/tasks):
 * authenticate (401) -> authorizeRoles (403) -> validate (422) -> Controller -> Service -> Repository
 */
export function createTaskRouter(jwtSecret, taskRepo = new TaskRepository()) {
  const service = new TaskService(taskRepo);
  const controller = new TaskController(service);

  const router = Router({ mergeParams: true });
  router.get(
    "/",
    authenticate(jwtSecret),
    validate(taskQuerySchema),
    controller.list
  );
  router.post(
    "/",
    authenticate(jwtSecret),
    authorizeRoles("ADMIN", "MANAGER"),
    validate(createTaskSchema),
    controller.create
  );

  return router;
}

/**
 * Composition root for the Paginated Task Query Engine (/api/v1/tasks):
 * Controller -> Service -> QueryEngine (Promise.all) -> Repository
 */
export function createTaskQueryRouter(taskRepo = new TaskRepository()) {
  const service = new TaskService(taskRepo);
  const controller = new TaskController(service);

  const router = Router();
  router.get("/", controller.listPaginated);

  return router;
}
