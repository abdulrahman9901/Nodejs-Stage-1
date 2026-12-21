import { canDeleteWorkspace } from "../../middlewares/security-guards.js";
import { APP_EVENTS } from "../../utils/event-bus.js";

export class WorkspaceService {
  constructor(workspaceRepo, eventBus = null) {
    this.workspaceRepo = workspaceRepo; // Constructor Dependency Injection
    this.eventBus = eventBus;
  }

  sanitize(workspace) {
    const { internalFlag, ...dto } = workspace;
    return dto;
  }

  async listWorkspaces() {
    const items = await this.workspaceRepo.findAll();
    const result = items.map((w) => this.sanitize(w));
    this.eventBus?.emit(APP_EVENTS.WORKSPACE_LISTED, { count: result.length });
    return result;
  }

  async getWorkspaceById(id) {
    const found = await this.workspaceRepo.findById(id);
    if (!found) {
      const err = new Error(`Workspace "${id}" not found`);
      err.statusCode = 404;
      err.errorCode = "NOT_FOUND";
      throw err;
    }
    const dto = this.sanitize(found);
    this.eventBus?.emit(APP_EVENTS.WORKSPACE_FETCHED, { workspaceId: dto.id });
    return dto;
  }

  async createWorkspace({ name, ownerId }) {
    const cleanName = name?.trim() || "";
    if (cleanName.length < 3) {
      const err = new Error("Workspace name must be at least 3 characters");
      err.statusCode = 422;
      err.errorCode = "VALIDATION_ERROR";
      throw err;
    }

    const existing = await this.workspaceRepo.findByName(cleanName);
    if (existing) {
      const err = new Error("Workspace name already exists");
      err.statusCode = 409;
      err.errorCode = "CONFLICT";
      throw err;
    }

    const created = await this.workspaceRepo.create({ name: cleanName, ownerId: ownerId || null });
    const dto = this.sanitize(created);
    this.eventBus?.emit(APP_EVENTS.WORKSPACE_CREATED, {
      workspaceId: dto.id,
      name: dto.name,
      ownerId: dto.ownerId,
    });
    return dto;
  }

  async deleteWorkspace(id, requestingUser) {
    const found = await this.workspaceRepo.findById(id);
    if (!found) {
      const err = new Error(`Workspace "${id}" not found`);
      err.statusCode = 404;
      err.errorCode = "NOT_FOUND";
      throw err;
    }

    if (requestingUser && !canDeleteWorkspace(found, requestingUser)) {
      this.eventBus?.emit(APP_EVENTS.WORKSPACE_DELETE_FORBIDDEN, {
        workspaceId: id,
        userId: requestingUser.userId || requestingUser.sub || null,
        reason: "IDOR_FORBIDDEN",
      });
      const err = new Error("You do not own this workspace");
      err.statusCode = 403;
      err.errorCode = "IDOR_FORBIDDEN";
      throw err;
    }

    await this.workspaceRepo.deleteById(id);
    this.eventBus?.emit(APP_EVENTS.WORKSPACE_DELETED, {
      workspaceId: id,
      deletedBy: requestingUser?.userId || requestingUser?.sub || null,
    });
  }
}
