import { Router } from "express";
import { WorkspaceRepository } from "./workspace.repository.js";
import { WorkspaceService } from "./workspace.service.js";
import { WorkspaceController } from "./workspace.controller.js";
import { createTaskRouter } from "../tasks/task.routes.js";
import { authenticate, requireRoles } from "../../middlewares/security-guards.js";

/**
 * Composition root for the Workspaces module:
 * Repository -> Service -> Controller -> Express Router
 */
export function createWorkspaceRouter(optionsOrRepo = {}) {
  const isRepo = typeof optionsOrRepo?.findAll === "function";
  const workspaceRepo = isRepo
    ? optionsOrRepo
    : optionsOrRepo.workspaceRepo || new WorkspaceRepository();
  const jwtSecret = isRepo ? undefined : optionsOrRepo.jwtSecret;
  const taskRepo = isRepo ? undefined : optionsOrRepo.taskRepo;
  const eventBus = isRepo ? undefined : optionsOrRepo.eventBus;

  const service = new WorkspaceService(workspaceRepo, eventBus);
  const controller = new WorkspaceController(service);

  const router = Router();
  router.get("/", authenticate(jwtSecret), controller.list);
  router.get("/:id", authenticate(jwtSecret), controller.getById);
  router.post("/", authenticate(jwtSecret), controller.create);
  router.delete(
    "/:id",
    authenticate(jwtSecret),
    requireRoles("ADMIN", "MANAGER"),
    controller.remove
  );

  // Nested Tasks resource (/api/v1/workspaces/:workspaceId/tasks)
  router.use("/:workspaceId/tasks", createTaskRouter({ jwtSecret, taskRepo, eventBus }));

  return router;
}
