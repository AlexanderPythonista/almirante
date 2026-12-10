const express = require('express');
const router = express.Router();
const path = require('path');

const PUBLIC_DIR = path.join(__dirname, '../public');

router.get('/', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

router.get('/incidencias', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'incidencias.html'));
});

router.get('/shop', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'catalogo.html'));
});

router.get('/catalogo', (req, res) => {
  res.redirect(301, '/shop');
});

module.exports = router;
