const pool = require('../config/db');

class Incident {
  static async findAllActive() {
    const result = await pool.query(
      `SELECT id,
              student_cedula AS "studentCedula",
              articulo,
              descripcion,
              TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha,
              color,
              active,
              profesor_nombre AS "profesorNombre",
              created_at
       FROM incidents
       WHERE active = TRUE
       ORDER BY id`
    );
    return result.rows;
  }

  static async findByStudent(cedula) {
    const result = await pool.query(
      `SELECT id,
              student_cedula AS "studentCedula",
              articulo,
              descripcion,
              TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha,
              color,
              active,
              profesor_nombre AS "profesorNombre",
              created_at
       FROM incidents
       WHERE student_cedula = $1 AND active = TRUE
       ORDER BY id DESC`,
      [cedula]
    );
    return result.rows;
  }

  static async create(data) {
    const { studentCedula, articulo, descripcion, fecha, color, profesorNombre } = data;
    const result = await pool.query(
      `INSERT INTO incidents (student_cedula, articulo, descripcion, fecha, color, active, profesor_nombre, created_at)
       VALUES ($1, $2, $3, $4, $5, TRUE, $6, NOW())
       RETURNING id`,
      [studentCedula, articulo, descripcion, fecha, color, profesorNombre]
    );
    return result.rows[0].id;
  }

  static async softDelete(id) {
    const result = await pool.query('UPDATE incidents SET active = FALSE WHERE id = $1', [id]);
    return result.rowCount > 0;
  }

  static async getFullHistory() {
    const query = `
      SELECT i.id,
             i.articulo,
             i.descripcion,
             TO_CHAR(i.fecha, 'YYYY-MM-DD') AS fecha,
             i.created_at,
             i.color,
             i.active,
             i.profesor_nombre,
             s.cedula AS student_cedula,
             s.nombres,
             s.apellidos,
             s.seccion,
             s.email_representante,
             s.telefono_representante,
             s.nombre_representante
      FROM incidents i
      JOIN students s ON i.student_cedula = s.cedula
      ORDER BY i.created_at DESC
    `;
    const result = await pool.query(query);
    return result.rows;
  }
}

module.exports = Incident;
