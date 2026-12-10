const express = require('express');
const router = express.Router();

const auth = require('../middlewares/auth');
const authController = require('../controllers/authController');
const studentController = require('../controllers/studentController');
const incidentController = require('../controllers/incidentController');
const userController = require('../controllers/userController');
const productController = require('../controllers/productController');
const documentController = require('../controllers/documentController');
const incidenciasPredefinidas = require('../utils/incidenciasPredefinidas');

const authRateLimiter = auth.createRateLimiter({
  windowMs: 60 * 1000,
  max: 15,
  message: 'Demasiados intentos. Por favor espera un minuto.',
});

// Salud del servicio
router.get('/health', (req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// Autenticación y sesión
router.get('/me', authController.me);
router.post('/login', authRateLimiter, authController.login);
router.post('/logout', authController.logout);
router.post('/forgot-password', authRateLimiter, authController.forgotPassword);
router.get('/ping', authController.ping);

// Data combinada (filtrada automáticamente por rol en el controlador)
router.get('/data', auth.requireAuth, studentController.getFullData);

// Estudiantes
router.get('/students', auth.requireAuth, studentController.getStudents);
router.post('/students', auth.requireRole('admin', 'profesor'), studentController.addStudent);
router.post('/students/bulk', auth.requireRole('admin'), studentController.bulkAddStudents);

// Incidencias
router.get('/incidents', auth.requireAuth, incidentController.getIncidents);
router.post('/incidents', auth.requireRole('admin', 'profesor'), incidentController.addIncidents);
router.delete('/incidents/:id', auth.requireRole('admin'), incidentController.deleteIncident);
router.get('/incidents/student/:cedula', auth.requireAuth, incidentController.getIncidentsByStudent);
router.get('/historial-incidencias', auth.requireRole('admin'), incidentController.getHistory);

// Usuarios (profesores)
router.get('/users', auth.requireRole('admin'), userController.getUsers);
router.post('/users', auth.requireRole('admin'), userController.addUser);
router.get('/profesores', auth.requireRole('admin'), userController.getProfesores);
router.put('/profesores/:id', auth.requireRole('admin'), userController.updateProfesor);

// Catálogo escolar
router.get('/productos', productController.getProducts);
router.post('/productos', auth.requireRole('admin'), productController.addProduct);
router.put('/productos/:id', auth.requireRole('admin'), productController.updateProduct);
router.delete('/productos/:id', auth.requireRole('admin'), productController.deleteProduct);

// Documentos generados (PDF / Word)
router.get('/download', auth.requireAuth, documentController.downloadFile);
router.get('/documentos/:cedula', auth.requireAuth, documentController.getDocumentos);

// Incidencias predefinidas
router.get('/incidencias-predefinidas', auth.requireRole('admin', 'profesor'), (req, res) => {
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.json(incidenciasPredefinidas);
});

module.exports = router;
