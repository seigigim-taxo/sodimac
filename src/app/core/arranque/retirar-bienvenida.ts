/*
 * Retira la bienvenida de index.html. La animación de entrada empieza antes que Angular, así corre MIENTRAS la app carga;
 * esto se llama cuando la app ya está lista: espera a que la marca termine de llegar (o a un toque), reproduce la salida
 * y quita la portada. Si el navegador no avisa el final de una animación, un respaldo la retira igual.
 */
const RESPALDO_ENTRADA_MS = 1600;
const RESPALDO_SALIDA_MS = 600;

const finDe = (raiz: Element, respaldoMs: number): Promise<void> => {
  const animaciones = raiz.getAnimations?.({ subtree: true }) ?? [];
  return new Promise((resolver) => {
    const respaldo = setTimeout(resolver, respaldoMs);
    void Promise.all(animaciones.map((a) => a.finished.catch(() => null))).then(() => {
      clearTimeout(respaldo);
      resolver();
    });
  });
};

export async function retirarBienvenida(doc: Document = document): Promise<void> {
  const portada = doc.getElementById('bienvenida');
  if (!portada) return;
  const toque = new Promise<void>((resolver) => portada.addEventListener('click', () => resolver(), { once: true }));
  await Promise.race([finDe(portada, RESPALDO_ENTRADA_MS), toque]);
  portada.classList.add('sale');
  await finDe(portada, RESPALDO_SALIDA_MS);
  portada.remove();
}
