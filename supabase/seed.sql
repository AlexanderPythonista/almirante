-- =============================================================================
-- Datos iniciales del catálogo para Supabase
-- =============================================================================

INSERT INTO productos (nombre, categoria, precio, stock, imagen, es_imagen)
VALUES
  ('ESCUDO', 'accesorio', 9.00, 40, '/img/brand/escudo.png', TRUE),
  ('ANCLAS', 'accesorio', 9.00, 40, '/img/productos/ancla.jpg', TRUE),
  ('DISTINTIVO', 'accesorio', 9.00, 40, 'fas fa-award', FALSE),
  ('PORTANOMBRE', 'accesorio', 11.00, 40, 'fas fa-id-badge', FALSE),
  ('CAMISA A', 'uniforme', 18.00, 40, '/img/productos/chemiseazul.png', TRUE),
  ('CAMISA B', 'uniforme', 20.00, 40, '/img/productos/chemisebeige.jpeg', TRUE),
  ('PANTALON', 'uniforme', 24.00, 40, '/img/productos/gabardina.png', TRUE),
  ('FALDA', 'uniforme', 15.00, 40, '/img/productos/falda.png', TRUE),
  ('FRANELA', 'uniforme', 14.00, 40, '/img/productos/deporte.png', TRUE),
  ('GORRA', 'uniforme', 12.00, 40, 'fas fa-hat-cowboy', FALSE),
  ('CORREA', 'uniforme', 7.00, 40, 'fas fa-grip-lines', FALSE),
  ('MONO', 'uniforme', 18.00, 40, 'fas fa-running', FALSE),
  ('MONERA', 'accesorio', 5.00, 40, 'fas fa-circle-notch', FALSE),
  ('INSIGNIA', 'accesorio', 5.00, 40, 'fas fa-shield-alt', FALSE),
  ('ESCUDO PEQUEÑO', 'accesorio', 5.00, 40, '/img/brand/escudo.png', TRUE),
  ('LAURELES', 'accesorio', 16.00, 40, 'fas fa-medal', FALSE)
ON CONFLICT (nombre) DO NOTHING;

-- Nota: Los usuarios iniciales (admin/admin, profesor/profesor) se crean de forma
-- automática e idempotente la primera vez que arranca el servidor mediante initDb.js
-- con contraseñas cifradas con bcrypt. Recuerda cambiar las contraseñas por defecto
-- tras el primer inicio de sesión en producción.
