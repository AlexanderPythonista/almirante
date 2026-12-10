# Guía de Migración a Supabase + Vercel

Esta guía explica paso a paso cómo desplegar el sistema completo de la **U.E.P. Almirante José Prudencio Padilla** usando **Supabase** (PostgreSQL + Storage) y **Vercel** (Frontend estático + API Serverless + Webhook de Telegram).

---

## 1. Configurar Supabase

1. Crea un proyecto nuevo en [Supabase](https://supabase.com/).
2. Ve a **SQL Editor** y ejecuta el contenido completo de [`supabase/schema.sql`](supabase/schema.sql).
3. Luego ejecuta [`supabase/seed.sql`](supabase/seed.sql) para cargar los 16 productos oficiales del catálogo.
4. Ve a **Storage** → **Create a new bucket**:
   - Nombre: `incidencias`
   - Tipo: **Private** (recomendado, el backend valida permisos de rol/cédula antes de servir los PDFs y Word).
5. Obtén tus credenciales en **Project Settings**:
   - **Database → Connection string (URI)**: selecciona el modo **Transaction pooler (puerto 6543)** y copia la URL como `DATABASE_URL`.
   - **API**: copia `Project URL` (`SUPABASE_URL`) y `service_role` secret (`SUPABASE_SERVICE_ROLE_KEY`).

---

## 2. Desplegar en Vercel

1. Sube el proyecto a GitHub / GitLab / Bitbucket (el archivo `.gitignore` ya protege `.env`, `node_modules/` e `incidencias-generadas/`).
2. Importa el repositorio en [Vercel](https://vercel.com/new) con **Framework Preset: Other**.
3. Configura las siguientes **Environment Variables** en Vercel (Production y Preview):
   - `DATABASE_URL`: URI del Transaction Pooler de Supabase
   - `DB_SSL`: `true`
   - `SUPABASE_URL`: URL de tu proyecto Supabase
   - `SUPABASE_SERVICE_ROLE_KEY`: clave `service_role` de Supabase
   - `SUPABASE_STORAGE_BUCKET`: `incidencias`
   - `SESSION_SECRET`: cadena aleatoria segura (ej. 64 caracteres hex)
   - `SESSION_MAX_AGE_MINUTES`: `30`
   - `ALLOWED_ORIGINS`: `https://tu-proyecto.vercel.app`
   - `TELEGRAM_BOT_TOKEN`: token de `@BotFather`
   - `TELEGRAM_BOT_USERNAME`: nombre del bot sin `@`
   - `TELEGRAM_WEBHOOK_SECRET`: secreto aleatorio para el webhook
   - `DEFAULT_ADMIN_PASSWORD`: contraseña inicial segura para `admin`
   - `DEFAULT_PROF_PASSWORD`: contraseña inicial segura para `profesor`
4. Haz clic en **Deploy**.
5. Actualiza las URLs canónicas de [`public/sitemap.xml`](public/sitemap.xml) con tu dominio real de Vercel.

---

## 3. Activar el Bot de Telegram en modo Webhook (Vercel)

En Vercel no se ejecutan procesos permanentes (`bot.launch()`), por lo que el bot usa el endpoint serverless `POST /api/telegram-webhook` con sesiones persistentes en PostgreSQL (`bot_sessions`).

Una vez desplegado en Vercel, registra el webhook ejecutando esta petición una sola vez (reemplaza `<TOKEN>`, `<TU_DOMINIO>` y `<SECRET>`):

```bash
curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<TU_DOMINIO>/api/telegram-webhook",
    "secret_token": "<SECRET>"
  }'
```

---

## 4. Ejecución local

- Servidor web y API: `npm start` (o `npm run dev`)
- Bot de Telegram local (polling): `npm run bot`
