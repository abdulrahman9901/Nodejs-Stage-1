import crypto from "node:crypto";

export class TaskRepository {
  constructor(initialItems = []) {
    this.items = [...initialItems];
  }

  async findByWorkspace(workspaceId) {
    return workspaceId
      ? this.items.filter((t) => t.workspaceId === workspaceId)
      : [...this.items];
  }

  async create({ title, workspaceId, status = "TODO" }) {
    const record = {
      id: `task-${crypto.randomUUID().slice(0, 8)}`,
      title,
      workspaceId: workspaceId || null,
      status,
    };
    this.items.push(record);
    return record;
  }
}
