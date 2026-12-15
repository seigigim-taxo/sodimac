import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { crearDespliegue } from './despliegue.utils';

describe('crearDespliegue', () => {
  const crear = (inicial: number[]) => {
    const filas = signal<number[]>(inicial);
    const despliega = TestBed.runInInjectionContext(() => crearDespliegue(filas));
    return { filas, despliega };
  };

  it('despliega la primera lista con filas', () => {
    expect(crear([1, 2]).despliega()).toBeTrue();
  });

  it('despliega también si las filas llegan después de una lista vacía', () => {
    const { filas, despliega } = crear([]);
    expect(despliega()).toBeTrue();

    filas.set([1]);

    expect(despliega()).toBeTrue();
  });

  it('no vuelve a desplegar al filtrar, ni al borrar el filtro', () => {
    const { filas, despliega } = crear([1, 2]);
    despliega();

    filas.set([]);
    expect(despliega()).toBeFalse();
    filas.set([1, 2]);

    expect(despliega()).toBeFalse();
  });
});
