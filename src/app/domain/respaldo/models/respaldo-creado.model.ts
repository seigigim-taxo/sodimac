/*
 * Resultado de un respaldo que ya quedó escrito en disco. `carpeta` y `archivo`
 * van separados porque el modal los muestra distinto: la carpeta es la ruta
 * larga que el operador necesita para encontrarlo desde el PC, el archivo es lo
 * que tiene que buscar ahí adentro.
 */
/*
 * `liviano` deja afuera las filas de la muestra (productos y códigos), que son las que tardan
 * minutos en una PDA, y conserva todo lo que el operador trabajó. Es el respaldo para soporte.
 */
export type TipoRespaldo = 'completo' | 'liviano';

export interface RespaldoCreado {
  tipo:    TipoRespaldo;
  archivo: string;
  carpeta: string;
  bytes:   number;
  fecha:   Date;
}
