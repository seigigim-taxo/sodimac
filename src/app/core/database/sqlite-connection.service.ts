// ============================================================
// core/database/sqlite-connection.service.ts
// Wrapper de bajo nivel sobre @capacitor-community/sqlite.
// Solo disponible en plataforma nativa (Android/iOS); en web
// (ng serve, karma) queda inactivo hasta que se agregue jeep-sqlite.
// ============================================================

import { Injectable, isDevMode } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import { SODIMAC_DB_VERSION } from './sodimac.schema';
import { ExclusionDeEscrituras } from './exclusion-de-escrituras';
import { conexionCruda, ejecutarEnTransaccion, serializarConexion } from './conexion-serializada';
import { OpcionesDeVolcado, volcarSql } from './volcado-sql';
const TAG = '[SqliteConnectionService]';

@Injectable({ providedIn: 'root' })
export class SqliteConnectionService {
  private readonly sqlite = new SQLiteConnection(CapacitorSQLite);
  /* Las conexiones tal como las entrega el plugin. */
  private readonly connections = new Map<string, SQLiteDBConnection>();
  /* Lo que se entrega a los repositorios: la misma conexión, con las escrituras en cola. */
  private readonly serializadas = new Map<string, SQLiteDBConnection>();
  /* Un turno de escritura por base: ver ExclusionDeEscrituras. */
  private readonly exclusiones = new Map<string, ExclusionDeEscrituras>();

  get isSupported(): boolean {
    return Capacitor.isNativePlatform();
  }

  /*
   * La conexión que se entrega YA viene serializada: sus escrituras esperan su
   * turno, y un `run` sin tercer argumento deja de abrir una transacción propia
   * (ver serializarConexion). Es lo que evita que una escritura cualquiera
   * revierta la transacción de otra operación — la carrera que hacía fallar la
   * descarga inicial con `FOREIGN KEY constraint failed`, `no current
   * transaction` o `No se pudo resolver producto`.
   */
  async getConnection(dbName: string): Promise<SQLiteDBConnection> {
    if (!this.isSupported) {
      throw new Error(`${TAG} SQLite solo está disponible en plataforma nativa (Android/iOS). En web no hay base local.`);
    }

    const cached = this.connections.get(dbName);
    if (cached) {
      return this.serializada(dbName, cached);
    }

    const consistency = await this.sqlite.checkConnectionsConsistency();
    const alreadyOpen = (await this.sqlite.isConnection(dbName, false)).result;

    const db = consistency.result && alreadyOpen
      ? await this.sqlite.retrieveConnection(dbName, false)
      : await this.sqlite.createConnection(dbName, false, 'no-encryption', SODIMAC_DB_VERSION, false);

    await db.open();

    /*
     * WAL explícito, no por confiar en el default del plugin. Con el journal de
     * rollback una transacción de lectura bloquea las escrituras, y el respaldo
     * lee la base entera dentro de una: un escaneo hecho durante el respaldo
     * podía fallar con SQLITE_BUSY, y WriteQueue serializa pero no reintenta.
     * En WAL lectores y escritor conviven, así que el respaldo deja de
     * interferir con el conteo.
     */
    try {
      // Con query y no execute: el PRAGMA devuelve el modo resultante, y así
      // queda registrado si el motor lo aceptó o lo ignoró.
      const modo = await db.query('PRAGMA journal_mode=WAL;');
      const aplicado = (modo.values?.[0] as Record<string, unknown> | undefined)?.['journal_mode'];
      if (isDevMode()) console.log(`${TAG} journal_mode de ${dbName}:`, aplicado);
    } catch (err) {
      // No es fatal: la app funciona igual, solo pierde la concurrencia.
      console.warn(`${TAG} no se pudo activar WAL en ${dbName}:`, err);
    }

    this.connections.set(dbName, db);
    return this.serializada(dbName, db);
  }

  private exclusionDe(dbName: string): ExclusionDeEscrituras {
    let exclusion = this.exclusiones.get(dbName);
    if (!exclusion) {
      exclusion = new ExclusionDeEscrituras();
      this.exclusiones.set(dbName, exclusion);
    }
    return exclusion;
  }

  private serializada(dbName: string, cruda: SQLiteDBConnection): SQLiteDBConnection {
    const existente = this.serializadas.get(dbName);
    if (existente && conexionCruda(existente) === cruda) return existente;

    const nueva = serializarConexion(cruda, this.exclusionDe(dbName));
    this.serializadas.set(dbName, nueva);
    return nueva;
  }

  /*
   * Vuelca la base a un script SQL (esquema + datos), como lo haría `.dump` de
   * la consola de sqlite3. Se arma a mano leyendo sqlite_master porque el
   * archivo .db vive en el almacenamiento privado de la app
   * (/data/data/<paquete>/databases) y Filesystem no llega ahí.
   *
   * La ventaja sobre el JSON del plugin es que este script se restaura con
   * cualquier herramienta de SQLite, sin depender de la app ni del formato
   * propio de @capacitor-community/sqlite.
   */
  async exportarSql(dbName: string, opciones: OpcionesDeVolcado = {}): Promise<string> {
    /*
     * Todo el volcado va dentro de una transacción para que sea una foto
     * coherente. Sin esto son lecturas sueltas: si el operador escanea a mitad
     * del respaldo, una tabla puede leerse antes del escaneo y otra después, y
     * el .sql sale con una línea de conteo que apunta a un producto que no
     * quedó en el archivo. Al restaurarlo eso aparece como fila huérfana.
     *
     * Es de solo lectura, así que el commit no escribe nada.
     */
    return this.enTransaccion(dbName, (db) => volcarSql(db, dbName, opciones));
  }

  async deleteDatabase(dbName: string): Promise<void> {
    if (!this.isSupported) {
      throw new Error(`${TAG} SQLite solo está disponible en plataforma nativa (Android/iOS). En web no hay base local.`);
    }

    const cached = this.connections.get(dbName);
    if (cached) {
      try {
        await cached.delete();
      } catch {
        // ignore delete errors
      }
      this.connections.delete(dbName);
      this.serializadas.delete(dbName);
    }

    await this.sqlite.closeConnection(dbName, false);
  }

  /*
   * Ejecuta `fn` dentro de una transacción: o se escribe todo o no se escribe
   * nada. Sin esto, una escritura que toca varias tablas puede fallar a mitad y
   * dejar filas huérfanas — una sucursal sin su vínculo al operador, o una
   * muestra sin detalle.
   *
   * La transacción ocupa el turno de escritura completo: ninguna otra escritura
   * corre hasta el commit o el rollback. Quien llega en medio espera, en lugar
   * de entrar en la transacción o —peor— revertirla.
   *
   * REGLA DE `fn`: usa SOLO la conexión que recibe. Va sin cola —la transacción
   * ya tiene el turno— y con `run`/`execute`/`executeSet` sin transacción propia
   * por default, así que no hace falta pasar `false`. Esperar una escritura por
   * `getConnection()` desde adentro es esperar el turno que la propia
   * transacción tiene tomado: se cuelga (y avisa a los 15 s).
   */
  async enTransaccion<T>(dbName: string, fn: (db: SQLiteDBConnection) => Promise<T>): Promise<T> {
    const db = await this.getConnection(dbName);
    return ejecutarEnTransaccion(db, this.exclusionDe(dbName), fn);
  }
}
