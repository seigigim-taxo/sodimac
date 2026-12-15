import { SQLiteDBConnection } from '@capacitor-community/sqlite';
import { ConexionFalsa, crearConexionEnMemoria } from '../../../testing/sqlite-en-memoria';
import { TABLAS_DE_MUESTRA, volcarSql } from './volcado-sql';

/*
 * El respaldo liviano existe porque el completo tarda minutos en una PDA con la muestra cargada
 * (decenas de miles de filas de productos y códigos). Lo que se prueba acá es lo que importa para
 * soporte: que el liviano deje el trabajo del operador íntegro y la muestra afuera, y que el
 * completo siga igual que siempre.
 *
 * Esquema reducido a propósito: el volcado no depende de las columnas, y así la prueba no se
 * rompe cada vez que el esquema real cambia.
 */
const ESQUEMA = `
  CREATE TABLE sod_producto (id INTEGER PRIMARY KEY, sku TEXT);
  CREATE TABLE sod_producto_detalle (id INTEGER PRIMARY KEY, codigo TEXT);
  CREATE TABLE sod_muestra_detalle (id INTEGER PRIMARY KEY, producto_id INTEGER);
  CREATE TABLE sod_conteo_detalle (id INTEGER PRIMARY KEY, estado TEXT, nota TEXT);
  CREATE INDEX idx_conteo_estado ON sod_conteo_detalle (estado);
`;

function comoConexion(db: ConexionFalsa): Pick<SQLiteDBConnection, 'query'> {
  return db as unknown as Pick<SQLiteDBConnection, 'query'>;
}

describe('volcarSql', () => {
  let db: ConexionFalsa;

  beforeEach(async () => {
    db = await crearConexionEnMemoria(ESQUEMA);
    for (let i = 1; i <= 50; i++) {
      await db.run('INSERT INTO sod_producto (id, sku) VALUES (?, ?)', [i, `SKU-${i}`]);
      await db.run('INSERT INTO sod_producto_detalle (id, codigo) VALUES (?, ?)', [i, `COD-${i}`]);
      await db.run('INSERT INTO sod_muestra_detalle (id, producto_id) VALUES (?, ?)', [i, i]);
    }
    await db.run('INSERT INTO sod_conteo_detalle (id, estado, nota) VALUES (?, ?, ?)', [1, 'EN_CURSO', "con 'comillas'"]);
    await db.run('INSERT INTO sod_conteo_detalle (id, estado, nota) VALUES (?, ?, ?)', [2, 'FINALIZADO', null]);
  });

  afterEach(() => db?.cerrar());

  it('el respaldo completo lleva todas las filas, incluida la muestra', async () => {
    const sql = await volcarSql(comoConexion(db), 'sodimac');

    expect(sql).toContain('-- sod_producto: 50 fila(s)');
    expect(sql).toContain(`INSERT INTO "sod_producto" ("id", "sku") VALUES (1, 'SKU-1');`);
    expect(sql).toContain('-- sod_conteo_detalle: 2 fila(s)');
    expect(sql).not.toContain('liviano');
  });

  it('el liviano deja el esquema y el trabajo del operador, pero no las filas de la muestra', async () => {
    const sql = await volcarSql(comoConexion(db), 'sodimac', { sinDatosDe: TABLAS_DE_MUESTRA });

    for (const tabla of TABLAS_DE_MUESTRA) {
      expect(sql).toContain(`CREATE TABLE ${tabla}`);
      expect(sql).not.toContain(`INSERT INTO "${tabla}"`);
      expect(sql).toContain(`-- ${tabla}: 50 fila(s), omitidas en el respaldo liviano`);
    }
    expect(sql).toContain(`INSERT INTO "sod_conteo_detalle" ("id", "estado", "nota") VALUES (1, 'EN_CURSO', 'con ''comillas''');`);
    expect(sql).toContain(`INSERT INTO "sod_conteo_detalle" ("id", "estado", "nota") VALUES (2, 'FINALIZADO', NULL);`);
    expect(sql).toContain('CREATE INDEX idx_conteo_estado');
    expect(sql).toContain('-- Respaldo liviano: sin las filas de sod_producto, sod_producto_detalle, sod_muestra_detalle');
  });

  it('el liviano es mucho más corto que el completo', async () => {
    const completo = await volcarSql(comoConexion(db), 'sodimac');
    const liviano  = await volcarSql(comoConexion(db), 'sodimac', { sinDatosDe: TABLAS_DE_MUESTRA });

    expect(liviano.length).toBeLessThan(completo.length / 2);
  });

  it('el script liviano se restaura en una base vacía con el trabajo del operador', async () => {
    const sql = await volcarSql(comoConexion(db), 'sodimac', { sinDatosDe: TABLAS_DE_MUESTRA });
    const destino = await crearConexionEnMemoria('');
    try {
      // El script trae su propio BEGIN/COMMIT: sin `false` el doble lo envuelve en otra transacción.
      await destino.execute(sql, false);
      const conteos = (await destino.query('SELECT COUNT(*) AS n FROM sod_conteo_detalle')).values ?? [];
      const productos = (await destino.query('SELECT COUNT(*) AS n FROM sod_producto')).values ?? [];
      expect(conteos[0]['n']).toBe(2);
      expect(productos[0]['n']).toBe(0);
    } finally {
      destino.cerrar();
    }
  });
});
