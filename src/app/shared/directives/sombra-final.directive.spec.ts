import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SombraFinalDirective } from './sombra-final.directive';

/* Un ion-content de mentira: la directiva solo le pide el elemento que hace scroll. */
@Component({
  standalone: true,
  imports: [SombraFinalDirective],
  template: `<ion-content appSombraFinal></ion-content>`,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],

})
class AnfitrionComponent {}

describe('SombraFinalDirective', () => {
  const cuadro = (): Promise<void> => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())));
  let fixture: ComponentFixture<AnfitrionComponent>;
  let scroll: HTMLDivElement;
  let contenido: HTMLElement;

  beforeEach(async () => {
    scroll = document.createElement('div');
    scroll.style.cssText = 'height: 100px; overflow: auto';
    scroll.innerHTML = '<div style="height: 400px"></div>';
    document.body.appendChild(scroll);

    fixture = TestBed.createComponent(AnfitrionComponent);
    contenido = (fixture.nativeElement as HTMLElement).querySelector('ion-content') as HTMLElement;
    Object.assign(contenido, { getScrollElement: () => Promise.resolve(scroll) });
    fixture.detectChanges();
    await fixture.whenStable();
    await cuadro();
  });

  afterEach(() => scroll.remove());

  it('marca que queda contenido y deja de marcarlo al llegar al final', async () => {
    expect(contenido.classList).toContain('hay-mas');

    scroll.scrollTop = 400;
    scroll.dispatchEvent(new Event('scroll'));
    await cuadro();

    expect(contenido.classList).not.toContain('hay-mas');
  });
});
