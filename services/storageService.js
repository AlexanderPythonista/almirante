const fs = require('fs');
const path = require('path');

const LOCAL_INCIDENCIAS_DIR = path.resolve(__dirname, '../incidencias-generadas');

function isSupabaseStorageEnabled() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function getBucketName() {
  return process.env.SUPABASE_STORAGE_BUCKET || 'incidencias';
}

function normalizeRelativePath(relPath) {
  const cleaned = String(relPath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  const segments = cleaned.split('/').filter((seg) => seg && seg !== '.' && seg !== '..');
  return segments.join('/');
}

function encodeStoragePath(relPath) {
  return normalizeRelativePath(relPath)
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

async function uploadToSupabase(relPath, buffer, contentType) {
  const baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = getBucketName();
  const encodedPath = encodeStoragePath(relPath);

  const response = await fetch(`${baseUrl}/storage/v1/object/${bucket}/${encodedPath}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body: buffer,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Supabase Storage upload failed (${response.status}): ${text}`);
  }
}

async function downloadFromSupabase(relPath) {
  const baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = getBucketName();
  const encodedPath = encodeStoragePath(relPath);

  const response = await fetch(`${baseUrl}/storage/v1/object/${bucket}/${encodedPath}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
    },
  });

  if (response.status === 404 || response.status === 400) {
    return null;
  }
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Supabase Storage download failed (${response.status}): ${text}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

function resolveSafeLocalPath(relPath) {
  const normalized = normalizeRelativePath(relPath);
  if (!normalized) return null;
  const resolved = path.resolve(LOCAL_INCIDENCIAS_DIR, normalized);
  if (!resolved.startsWith(LOCAL_INCIDENCIAS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

async function saveDocument(relPath, bufferOrString, contentType) {
  const buffer = Buffer.isBuffer(bufferOrString)
    ? bufferOrString
    : Buffer.from(bufferOrString, 'utf8');
  const safeRelative = normalizeRelativePath(relPath);

  if (isSupabaseStorageEnabled()) {
    await uploadToSupabase(safeRelative, buffer, contentType);
    return safeRelative;
  }

  const fullPath = resolveSafeLocalPath(safeRelative);
  if (!fullPath) throw new Error('Ruta de archivo inválida');
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, buffer);
  return safeRelative;
}

async function readDocument(relPath) {
  const safeRelative = normalizeRelativePath(relPath);
  if (!safeRelative) return null;

  if (isSupabaseStorageEnabled()) {
    const remoteBuffer = await downloadFromSupabase(safeRelative);
    if (remoteBuffer) return remoteBuffer;
  }

  const fullPath = resolveSafeLocalPath(safeRelative);
  if (fullPath && fs.existsSync(fullPath)) {
    return fs.readFileSync(fullPath);
  }
  return null;
}

function listLegacyLocalFiles(seccion, nombreApellido) {
  if (!fs.existsSync(LOCAL_INCIDENCIAS_DIR)) return [];
  const results = [];
  try {
    const years = fs
      .readdirSync(LOCAL_INCIDENCIAS_DIR)
      .filter((f) => fs.statSync(path.join(LOCAL_INCIDENCIAS_DIR, f)).isDirectory());
    for (const year of years) {
      const yearPath = path.join(LOCAL_INCIDENCIAS_DIR, year);
      const months = fs
        .readdirSync(yearPath)
        .filter((f) => fs.statSync(path.join(yearPath, f)).isDirectory());
      for (const month of months) {
        const alumnoPath = path.join(yearPath, month, seccion, nombreApellido);
        if (!fs.existsSync(alumnoPath) || !fs.statSync(alumnoPath).isDirectory()) continue;
        const files = fs.readdirSync(alumnoPath);
        for (const file of files) {
          const ext = path.extname(file).toLowerCase();
          if (ext === '.pdf' || ext === '.doc') {
            results.push({
              nombre: file,
              tipo: ext === '.pdf' ? 'pdf' : 'word',
              ruta: normalizeRelativePath(path.relative(LOCAL_INCIDENCIAS_DIR, path.join(alumnoPath, file))),
            });
          }
        }
      }
    }
  } catch (err) {
    console.error('Error escaneando carpeta local de incidencias:', err.message);
  }
  return results;
}

module.exports = {
  LOCAL_INCIDENCIAS_DIR,
  isSupabaseStorageEnabled,
  normalizeRelativePath,
  saveDocument,
  readDocument,
  listLegacyLocalFiles,
};
