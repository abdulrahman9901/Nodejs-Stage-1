import { Router } from "express";
import { TaskRepository } from "./task.repository.js";
import { TaskService } from "./task.service.js";
import { TaskController } from "./task.controller.js";

/**
 * Composition root for the Tasks module (nested under /workspaces/:workspaceId/tasks):
 * Repository -> Service -> Controller -> Express Router (mergeParams: true)
 */
export function createTaskRouter(taskRepo = new TaskRepository()) {
  const service = new TaskService(taskRepo);
  const controller = new TaskController(service);

  const router = Router({ mergeParams: true });
  router.get("/", controller.list);
  router.post("/", controller.create);

  return router;
}
