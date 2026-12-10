const pool = require('../config/db');
const bcrypt = require('bcrypt');

class User {
  static async findAll() {
    const result = await pool.query(
      'SELECT id, username, role, created_at FROM users ORDER BY role, username'
    );
    return result.rows;
  }

  static async findByUsername(username) {
    const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
    return result.rows[0] || null;
  }

  static async findById(id) {
    const result = await pool.query(
      'SELECT id, username, role, token_version FROM users WHERE id = $1',
      [id]
    );
    return result.rows[0] || null;
  }

  static async create(username, password, role) {
    const hashed = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (username, password, role) VALUES ($1, $2, $3) RETURNING id',
      [username, hashed, role]
    );
    return result.rows[0].id;
  }

  static async updatePassword(id, newPassword) {
    const hashed = await bcrypt.hash(newPassword, 10);
    const result = await pool.query(
      'UPDATE users SET password = $1, token_version = token_version + 1 WHERE id = $2',
      [hashed, id]
    );
    return result.rowCount > 0;
  }

  static async findProfesores() {
    // Nunca devolver hashes de contraseñas al cliente
    const result = await pool.query(
      'SELECT id, username, role, created_at FROM users WHERE role = $1 ORDER BY username',
      ['profesor']
    );
    return result.rows;
  }

  static async createPasswordResetToken(cedula, token) {
    await pool.query(
      `INSERT INTO password_reset_tokens (cedula, token, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '15 minutes')`,
      [cedula, token]
    );
  }
}

module.exports = User;
