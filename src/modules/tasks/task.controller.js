export class TaskController {
  constructor(taskService) {
    this.taskService = taskService;
  }

  list = async (req, res, next) => {
    try {
      const workspaceId = req.params?.workspaceId;
      const data = await this.taskService.listTasks(workspaceId);
      return res.status(200).json({
        success: true,
        message: "Tasks fetched",
        data,
      });
    } catch (err) {
      return next(err);
    }
  };

  listPaginated = async (req, res, next) => {
    try {
      const result = await this.taskService.listPaginatedTasks(req.query);
      return res.status(200).json({
        success: true,
        message: "Tasks fetched",
        data: result.items,
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  };

  create = async (req, res, next) => {
    try {
      const workspaceId = req.params?.workspaceId || req.body?.workspaceId || null;
      const data = await this.taskService.createTask({
        title: req.body?.title,
        workspaceId,
        status: req.body?.status,
        priority: req.body?.priority,
      });
      return res.status(201).json({
        success: true,
        message: "Task created",
        data,
      });
    } catch (err) {
      return next(err);
    }
  };
}
