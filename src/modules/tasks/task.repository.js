import crypto from "node:crypto";

export class TaskRepository {
  constructor(initialItems = []) {
    this.items = initialItems.map((item) => ({ ...item }));
  }

  _applyFilters(filters = {}) {
    return this.items.filter((task) => {
      if (filters.workspaceId && task.workspaceId !== filters.workspaceId) return false;
      if (filters.status && task.status !== filters.status) return false;
      if (filters.priority !== undefined && task.priority !== filters.priority) return false;
      if (filters.minPriority !== undefined && task.priority < filters.minPriority) return false;
      if (filters.maxPriority !== undefined && task.priority > filters.maxPriority) return false;
      if (
        filters.search &&
        !String(task.title || "").toLowerCase().includes(filters.search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }

  async findByWorkspace(workspaceId) {
    return workspaceId
      ? this.items.filter((t) => t.workspaceId === workspaceId)
      : [...this.items];
  }

  async findPaginated({ skip = 0, take = 10, sortBy = "createdAt", order = "desc", filters = {} } = {}) {
    const filtered = this._applyFilters(filters);
    const sorted = [...filtered].sort((a, b) => {
      if (a[sortBy] < b[sortBy]) return order === "asc" ? -1 : 1;
      if (a[sortBy] > b[sortBy]) return order === "asc" ? 1 : -1;
      return 0;
    });
    return sorted.slice(skip, skip + take);
  }

  async count({ filters = {} } = {}) {
    return this._applyFilters(filters).length;
  }

  async create({ title, workspaceId, status = "TODO", priority = 3 }) {
    const record = {
      id: `task-${crypto.randomUUID().slice(0, 8)}`,
      title,
      workspaceId: workspaceId || null,
      status,
      priority,
      createdAt: new Date().toISOString(),
    };
    this.items.push(record);
    return record;
  }
}
