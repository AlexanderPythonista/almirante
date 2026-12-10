const { Pool } = require('pg');
const pool = new Pool({
    user: '',
    password: '',
    host: 'localhost',
    database: '',
    port: 5432,
});
(async () => {
    const students = await pool.query('SELECT * FROM students');
    console.log('Students:', students.rows);
    const incidents = await pool.query('SELECT * FROM incidents');
    console.log('Incidents:', incidents.rows);
    const users = await pool.query('SELECT * FROM users');
    console.log('Users:', users.rows);
    await pool.end();
})();