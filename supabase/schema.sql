-- =============================================================================
-- Esquema PostgreSQL para Supabase - U.E.P. Almirante José Prudencio Padilla
-- Ejecutar en Supabase SQL Editor antes del primer despliegue en Vercel
-- =============================================================================

-- 1. Tabla de estudiantes
CREATE TABLE IF NOT EXISTS students (
  cedula VARCHAR(20) PRIMARY KEY,
  nombres VARCHAR(100) NOT NULL,
  apellidos VARCHAR(100) NOT NULL,
  seccion VARCHAR(5) NOT NULL,
  email_representante VARCHAR(150) NOT NULL DEFAULT 'NO EMAIL',
  telefono_representante VARCHAR(20),
  nombre_representante VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_seccion
  ON students (seccion, apellidos, nombres);

-- 2. Tabla de incidencias
CREATE TABLE IF NOT EXISTS incidents (
  id BIGSERIAL PRIMARY KEY,
  student_cedula VARCHAR(20) NOT NULL REFERENCES students(cedula) ON DELETE CASCADE,
  articulo INTEGER NOT NULL,
  descripcion TEXT NOT NULL,
  fecha DATE NOT NULL,
  color VARCHAR(10) NOT NULL CHECK (color IN ('green', 'orange', 'red')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  profesor_nombre VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incidents_student_active
  ON incidents (student_cedula, active);

CREATE INDEX IF NOT EXISTS idx_incidents_created_at
  ON incidents (created_at DESC);

-- 3. Tabla de usuarios (autenticación)
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('profesor', 'admin', 'representante')),
  token_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role
  ON users (role);

-- 4. Tabla de productos (catálogo escolar)
CREATE TABLE IF NOT EXISTS productos (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE,
  categoria VARCHAR(20) NOT NULL CHECK (categoria IN ('uniforme', 'libro', 'accesorio')),
  precio DECIMAL(10, 2) NOT NULL CHECK (precio >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  imagen VARCHAR(200) NOT NULL,
  es_imagen BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tabla de documentos generados (registro rápido para Supabase Storage y local)
CREATE TABLE IF NOT EXISTS incident_documents (
  id BIGSERIAL PRIMARY KEY,
  student_cedula VARCHAR(20) NOT NULL REFERENCES students(cedula) ON DELETE CASCADE,
  nombre VARCHAR(255) NOT NULL,
  tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('pdf', 'word')),
  ruta TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incident_documents_cedula
  ON incident_documents (student_cedula, created_at DESC);

-- 6. Recuperación de contraseña (deep links de Telegram)
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id SERIAL PRIMARY KEY,
  cedula VARCHAR(20) NOT NULL,
  token VARCHAR(64) NOT NULL UNIQUE,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_token
  ON password_reset_tokens (token) WHERE used = FALSE;

-- 7. Códigos numéricos de verificación (Telegram Bot)
CREATE TABLE IF NOT EXISTS password_resets (
  id SERIAL PRIMARY KEY,
  cedula VARCHAR(20) NOT NULL,
  code VARCHAR(6) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_resets_cedula_code
  ON password_resets (cedula, code);

-- 8. Sesiones persistentes del Bot de Telegram (compatible con Vercel Serverless)
CREATE TABLE IF NOT EXISTS bot_sessions (
  session_key VARCHAR(100) PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
