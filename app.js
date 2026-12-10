require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const { attachSession } = require('./middlewares/auth');
const { initDatabase } = require('./config/initDb');
const apiRoutes = require('./routes/api');
const viewRoutes = require('./routes/views');

const app = express();
const PUBLIC_DIR = path.join(__dirname, 'public');

// Necesario detrás de Vercel / reverse proxies para cookies Secure
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Cabeceras de seguridad
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// CORS flexible para desarrollo local y dominio de producción en Vercel
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.length === 0) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('Origen no permitido por CORS'));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(attachSession);

// Archivos estáticos con caché optimizada para rendimiento
app.use(
  express.static(PUBLIC_DIR, {
    etag: true,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      } else if (/\.(css|js|svg|png|jpg|jpeg|webp|ico)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
      }
    },
  })
);

// Inicialización perezosa de BD para rutas API (ideal para Vercel Serverless)
app.use('/api', async (req, res, next) => {
  if (req.path === '/health') return next();
  try {
    await initDatabase();
    return next();
  } catch (err) {
    console.error('❌ Error inicializando BD:', err.message);
    return res.status(500).json({ error: 'Error de conexión con la base de datos' });
  }
});

// Rutas
app.use('/api', apiRoutes);
app.use('/', viewRoutes);

// Manejador 404
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Endpoint no encontrado' });
  }
  return res.status(404).sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

module.exports = app;
