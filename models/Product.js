const pool = require('../config/db');

class Product {
  static async findAll(categoria = null) {
    if (categoria && categoria !== 'todos') {
      const result = await pool.query(
        'SELECT * FROM productos WHERE categoria = $1 ORDER BY id',
        [categoria]
      );
      return result.rows;
    }
    const result = await pool.query('SELECT * FROM productos ORDER BY id');
    return result.rows;
  }

  static async create(data) {
    const { nombre, categoria, precio, stock, imagen, es_imagen } = data;
    const result = await pool.query(
      `INSERT INTO productos (nombre, categoria, precio, stock, imagen, es_imagen)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [nombre, categoria, precio, stock, imagen, Boolean(es_imagen)]
    );
    return result.rows[0].id;
  }

  static async update(id, data) {
    const { nombre, categoria, precio, stock, imagen, es_imagen } = data;
    const result = await pool.query(
      `UPDATE productos
       SET nombre = $1, categoria = $2, precio = $3, stock = $4, imagen = $5, es_imagen = $6
       WHERE id = $7`,
      [nombre, categoria, precio, stock, imagen, Boolean(es_imagen), id]
    );
    return result.rowCount > 0;
  }

  static async delete(id) {
    const result = await pool.query('DELETE FROM productos WHERE id = $1', [id]);
    return result.rowCount > 0;
  }
}

module.exports = Product;
