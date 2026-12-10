const { getNombreMes } = require('../utils/helpers');
const storageService = require('./storageService');
const pool = require('../config/db');

// Mapeo de caracteres UTF-8 comunes en español a WinAnsi (PDF estándar sin fuentes externas)
const WIN_ANSI_EXTRAS = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87,
  'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97,
  '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
};

function encodePdfString(text) {
  const bytes = [];
  for (const ch of String(text || '')) {
    const code = ch.charCodeAt(0);
    if (ch === '\\' || ch === '(' || ch === ')') {
      bytes.push(0x5c, code);
    } else if (code >= 0x20 && code <= 0x7e) {
      bytes.push(code);
    } else if (code >= 0xa0 && code <= 0xff) {
      bytes.push(code);
    } else if (WIN_ANSI_EXTRAS[ch] !== undefined) {
      bytes.push(WIN_ANSI_EXTRAS[ch]);
    } else {
      bytes.push(0x3f); // '?'
    }
  }
  return Buffer.from(bytes).toString('latin1');
}

function wrapText(text, maxChars) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function buildOfficialPdfBuffer({ alumno, incidenciasOrdenadas, profesorNombre, fechaFormateada }) {
  // Página tamaño Carta: 612 x 792 pt
  const PAGE_W = 612;
  const PAGE_H = 792;
  const MARGIN_X = 64;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;

  const ops = [];
  let y = PAGE_H - 64;

  const pushText = (text, x, yPos, font = 'F1', size = 11) => {
    ops.push(`BT /${font} ${size} Tf ${x.toFixed(1)} ${yPos.toFixed(1)} Td (${encodePdfString(text)}) Tj ET`);
  };

  const pushCentered = (text, yPos, font = 'F2', size = 12) => {
    const estWidth = String(text).length * size * 0.52;
    const x = Math.max(MARGIN_X, (PAGE_W - estWidth) / 2);
    pushText(text, x, yPos, font, size);
  };

  const pushRule = (yPos) => {
    ops.push(`0.8 w ${MARGIN_X} ${yPos.toFixed(1)} m ${(PAGE_W - MARGIN_X).toFixed(1)} ${yPos.toFixed(1)} l S`);
  };

  // Membrete institucional
  pushCentered('REPÚBLICA BOLIVARIANA DE VENEZUELA', y, 'F2', 13); y -= 18;
  pushCentered('MINISTERIO DEL PODER POPULAR PARA LA EDUCACIÓN', y, 'F2', 11); y -= 16;
  pushCentered('U.E.P. ALMIRANTE JOSÉ PRUDENCIO PADILLA', y, 'F2', 12); y -= 16;
  pushCentered('Código de la Institución: 1519  |  La California Norte, Edo. Miranda', y, 'F1', 10); y -= 15;
  pushCentered(`La California, ${fechaFormateada}`, y, 'F1', 10); y -= 14;
  pushRule(y); y -= 28;

  pushCentered('REGISTRO DE INCIDENCIAS ESCOLARES', y, 'F2', 15); y -= 26;

  // Datos principales
  const seccion = alumno.seccion || '';
  const articulosStr = incidenciasOrdenadas.map((inc) => `Artículo ${inc.articulo}`).join(', ');
  const campos = [
    ['Docente:', profesorNombre],
    ['Estudiante:', `${alumno.nombres} ${alumno.apellidos}`],
    ['Cédula:', alumno.cedula],
    ['Año y Sección:', `${seccion.charAt(0)}° - Sección ${seccion.charAt(1) || ''}`],
    ['Representante:', alumno.nombre_representante || 'No registrado'],
    ['Correo del Responsable:', alumno.email_representante || 'No registrado'],
    ['Teléfono del Responsable:', alumno.telefono_representante || 'No registrado'],
    ['Asunto:', `Incumplimiento de ${articulosStr}`],
  ];

  for (const [label, value] of campos) {
    pushText(label, MARGIN_X, y, 'F2', 11);
    const wrapped = wrapText(value, 60);
    for (let i = 0; i < wrapped.length; i++) {
      pushText(wrapped[i], MARGIN_X + 150, y, 'F1', 11);
      y -= 16;
    }
  }

  y -= 10;
  pushText('El mencionado estudiante ha incurrido en las siguientes faltas:', MARGIN_X, y, 'F1', 11);
  y -= 18;

  for (const inc of incidenciasOrdenadas) {
    const nivel = inc.articulo <= 30 ? 'LEVE' : inc.articulo <= 90 ? 'MEDIA' : 'GRAVE';
    const bulletLines = wrapText(`• Artículo ${inc.articulo} (${nivel}): ${inc.descripcion}`, 78);
    for (const line of bulletLines) {
      if (y < 140) break;
      pushText(line, MARGIN_X + 14, y, 'F1', 10.5);
      y -= 15;
    }
  }

  y -= 12;
  const notaLegal =
    'Según lo establecido en los Acuerdos de Paz y Convivencia Escolar, el incumplimiento de estos deberes será objeto de atención y control por parte del docente Orientador, la Coordinación respectiva y la Dirección, y presentado en su oportunidad ante el Consejo de Protección.';
  for (const line of wrapText(notaLegal, 82)) {
    if (y < 120) break;
    pushText(line, MARGIN_X, y, 'F1', 10.5);
    y -= 15;
  }

  // Firmas
  const sigY = Math.min(y - 45, 130);
  ops.push(`0.8 w ${MARGIN_X + 10} ${sigY} m ${MARGIN_X + 200} ${sigY} l S`);
  ops.push(`0.8 w ${PAGE_W - MARGIN_X - 200} ${sigY} m ${PAGE_W - MARGIN_X - 10} ${sigY} l S`);
  pushText('Firma del profesor(a)', MARGIN_X + 52, sigY - 15, 'F1', 10);
  pushText('Firma del estudiante', PAGE_W - MARGIN_X - 155, sigY - 15, 'F1', 10);

  const streamContent = ops.join('\n');
  const streamBytes = Buffer.from(streamContent, 'latin1');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  let body = '';
  const offsets = [0];
  let currentOffset = Buffer.byteLength(header, 'latin1');

  for (const obj of objects) {
    offsets.push(currentOffset);
    body += obj;
    currentOffset += Buffer.byteLength(obj, 'latin1');
  }

  const xrefOffset = currentOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(header + body + xref + trailer, 'latin1');
}

function escapeDocHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildWordHtml({ alumno, incidenciasOrdenadas, profesorNombre, fechaFormateada }) {
  const seccion = alumno.seccion || '';
  const articulosStr = incidenciasOrdenadas.map((inc) => `Artículo ${inc.articulo}`).join(', ');
  const descripcionesStr = incidenciasOrdenadas
    .map((inc) => `violación del Art. ${inc.articulo} (${escapeDocHtml(inc.descripcion)})`)
    .join('; ');
  const listaFaltas = incidenciasOrdenadas
    .map((inc) => `<li><strong>Artículo ${inc.articulo}:</strong> ${escapeDocHtml(inc.descripcion)}</li>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><title>Registro de Incidencias</title>
<style>
  body { font-family: 'Times New Roman', Times, serif; margin: 2.5cm; font-size: 12pt; }
  .membrete { text-align: center; margin-bottom: 30px; }
  .membrete h2 { margin: 5px 0; font-size: 14pt; }
  .linea { border-top: 1px solid #000; margin: 15px 0; }
  .titulo { text-align: center; font-size: 16pt; font-weight: bold; margin: 30px 0 20px; text-decoration: underline; }
  .campo { margin: 12px 0; }
  .campo strong { font-weight: bold; display: inline-block; width: 190px; }
  .asunto { margin: 20px 0; text-align: justify; }
  .faltas-list { margin: 15px 0 15px 30px; }
  .firmas { margin-top: 50px; display: flex; justify-content: space-between; }
  .firma { text-align: center; width: 45%; }
  .firma .linea-firma { border-top: 1px solid #000; margin: 30px 0 5px; width: 80%; display: inline-block; }
</style>
</head>
<body>
  <div class="membrete">
    <h2>REPÚBLICA BOLIVARIANA DE VENEZUELA</h2>
    <h2>MINISTERIO DEL PODER POPULAR PARA LA EDUCACIÓN</h2>
    <h2>U.E.P. ALMIRANTE JOSÉ PRUDENCIO PADILLA</h2>
    <p>Inscrita en el Núm. 01 del Poder Popular para la Educación</p>
    <p>Código de la Institución: 1519</p>
    <p>La California, ${escapeDocHtml(fechaFormateada)}</p>
  </div>
  <div class="linea"></div>
  <div class="titulo">REGISTRO DE INCIDENCIAS</div>
  <div class="campo"><strong>Docente:</strong> ${escapeDocHtml(profesorNombre)}</div>
  <div class="campo"><strong>Estudiante(s):</strong> ${escapeDocHtml(alumno.nombres)} ${escapeDocHtml(alumno.apellidos)}</div>
  <div class="campo"><strong>Cédula:</strong> ${escapeDocHtml(alumno.cedula)}</div>
  <div class="campo"><strong>Correo del Responsable:</strong> ${escapeDocHtml(alumno.email_representante)}</div>
  <div class="campo"><strong>Teléfono del Responsable:</strong> ${escapeDocHtml(alumno.telefono_representante || 'No registrado')}</div>
  <div class="campo"><strong>Nombre del Representante:</strong> ${escapeDocHtml(alumno.nombre_representante || 'No registrado')}</div>
  <div class="campo"><strong>Año:</strong> ${escapeDocHtml(seccion.charAt(0))}° <strong>Sección:</strong> ${escapeDocHtml(seccion.charAt(1))}</div>
  <div class="campo"><strong>Asunto:</strong> Incumplimiento de ${escapeDocHtml(articulosStr)}</div>
  <div class="asunto">
    <p>El mencionado estudiante ha incurrido en las siguientes faltas:</p>
    <ul class="faltas-list">${listaFaltas}</ul>
    <p>${descripcionesStr}.</p>
    <p>Según lo establecido en los artículos correspondientes de los Acuerdos de Paz y Convivencia Escolar, estas faltas se clasifican como
    ${incidenciasOrdenadas.map((inc) => (inc.articulo <= 30 ? 'LEVE' : inc.articulo <= 90 ? 'MEDIA' : 'GRAVE')).join(', ')}. Se procederá según lo estipulado para las mismas.</p>
    <p>El incumplimiento de estos acuerdos será objeto de atención y control por parte del docente Orientador, el Coordinador respectivo y la Dirección, y presentados en su oportunidad al Consejo de Protección.</p>
  </div>
  <div class="firmas">
    <div class="firma"><div class="linea-firma"></div><p>Firma del profesor(a)</p></div>
    <div class="firma"><div class="linea-firma"></div><p>Firma del estudiante</p></div>
  </div>
</body>
</html>`;
}

async function generarDocumentos(alumno, incidenciasArray, profesorNombre) {
  const incidenciasOrdenadas = [...incidenciasArray].sort((a, b) => a.articulo - b.articulo);
  const hoy = new Date();
  const dia = hoy.getDate();
  const mesLetras = getNombreMes(hoy.getMonth() + 1);
  const anio = hoy.getFullYear();
  const fechaFormateada = `${dia} de ${mesLetras} de ${anio}`;
  const fechaISO = hoy.toISOString().slice(0, 10);
  const seccion = alumno.seccion || 'SN';
  const nombreApellido = `${alumno.nombres}${alumno.apellidos}`.replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ]/g, '');

  const horaPart = `${hoy.getHours().toString().padStart(2, '0')}-${hoy
    .getMinutes()
    .toString()
    .padStart(2, '0')}-${hoy.getSeconds().toString().padStart(2, '0')}`;
  const nombreBase = `Registro_Incidencia_${seccion}_${nombreApellido}_${fechaISO}_${horaPart}`;
  const folderPrefix = `${anio}/${mesLetras}/${seccion}/${nombreApellido}`;

  const wordRelative = `${folderPrefix}/${nombreBase}.doc`;
  const pdfRelative = `${folderPrefix}/${nombreBase}.pdf`;

  const wordHtml = buildWordHtml({ alumno, incidenciasOrdenadas, profesorNombre, fechaFormateada });
  const pdfBuffer = buildOfficialPdfBuffer({ alumno, incidenciasOrdenadas, profesorNombre, fechaFormateada });

  const [savedWordPath, savedPdfPath] = await Promise.all([
    storageService.saveDocument(wordRelative, wordHtml, 'application/msword'),
    storageService.saveDocument(pdfRelative, pdfBuffer, 'application/pdf'),
  ]);

  // Registrar en tabla incident_documents para consultas O(1) en Supabase y local
  await pool.query(
    `INSERT INTO incident_documents (student_cedula, nombre, tipo, ruta)
     VALUES ($1, $2, 'word', $3), ($1, $4, 'pdf', $5)
     ON CONFLICT (ruta) DO NOTHING`,
    [alumno.cedula, `${nombreBase}.doc`, savedWordPath, `${nombreBase}.pdf`, savedPdfPath]
  );

  return {
    wordRelative: savedWordPath,
    pdfRelative: savedPdfPath,
  };
}

module.exports = { generarDocumentos };
