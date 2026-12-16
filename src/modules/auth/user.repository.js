export class UserRepository {
  constructor() {
    this.users = [];
    this.revokedRefreshTokens = new Set();
  }

  findByEmail(email) {
    return this.users.find((u) => u.email === email) || null;
  }

  findById(id) {
    return this.users.find((u) => u.id === id) || null;
  }

  create({ email, name, role, passwordHash }) {
    const user = {
      id: `user_${this.users.length + 1}`,
      email,
      name,
      role,
      passwordHash,
    };
    this.users.push(user);
    return user;
  }

  findAll() {
    return [...this.users];
  }

  revokeRefreshToken(token) {
    this.revokedRefreshTokens.add(token);
  }

  isRefreshTokenRevoked(token) {
    return this.revokedRefreshTokens.has(token);
  }
}

