const pool = require('../config/db');
const bcrypt = require('bcrypt');

class Student {
  static async findAll(seccion = null) {
    if (seccion) {
      const result = await pool.query(
        'SELECT * FROM students WHERE seccion = $1 ORDER BY apellidos, nombres',
        [seccion]
      );
      return result.rows;
    }
    const result = await pool.query('SELECT * FROM students ORDER BY seccion, apellidos, nombres');
    return result.rows;
  }

  static async findByCedula(cedula) {
    const result = await pool.query('SELECT * FROM students WHERE cedula = $1', [cedula]);
    return result.rows[0] || null;
  }

  static async create(data) {
    const {
      cedula,
      nombres,
      apellidos,
      seccion,
      email_representante,
      telefono_representante,
      nombre_representante,
    } = data;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO students (cedula, nombres, apellidos, seccion, email_representante, telefono_representante, nombre_representante)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          cedula,
          nombres,
          apellidos,
          seccion,
          email_representante || 'NO EMAIL',
          telefono_representante || null,
          nombre_representante || null,
        ]
      );
      const hashed = await bcrypt.hash(cedula, 10);
      await client.query(
        `INSERT INTO users (username, password, role)
         VALUES ($1, $2, 'representante')
         ON CONFLICT (username) DO NOTHING`,
        [cedula, hashed]
      );
      await client.query('COMMIT');
      return { cedula };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  static async bulkCreateOrUpdate(studentsArray) {
    const results = { inserted: 0, updated: 0, errors: [] };
    const validRows = [];

    for (const s of studentsArray) {
      const cedula = String(s.cedula || '').trim();
      const nombres = String(s.nombres || '').trim();
      const apellidos = String(s.apellidos || '').trim();
      const seccion = String(s.seccion || '').trim().toUpperCase();
      if (!cedula || !nombres || !apellidos || !seccion) {
        results.errors.push({ cedula: cedula || 'S/C', error: 'Faltan campos obligatorios' });
        continue;
      }
      validRows.push({
        cedula,
        nombres,
        apellidos,
        seccion,
        email: s.email_representante && String(s.email_representante).trim() !== ''
          ? String(s.email_representante).trim()
          : 'NO EMAIL',
        telefono: s.telefono_representante ? String(s.telefono_representante).trim() : null,
        nombreRep: s.nombre_representante ? String(s.nombre_representante).trim() : null,
      });
    }

    if (validRows.length === 0) return results;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Detectar cédulas existentes en una sola consulta
      const cedulas = validRows.map((r) => r.cedula);
      const { rows: existingStudents } = await client.query(
        'SELECT cedula FROM students WHERE cedula = ANY($1::varchar[])',
        [cedulas]
      );
      const existingSet = new Set(existingStudents.map((r) => r.cedula));

      const { rows: existingUsers } = await client.query(
        'SELECT username FROM users WHERE username = ANY($1::varchar[])',
        [cedulas]
      );
      const existingUserSet = new Set(existingUsers.map((r) => r.username));

      for (const r of validRows) {
        await client.query(
          `INSERT INTO students (cedula, nombres, apellidos, seccion, email_representante, telefono_representante, nombre_representante)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (cedula) DO UPDATE SET
             nombres = EXCLUDED.nombres,
             apellidos = EXCLUDED.apellidos,
             seccion = EXCLUDED.seccion,
             email_representante = EXCLUDED.email_representante,
             telefono_representante = EXCLUDED.telefono_representante,
             nombre_representante = EXCLUDED.nombre_representante`,
          [r.cedula, r.nombres, r.apellidos, r.seccion, r.email, r.telefono, r.nombreRep]
        );

        if (existingSet.has(r.cedula)) results.updated++;
        else results.inserted++;

        // Solo generar hash para usuarios nuevos (evita sobrescribir contraseñas cambiadas por representantes)
        if (!existingUserSet.has(r.cedula)) {
          const hashedPassword = await bcrypt.hash(r.cedula, 10);
          await client.query(
            `INSERT INTO users (username, password, role)
             VALUES ($1, $2, 'representante')
             ON CONFLICT (username) DO NOTHING`,
            [r.cedula, hashedPassword]
          );
        }
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    return results;
  }
}

module.exports = Student;
