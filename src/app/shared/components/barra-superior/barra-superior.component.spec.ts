import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { NetworkService } from '../../services/network.service';
import { MenuService } from '../../services/menu.service';
import { BarraSuperiorComponent } from './barra-superior.component';

describe('BarraSuperiorComponent', () => {
  const enLinea = signal(true);
  let fixture: ComponentFixture<BarraSuperiorComponent>;

  const texto = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const boton = (etiqueta: string): HTMLButtonElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`button[aria-label="${etiqueta}"]`);

  beforeEach(() => {
    enLinea.set(true);
    TestBed.configureTestingModule({
      providers: [provideIonicAngular(), provideRouter([]), { provide: NetworkService, useValue: { isOnline: enLinea } }],
    });
    fixture = TestBed.createComponent(BarraSuperiorComponent);
    fixture.componentRef.setInput('titulo', 'TAG 2998');
    fixture.detectChanges();
  });

  it('muestra título, contexto y conexión con texto', () => {
    fixture.componentRef.setInput('contexto', 'Altillo');
    fixture.detectChanges();

    expect(texto()).toContain('TAG 2998');
    expect(texto()).toContain('· Altillo');
    expect(texto()).toContain('En línea');

    enLinea.set(false);
    fixture.detectChanges();

    expect(texto()).toContain('Sin conexión');
  });

  it('no ofrece volver, buscar ni menú si no se piden', () => {
    expect((fixture.nativeElement as HTMLElement).querySelector('ion-back-button')).toBeNull();
    expect(boton('Buscar SKU')).toBeNull();
    expect(boton('Abrir el menú')).toBeNull();
  });

  it('la lupa avisa y el menú abre la hoja', () => {
    fixture.componentRef.setInput('conBuscador', true);
    fixture.componentRef.setInput('conMenu', true);
    fixture.detectChanges();
    const buscar = jasmine.createSpy('buscar');
    fixture.componentInstance.buscar.subscribe(buscar);

    boton('Buscar SKU')?.click();
    boton('Abrir el menú')?.click();

    expect(buscar).toHaveBeenCalled();
    expect(TestBed.inject(MenuService).abierto()).toBeTrue();
  });
});
