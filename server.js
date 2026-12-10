const app = require('./app');
const { initDatabase } = require('./config/initDb');

const PORT = process.env.PORT || 3000;

initDatabase()
  .then(() => {
    console.log('✅ Base de datos inicializada correctamente');
    app.listen(PORT, () => {
      console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('❌ Error al inicializar la base de datos:', err);
    process.exit(1);
  });
