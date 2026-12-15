import { SQLiteDBConnection } from '@capacitor-community/sqlite';

/*
 * Tablas de la muestra: lo que la app descarga cada jornada del servidor (productos, sus
 * códigos y el detalle de la muestra). Son decenas de miles de filas —hasta 20.336 productos
 * y 69.232 códigos— y no son trabajo del operador: se vuelven a bajar. Son lo que hace que el
 * respaldo completo tarde minutos en una PDA, y no hacen falta para ver qué conteos tiene un
 * operador.
 */
export const TABLAS_DE_MUESTRA = ['sod_producto', 'sod_producto_detalle', 'sod_muestra_detalle'] as const;

export interface OpcionesDeVolcado {
  /* Tablas cuyo esquema va en el script pero cuyas filas no: solo se anota cuántas había. */
  sinDatosDe?: readonly string[];
}

/*
 * Vuelca la base a un script SQL (esquema + datos), como lo haría `.dump` de la consola de
 * sqlite3. Se arma a mano leyendo sqlite_master porque el archivo .db vive en el almacenamiento
 * privado de la app y Filesystem no llega ahí.
 */
export async function volcarSql(
  db: Pick<SQLiteDBConnection, 'query'>,
  dbName: string,
  opciones: OpcionesDeVolcado = {}
): Promise<string> {
  const sinDatos = new Set(opciones.sinDatosDe ?? []);
  const maestro = await db.query(
    `SELECT type, name, sql FROM sqlite_master
     WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'`
  );
  const objetos = (maestro.values ?? []) as { type: string; name: string; sql: string }[];

  const lineas: string[] = [
    `-- Respaldo de ${dbName}`,
    `-- Generado el ${new Date().toISOString()}`,
    ...(sinDatos.size > 0 ? [`-- Respaldo liviano: sin las filas de ${[...sinDatos].join(', ')}`] : []),
    '',
    'PRAGMA foreign_keys=OFF;',
    'BEGIN TRANSACTION;',
    '',
  ];

  /*
   * Primero las tablas y después los datos; los índices y triggers van al
   * final. Insertar con los índices ya creados obliga a SQLite a mantenerlos
   * fila por fila, y con la muestra cargada eso se nota al restaurar.
   */
  const tablas = objetos.filter((o) => o.type === 'table');
  const resto  = objetos.filter((o) => o.type !== 'table');

  for (const tabla of tablas) {
    lineas.push(`${tabla.sql};`);
  }
  lineas.push('');

  for (const tabla of tablas) {
    if (sinDatos.has(tabla.name)) {
      // Solo el conteo: es barato y dice cuántas filas pesaba la tabla que se dejó afuera.
      const n = ((await db.query(`SELECT COUNT(*) AS n FROM "${tabla.name}"`)).values ?? [])[0]?.['n'] ?? 0;
      lineas.push(`-- ${tabla.name}: ${n} fila(s), omitidas en el respaldo liviano`, '');
      continue;
    }
    const filas = (await db.query(`SELECT * FROM "${tabla.name}"`)).values ?? [];
    if (filas.length === 0) continue;

    lineas.push(`-- ${tabla.name}: ${filas.length} fila(s)`);
    for (const fila of filas as Record<string, unknown>[]) {
      const columnas = Object.keys(fila);
      const valores  = columnas.map((c) => valorSql(fila[c]));
      lineas.push(
        `INSERT INTO "${tabla.name}" (${columnas.map((c) => `"${c}"`).join(', ')}) ` +
        `VALUES (${valores.join(', ')});`
      );
    }
    lineas.push('');
  }

  for (const objeto of resto) {
    lineas.push(`${objeto.sql};`);
  }

  lineas.push('', 'COMMIT;', '');
  return lineas.join('\n');
}

/*
 * Convierte un valor de SQLite a su forma literal en SQL. Las comillas simples
 * se duplican —es el escape de SQLite, no la barra invertida— y los blobs van
 * como X'...' para que no se corrompan al pasar por texto.
 */
export function valorSql(valor: unknown): string {
  if (valor === null || valor === undefined) return 'NULL';
  if (typeof valor === 'number') return Number.isFinite(valor) ? String(valor) : 'NULL';
  if (typeof valor === 'boolean') return valor ? '1' : '0';
  if (valor instanceof Uint8Array) {
    const hex = Array.from(valor, (b) => b.toString(16).padStart(2, '0')).join('');
    return `X'${hex}'`;
  }
  return `'${String(valor).replace(/'/g, "''")}'`;
}
