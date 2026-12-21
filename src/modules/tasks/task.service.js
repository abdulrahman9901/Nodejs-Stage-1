import { runPaginatedQuery } from "./query-engine.js";
import { APP_EVENTS } from "../../utils/event-bus.js";

export class TaskService {
  constructor(taskRepo, eventBus = null) {
    this.taskRepo = taskRepo;
    this.eventBus = eventBus;
  }

  async listTasks(queryParams = {}) {
    const result = await runPaginatedQuery(
      (args) => this.taskRepo.findPaginated(args),
      (args) => this.taskRepo.count(args),
      queryParams
    );

    this.eventBus?.emit(APP_EVENTS.TASKS_QUERIED, {
      page: result.meta.page,
      limit: result.meta.limit,
      totalDocs: result.meta.totalDocs,
      filters: result.filters,
    });

    return result;
  }

  async createTask({ title, workspaceId, status, priority }) {
    const cleanTitle = title?.trim() || "";
    if (!cleanTitle) {
      const err = new Error("Task title is required");
      err.statusCode = 422;
      err.errorCode = "VALIDATION_ERROR";
      throw err;
    }

    const created = await this.taskRepo.create({
      title: cleanTitle,
      workspaceId,
      status: status || "TODO",
      priority: priority ?? 3,
    });

    this.eventBus?.emit(APP_EVENTS.TASK_CREATED, {
      taskId: created.id,
      title: created.title,
      workspaceId: created.workspaceId,
      status: created.status,
      priority: created.priority,
    });

    return created;
  }
}
