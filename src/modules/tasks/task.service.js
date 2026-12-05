export class TaskService {
  constructor(taskRepo) {
    this.taskRepo = taskRepo;
  }

  async listTasks(workspaceId) {
    return this.taskRepo.findByWorkspace(workspaceId);
  }

  async createTask({ title, workspaceId, status }) {
    const cleanTitle = title?.trim() || "";
    if (!cleanTitle) {
      const err = new Error("Task title is required");
      err.statusCode = 422;
      err.errorCode = "VALIDATION_ERROR";
      throw err;
    }

    return this.taskRepo.create({
      title: cleanTitle,
      workspaceId,
      status: status || "TODO",
    });
  }
}
