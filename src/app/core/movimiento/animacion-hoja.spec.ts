import { ANIMACIONES_DE_HOJA, hojaEntra, hojaSale, panelEntra } from './animacion-hoja';

describe('animacion-hoja', () => {
  const montar = (): HTMLElement => {
    const base = document.createElement('div');
    base.innerHTML = '<ion-backdrop></ion-backdrop><div class="modal-wrapper"></div>';
    return base;
  };

  it('la hoja que sale tarda menos que la que entra, y ninguna pasa de 360 ms', () => {
    const entra = hojaEntra(montar()).getDuration() as number;
    const sale = hojaSale(montar()).getDuration() as number;

    expect(sale).toBeLessThan(entra);
    expect(entra).toBeLessThanOrEqual(360);
  });

  it('anima el velo y el panel, y no falla si no están', () => {
    expect(panelEntra(montar()).childAnimations.length).toBe(2);
    expect(hojaEntra(document.createElement('div')).childAnimations.length).toBe(0);
  });

  it('cubre alertas, listas de acciones y carga', () => {
    expect(Object.keys(ANIMACIONES_DE_HOJA).sort()).toEqual(
      ['actionSheetEnter', 'actionSheetLeave', 'alertEnter', 'alertLeave', 'loadingEnter', 'loadingLeave'],
    );
  });
});
