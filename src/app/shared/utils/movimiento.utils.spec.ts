import { TOKENS_MOVIMIENTO_RESPALDO, leerTokensMovimiento, parsearDuracionMs, parsearPx } from './movimiento.utils';

describe('movimiento.utils', () => {
  it('lee duraciones en ms y en segundos', () => {
    expect(parsearDuracionMs('200ms')).toBe(200);
    expect(parsearDuracionMs(' 0.2s ')).toBe(200);
    expect(parsearDuracionMs('rápido')).toBeNull();
  });

  it('lee desplazamientos en px', () => {
    expect(parsearPx('8px')).toBe(8);
    expect(parsearPx('100%')).toBeNull();
  });

  it('toma los tokens del elemento y, si faltan, el respaldo', () => {
    const raiz = document.createElement('div');
    raiz.style.setProperty('--motion-slow', '150ms');
    raiz.style.setProperty('--motion-shift', '0px');
    document.body.appendChild(raiz);

    const tokens = leerTokensMovimiento(raiz);
    raiz.remove();

    expect(tokens.duracionMs).toBe(150);
    expect(tokens.desplazamientoPx).toBe(0);
  });

  it('el respaldo respeta el tope de las hojas', () => {
    expect(TOKENS_MOVIMIENTO_RESPALDO.hojaMs).toBeLessThanOrEqual(360);
  });
});
