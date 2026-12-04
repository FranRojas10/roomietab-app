const express = require('express');
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

const app = express();
const PORT = process.env.PORT || 3001;
const DB_FILE = path.join(__dirname, 'roomietab.db');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let db;

// Guardar cambios de memoria al archivo fisico roomietab.db
function guardarDB() {
  const data = db.export();
  fs.writeFileSync(DB_FILE, Buffer.from(data));
}

// Helper para consultas SELECT
function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

async function iniciarServidor() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_FILE)) {
    const fileBuffer = fs.readFileSync(DB_FILE);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      rol TEXT NOT NULL CHECK(rol IN ('Admin', 'Roomie', 'Invitado')),
      habitacion TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cuotas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      concepto TEXT NOT NULL,
      monto_total INTEGER NOT NULL,
      monto_pagado INTEGER NOT NULL DEFAULT 0,
      categoria TEXT NOT NULL CHECK(categoria IN ('LUZ', 'AGUA', 'RENTA')),
      tipo_gasto TEXT NOT NULL CHECK(tipo_gasto IN ('Fijo', 'Variable', 'Urgente')),
      division TEXT NOT NULL CHECK(division IN ('Equitativa', 'Porcentaje', 'MontoExacto')),
      comprobante_tipo TEXT NOT NULL CHECK(comprobante_tipo IN ('SinImagen', 'ConImagen', 'PDF')),
      comprobante_archivo TEXT,
      estado TEXT NOT NULL DEFAULT 'PENDIENTE' CHECK(estado IN ('PENDIENTE', 'ABONO_PARCIAL', 'PAGADA')),
      creado_por INTEGER NOT NULL,
      fecha_registro TEXT NOT NULL,
      FOREIGN KEY (creado_por) REFERENCES usuarios(id)
    );

    CREATE TABLE IF NOT EXISTS divisiones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cuota_id INTEGER NOT NULL,
      usuario_id INTEGER NOT NULL,
      monto_asignado REAL NOT NULL,
      monto_cubierto REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (cuota_id) REFERENCES cuotas(id) ON DELETE CASCADE,
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    );

    CREATE TABLE IF NOT EXISTS pagos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cuota_id INTEGER NOT NULL,
      usuario_id INTEGER NOT NULL,
      monto REAL NOT NULL,
      archivo_comprobante TEXT NOT NULL,
      fecha_pago TEXT NOT NULL,
      FOREIGN KEY (cuota_id) REFERENCES cuotas(id) ON DELETE CASCADE,
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    );
  `);

  inicializarDatos();
  guardarDB();

  app.listen(PORT, () => {
    console.log(`RoomieTab corriendo en http://localhost:${PORT}`);
    console.log(`Base de datos SQLite guardada en: ${DB_FILE}`);
  });
}

function inicializarDatos() {
  const count = queryOne('SELECT COUNT(*) AS total FROM usuarios');
  if (!count || count.total === 0) {
    db.run("INSERT INTO usuarios (nombre, rol, habitacion) VALUES ('Francisco Rojas', 'Admin', 'Recamara Principal')");
    db.run("INSERT INTO usuarios (nombre, rol, habitacion) VALUES ('Diego Verduzco', 'Roomie', 'Recamara Sur')");
    db.run("INSERT INTO usuarios (nombre, rol, habitacion) VALUES ('Sofia Rebeca', 'Roomie', 'Recamara Norte')");
    db.run("INSERT INTO usuarios (nombre, rol, habitacion) VALUES ('Mateo Silva', 'Invitado', 'Estancia Temporal')");

    db.run(`INSERT INTO cuotas (concepto, monto_total, monto_pagado, categoria, tipo_gasto, division, comprobante_tipo, comprobante_archivo, estado, creado_por, fecha_registro)
            VALUES ('ReciboCFE', 600, 200, 'LUZ', 'Variable', 'Equitativa', 'PDF', 'recibo_cfe_bimestral.pdf', 'ABONO_PARCIAL', 1, '2026-11-20')`);
    db.run(`INSERT INTO cuotas (concepto, monto_total, monto_pagado, categoria, tipo_gasto, division, comprobante_tipo, comprobante_archivo, estado, creado_por, fecha_registro)
            VALUES ('ReciboSIAPA', 240, 0, 'AGUA', 'Fijo', 'Equitativa', 'ConImagen', 'boleta_siapa.jpg', 'PENDIENTE', 1, '2026-11-22')`);
    db.run(`INSERT INTO cuotas (concepto, monto_total, monto_pagado, categoria, tipo_gasto, division, comprobante_tipo, comprobante_archivo, estado, creado_por, fecha_registro)
            VALUES ('CuotaMantenimiento', 960, 960, 'RENTA', 'Fijo', 'Equitativa', 'PDF', 'comprobante_renta.pdf', 'PAGADA', 1, '2026-11-05')`);

    // Divisiones iniciales entre los 3 residentes (1: Francisco, 2: Diego, 3: Sofia)
    db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (1, 1, 200, 200)');
    db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (1, 2, 200, 0)');
    db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (1, 3, 200, 0)');

    db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (2, 1, 80, 0)');
    db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (2, 2, 80, 0)');
    db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (2, 3, 80, 0)');

    db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (3, 1, 320, 320)');
    db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (3, 2, 320, 320)');
    db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (3, 3, 320, 320)');

    // Pagos iniciales en bitacora
    db.run("INSERT INTO pagos (cuota_id, usuario_id, monto, archivo_comprobante, fecha_pago) VALUES (1, 1, 200, 'transferencia_cfe_francisco.pdf', '2026-11-21')");
    db.run("INSERT INTO pagos (cuota_id, usuario_id, monto, archivo_comprobante, fecha_pago) VALUES (3, 1, 320, 'spei_cuota_francisco.pdf', '2026-11-05')");
    db.run("INSERT INTO pagos (cuota_id, usuario_id, monto, archivo_comprobante, fecha_pago) VALUES (3, 2, 320, 'spei_cuota_diego.pdf', '2026-11-05')");
    db.run("INSERT INTO pagos (cuota_id, usuario_id, monto, archivo_comprobante, fecha_pago) VALUES (3, 3, 320, 'spei_cuota_sofia.pdf', '2026-11-05')");
  }
}

// Validacion P4: Analisis de Valores Limite
function validarCuotaDialogo(concepto, monto, categoria) {
  if (typeof concepto !== 'string' || concepto.length < 1 || concepto.length > 20) {
    return { valido: false, error: 'El concepto debe tener entre 1 y 20 caracteres.' };
  }
  if (!/^[A-Za-z]+$/.test(concepto)) {
    return { valido: false, error: 'El concepto solo acepta letras alfabeticas (A-Z, a-z) sin espacios ni simbolos.' };
  }
  const montoNum = Number(monto);
  if (monto === '' || monto === null || monto === undefined || !Number.isInteger(montoNum) || montoNum < 1 || montoNum > 999) {
    return { valido: false, error: 'El monto debe ser un numero entero entre 1 y 999.' };
  }
  if (!['LUZ', 'AGUA', 'RENTA'].includes(categoria)) {
    return { valido: false, error: 'Categoria invalida. Seleccione LUZ, AGUA o RENTA.' };
  }
  return { valido: true };
}

// API REST
app.get('/api/estado', (req, res) => {
  const usuarios = queryAll('SELECT * FROM usuarios');
  const cuotas = queryAll(`
    SELECT c.*, u.nombre AS autor_nombre, u.rol AS autor_rol
    FROM cuotas c
    JOIN usuarios u ON c.creado_por = u.id
    ORDER BY c.id DESC
  `);
  const divisiones = queryAll(`
    SELECT d.*, u.nombre AS usuario_nombre, u.rol AS usuario_rol
    FROM divisiones d
    JOIN usuarios u ON d.usuario_id = u.id
  `);
  const pagos = queryAll(`
    SELECT p.*, u.nombre AS pagador_nombre, c.concepto AS cuota_concepto
    FROM pagos p
    JOIN usuarios u ON p.usuario_id = u.id
    JOIN cuotas c ON p.cuota_id = c.id
    ORDER BY p.id DESC
  `);
  res.json({ usuarios, cuotas, divisiones, pagos });
});

app.post('/api/usuarios', (req, res) => {
  const { actorId, nombre, rol, habitacion } = req.body;
  const actor = queryOne('SELECT * FROM usuarios WHERE id = ?', [actorId]);
  if (!actor || actor.rol !== 'Admin') {
    return res.status(403).json({ error: 'Solo un usuario Admin puede dar de alta integrantes.' });
  }
  if (!nombre || !habitacion || !['Admin', 'Roomie', 'Invitado'].includes(rol)) {
    return res.status(400).json({ error: 'Complete nombre, rol valido y habitacion.' });
  }
  db.run('INSERT INTO usuarios (nombre, rol, habitacion) VALUES (?, ?, ?)', [nombre.trim(), rol, habitacion.trim()]);
  guardarDB();
  res.status(201).json({ mensaje: 'Integrante agregado.' });
});

app.post('/api/cuotas', (req, res) => {
  const { usuarioId, concepto, monto, categoria, tipoGasto, division, comprobanteTipo, comprobanteArchivo, porcentajes } = req.body;
  const usuario = queryOne('SELECT * FROM usuarios WHERE id = ?', [usuarioId]);

  if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado.' });
  if (usuario.rol === 'Invitado') {
    return res.status(403).json({ error: 'Acceso denegado: El rol Invitado solo tiene permisos de consulta.' });
  }

  const validacion = validarCuotaDialogo(concepto, monto, categoria);
  if (!validacion.valido) return res.status(400).json({ error: validacion.error });

  const montoTotal = Number(monto);

  // Validacion de suma en division personalizada (Porcentaje o MontoExacto)
  if (division === 'Porcentaje' && Array.isArray(porcentajes)) {
    const sumaPct = Number(porcentajes[0] || 0) + Number(porcentajes[1] || 0);
    if (sumaPct !== 100) {
      return res.status(400).json({ error: 'Los porcentajes deben sumar exactamente 100%.' });
    }
  }
  if (division === 'MontoExacto' && Array.isArray(porcentajes)) {
    const sumaExacta = Number(porcentajes[0] || 0) + Number(porcentajes[1] || 0);
    if (sumaExacta !== montoTotal) {
      return res.status(400).json({ error: `Los montos exactos deben sumar $${montoTotal}.` });
    }
  }

  const fechaHoy = new Date().toISOString().split('T')[0];
  const archivoFinal = comprobanteTipo === 'SinImagen'
    ? null
    : (comprobanteArchivo || (comprobanteTipo === 'PDF' ? 'comprobante.pdf' : 'evidencia.jpg'));

  db.run(
    `INSERT INTO cuotas (concepto, monto_total, monto_pagado, categoria, tipo_gasto, division, comprobante_tipo, comprobante_archivo, estado, creado_por, fecha_registro)
     VALUES (?, ?, 0, ?, ?, ?, ?, ?, 'PENDIENTE', ?, ?)`,
    [concepto, montoTotal, categoria, tipoGasto || 'Variable', division || 'Equitativa', comprobanteTipo || 'SinImagen', archivoFinal, usuario.id, fechaHoy]
  );

  const nuevaCuota = queryOne('SELECT last_insert_rowid() AS id');
  const cuotaId = nuevaCuota.id;

  const miembros = queryAll("SELECT * FROM usuarios WHERE rol IN ('Admin', 'Roomie')");
  if (division === 'Porcentaje' && Array.isArray(porcentajes) && porcentajes.length >= 2) {
    miembros.forEach((m, idx) => {
      const pct = porcentajes[idx] !== undefined ? Number(porcentajes[idx]) : 0;
      const asignado = Number(((montoTotal * pct) / 100).toFixed(2));
      db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (?, ?, ?, 0)', [cuotaId, m.id, asignado]);
    });
  } else if (division === 'MontoExacto' && Array.isArray(porcentajes) && porcentajes.length >= 2) {
    miembros.forEach((m, idx) => {
      const exacto = porcentajes[idx] !== undefined ? Number(porcentajes[idx]) : 0;
      db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (?, ?, ?, 0)', [cuotaId, m.id, exacto]);
    });
  } else {
    const parte = Number((montoTotal / miembros.length).toFixed(2));
    miembros.forEach((m) => {
      db.run('INSERT INTO divisiones (cuota_id, usuario_id, monto_asignado, monto_cubierto) VALUES (?, ?, ?, 0)', [cuotaId, m.id, parte]);
    });
  }

  guardarDB();
  res.status(201).json({ mensaje: 'Cuota registrada correctamente.', id: cuotaId });
});

app.delete('/api/cuotas/:id', (req, res) => {
  const actorId = Number(req.query.actorId);
  const actor = queryOne('SELECT * FROM usuarios WHERE id = ?', [actorId]);
  if (!actor || actor.rol !== 'Admin') {
    return res.status(403).json({ error: 'Solo el rol Admin puede eliminar registros de cuotas.' });
  }
  const cuotaId = Number(req.params.id);
  db.run('DELETE FROM divisiones WHERE cuota_id = ?', [cuotaId]);
  db.run('DELETE FROM pagos WHERE cuota_id = ?', [cuotaId]);
  db.run('DELETE FROM cuotas WHERE id = ?', [cuotaId]);
  guardarDB();
  res.json({ mensaje: 'Cuota eliminada.' });
});

app.post('/api/pagos', (req, res) => {
  const { usuarioId, cuotaId, montoAbono, archivoComprobante } = req.body;
  const usuario = queryOne('SELECT * FROM usuarios WHERE id = ?', [usuarioId]);

  if (!usuario || usuario.rol === 'Invitado') {
    return res.status(403).json({ error: 'El rol Invitado no puede registrar liquidaciones de pago.' });
  }

  const cuota = queryOne('SELECT * FROM cuotas WHERE id = ?', [cuotaId]);
  if (!cuota) return res.status(404).json({ error: 'Cuota no encontrada.' });

  if (!archivoComprobante || !/\.(jpg|jpeg|png|pdf)$/i.test(archivoComprobante.trim())) {
    return res.status(400).json({ error: 'Comprobante invalido. Se requiere archivo .jpg, .png o .pdf' });
  }

  const abono = Number(montoAbono);
  const saldoRestante = cuota.monto_total - cuota.monto_pagado;
  if (Number.isNaN(abono) || abono <= 0 || abono > saldoRestante) {
    return res.status(400).json({ error: `Monto invalido. El saldo pendiente es $${saldoRestante}.` });
  }

  const nuevoPagado = cuota.monto_pagado + abono;
  const nuevoEstado = nuevoPagado >= cuota.monto_total ? 'PAGADA' : 'ABONO_PARCIAL';
  const fechaHoy = new Date().toISOString().split('T')[0];

  db.run('INSERT INTO pagos (cuota_id, usuario_id, monto, archivo_comprobante, fecha_pago) VALUES (?, ?, ?, ?, ?)',
    [cuota.id, usuario.id, abono, archivoComprobante.trim(), fechaHoy]);

  db.run('UPDATE cuotas SET monto_pagado = ?, estado = ? WHERE id = ?', [nuevoPagado, nuevoEstado, cuota.id]);

  const divUsuario = queryOne('SELECT * FROM divisiones WHERE cuota_id = ? AND usuario_id = ?', [cuota.id, usuario.id]);
  if (divUsuario) {
    db.run('UPDATE divisiones SET monto_cubierto = monto_cubierto + ? WHERE id = ?', [abono, divUsuario.id]);
  }

  guardarDB();
  res.json({ mensaje: `Pago procesado. Estado actualizado a ${nuevoEstado}.`, estado: nuevoEstado });
});

app.post('/api/reset', (req, res) => {
  db.run('DELETE FROM pagos');
  db.run('DELETE FROM divisiones');
  db.run('DELETE FROM cuotas');
  db.run('DELETE FROM usuarios');
  db.run('DELETE FROM sqlite_sequence');
  inicializarDatos();
  guardarDB();
  res.json({ mensaje: 'Base de datos restaurada.' });
});

// Fallback para navegacion multipagina (History API)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

iniciarServidor();