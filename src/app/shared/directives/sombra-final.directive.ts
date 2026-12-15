import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/*
 * Sombra suave al pie del contenido mientras quede algo por ver. Marca el
 * ion-content con `hay-mas`; el dibujo (y su fundido) está en global.scss.
 */
@Directive({
  selector: 'ion-content[appSombraFinal]',
  standalone: true,
})
export class SombraFinalDirective {
  constructor() {
    const contenido = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let dejar: (() => void) | null = null;
    let destruido = false;

    afterNextRender(() => {
      const ionContent = contenido as HTMLElement & { getScrollElement?: () => Promise<HTMLElement> };
      if (typeof ionContent.getScrollElement !== 'function') return;

      void ionContent.getScrollElement().then((scroll) => {
        if (destruido) return;
        let pedido = 0;
        const medir = (): void => {
          cancelAnimationFrame(pedido);
          pedido = requestAnimationFrame(() =>
            contenido.classList.toggle('hay-mas', scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight > 4));
        };
        const tamano = new ResizeObserver(medir);
        tamano.observe(contenido);
        const cambios = new MutationObserver(medir);
        cambios.observe(contenido, { childList: true, subtree: true });
        scroll.addEventListener('scroll', medir, { passive: true });
        medir();
        dejar = () => {
          cancelAnimationFrame(pedido);
          tamano.disconnect();
          cambios.disconnect();
          scroll.removeEventListener('scroll', medir);
        };
      });
    });

    inject(DestroyRef).onDestroy(() => {
      destruido = true;
      dejar?.();
    });
  }
}
