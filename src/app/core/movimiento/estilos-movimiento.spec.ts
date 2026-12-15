import { BarraSuperiorComponent } from '../../shared/components/barra-superior/barra-superior.component';
import { CardColapsableComponent } from '../../shared/components/card-colapsable/card-colapsable.component';
import { ErrorReportDialogComponent } from '../../shared/components/error-report-dialog/error-report-dialog.component';
import { parsearDuracionMs } from '../../shared/utils/movimiento.utils';

/*
 * Guardia del movimiento, la misma de la app del analista: recorre los estilos
 * y falla si una animación o transición rompe las reglas.
 *   1. Ninguna duración ni curva suelta: solo `var(--motion-*)` y `var(--ease-*)`.
 *   2. Ninguna duración de interfaz supera 200 ms (las hojas, 360 ms). Solo dos
 *      bucles continuos usan un periodo mayor: --motion-ambiente (brillo de
 *      esqueletos) y --motion-giro (ícono girando), cada uno con `infinite`.
 *   3. Solo propiedades baratas: las entradas (@keyframes) usan `opacity` y
 *      `transform`; las transiciones, además color, fondo y borde.
 *   4. «Reducir movimiento» quita desplazamientos y escalas y deja los cambios
 *      en ~instantáneos.
 *
 * Un componente NUEVO con estilos propios debe agregarse a COMPONENTES_CON_ESTILOS.
 */
const COMPONENTES_CON_ESTILOS: readonly unknown[] = [
  BarraSuperiorComponent, CardColapsableComponent, ErrorReportDialogComponent,
];

const TECHO_MS = 200;
/* Bucles continuos autorizados: token de periodo largo → nombres de animación permitidos. */
const BUCLES: Record<string, readonly string[]> = {
  ambiente: ['esqueleto-brillo'],
  giro: ['giro'],
};
/* Sin box-shadow: en la PDA las sombras no se animan. */
const PROPIEDADES_TRANSICION = ['opacity', 'transform', 'background-color', 'color', 'border-color'];
const PROPIEDADES_KEYFRAMES = ['opacity', 'transform', 'animation-timing-function'];
const TIEMPO_LITERAL = /(^|[\s,(])-?\d*\.?\d+(ms|s)(?![\w-])/;
const CURVA_LITERAL = /cubic-bezier\(|steps\(|(^|[\s,])(ease|ease-in|ease-out|ease-in-out|linear)(?![\w-])/;
/* Reglas que no son nuestras (Ionic, su shadow DOM y los íconos de su refrescador de «arrastrar para actualizar»): no se auditan. */
const AJENAS = /(^|[\s,>:(])(ion-|\.ion-|\.md\b|\.ios\b|\.hydrated)|\.sc-ion-|\.refresher-(pulling|refreshing)-icon/;

/* Divide por un separador de nivel superior (el de var(--x, 0) o calc() no cuenta). */
function dividir(texto: string, separador: ',' | ';'): string[] {
  const partes: string[] = [];
  let nivel = 0;
  let actual = '';
  for (const c of texto) {
    if (c === '(') nivel++;
    if (c === ')') nivel--;
    if (c === separador && nivel === 0) {
      partes.push(actual.trim());
      actual = '';
    } else {
      actual += c;
    }
  }
  if (actual.trim()) partes.push(actual.trim());
  return partes;
}

/* Quita los var(...) para mirar solo lo que escribió la persona. */
const sinVariables = (texto: string): string => texto.replace(/var\([^)]*\)/g, ' ');

function auditarTransicion(selector: string, propiedad: string, valor: string, fallos: string[]): void {
  if (/^\s*none\s*$/.test(valor)) return;
  const sinVar = sinVariables(valor);
  if (propiedad !== 'transition-property' && TIEMPO_LITERAL.test(sinVar.replace(/\b0(ms|s)\b/g, ''))) {
    fallos.push(`${selector}: ${propiedad} con duración suelta («${valor}»)`);
  }
  if (propiedad !== 'transition-property' && CURVA_LITERAL.test(sinVar)) {
    fallos.push(`${selector}: ${propiedad} con curva suelta («${valor}»)`);
  }
  if (propiedad === 'transition' || propiedad === 'transition-property') {
    if (propiedad === 'transition' && !/var\(--motion-(fast|base|slow)\)/.test(valor)) {
      fallos.push(`${selector}: transition sin un token --motion-* («${valor}»)`);
    }
    for (const parte of dividir(valor, ',')) {
      const nombre = sinVariables(parte).trim().split(/\s+/)[0];
      const permitida = PROPIEDADES_TRANSICION.includes(nombre) || nombre.startsWith('--app-');
      if (nombre && !permitida) fallos.push(`${selector}: se anima «${nombre}», que no es una propiedad permitida`);
    }
  }
}

function auditarAnimacion(selector: string, propiedad: string, valor: string, fallos: string[]): void {
  if (/^\s*none\s*$/.test(valor)) return;
  if (propiedad === 'animation-name') return;
  const sinVar = sinVariables(valor);
  if (TIEMPO_LITERAL.test(sinVar.replace(/\b0(ms|s)\b/g, ''))) {
    fallos.push(`${selector}: ${propiedad} con duración suelta («${valor}»)`);
  }
  if (CURVA_LITERAL.test(sinVar)) fallos.push(`${selector}: ${propiedad} con curva suelta («${valor}»)`);
  if (propiedad === 'animation' && !/var\(--motion-(fast|base|slow|salida|hoja|hoja-sale|ambiente|giro)\)/.test(valor)) {
    fallos.push(`${selector}: animation sin un token --motion-* («${valor}»)`);
  }
  for (const [token, nombres] of Object.entries(BUCLES)) {
    if (!valor.includes(`var(--motion-${token})`)) continue;
    const nombre = valor.split(/\s+/).find((parte) => nombres.includes(parte));
    if (!/\binfinite\b/.test(valor) || !nombre) {
      fallos.push(`${selector}: --motion-${token} solo se permite en un bucle autorizado (${nombres.join(', ')}) con infinite («${valor}»)`);
    }
  }
  if (/var\(--motion-(fast|base|slow|salida|hoja|hoja-sale)\)/.test(valor) && /\binfinite\b/.test(valor)) {
    fallos.push(`${selector}: un bucle infinito de interfaz parpadearía a más de 5 Hz («${valor}»)`);
  }
}

/*
 * Fuera de la guardia: reglas del dashboard del analista, que no es parte de la
 * app del operador y no se rediseñó.
 */
const DEL_ANALISTA = /\.(search-toggle-button|stage-tag-more-btn|btn-action|btn-add-sku|btn-recount)\b/;

function auditarReglas(reglas: CSSRuleList): string[] {
  const fallos: string[] = [];
  for (const regla of Array.from(reglas)) {
    if (regla instanceof CSSKeyframesRule) {
      for (const cuadro of Array.from(regla.cssRules) as CSSKeyframeRule[]) {
        for (const propiedad of Array.from(cuadro.style)) {
          if (!PROPIEDADES_KEYFRAMES.includes(propiedad)) {
            fallos.push(`@keyframes ${regla.name}: anima «${propiedad}» (solo opacity y transform)`);
          }
        }
      }
    } else if (regla instanceof CSSStyleRule) {
      if (AJENAS.test(regla.selectorText) || DEL_ANALISTA.test(regla.selectorText)) continue;
      /* Los estilos de componentes se auditan aparte, desde la lista de arriba. */
      if (/\[_ng(content|host)/.test(regla.selectorText)) continue;
      const texto = regla.style.cssText;
      for (const declaracion of dividir(texto, ';')) {
        const corte = declaracion.indexOf(':');
        if (corte < 0) continue;
        const propiedad = declaracion.slice(0, corte).trim();
        const valor = declaracion.slice(corte + 1).trim();
        if (propiedad.startsWith('transition')) auditarTransicion(regla.selectorText, propiedad, valor, fallos);
        if (propiedad.startsWith('animation')) auditarAnimacion(regla.selectorText, propiedad, valor, fallos);
      }
    } else if ('cssRules' in regla) {
      fallos.push(...auditarReglas((regla as CSSGroupingRule).cssRules));
    }
  }
  return fallos;
}

function hojaDe(css: string): CSSStyleSheet {
  const hoja = new CSSStyleSheet();
  hoja.replaceSync(css);
  return hoja;
}

/* Todas las reglas de las hojas ya cargadas (sin flatMap: la biblioteca del proyecto es es2018). */
function reglasGlobales(): CSSRule[] {
  const reglas: CSSRule[] = [];
  for (const hoja of Array.from(document.styleSheets)) {
    try {
      reglas.push(...Array.from(hoja.cssRules));
    } catch {
      /* hoja de otro origen: no es nuestra */
    }
  }
  return reglas;
}

function estilosDeComponente(componente: unknown): string[] {
  return ((componente as { ɵcmp: { styles: string[] } }).ɵcmp.styles ?? []).map((s) => s.replace(/%COMP%/g, 'x'));
}

describe('Movimiento: guardia de los estilos', () => {
  describe('el auditor', () => {
    it('acepta una transición con tokens y propiedades permitidas', () => {
      const hoja = hojaDe('.a { transition: transform var(--motion-fast) var(--ease-out), background-color var(--motion-fast) var(--ease-out); }');
      expect(auditarReglas(hoja.cssRules)).toEqual([]);
    });

    it('rechaza una duración suelta, una curva suelta y una propiedad que provoca reflujo', () => {
      const hoja = hojaDe('.a { transition: width 300ms ease-in; } .b { animation: x 0.5s linear; }');
      const fallos = auditarReglas(hoja.cssRules).join('\n');
      expect(fallos).toContain('.a: transition con duración suelta');
      expect(fallos).toContain('.a: transition con curva suelta');
      expect(fallos).toContain('se anima «width»');
      expect(fallos).toContain('.b: animation con duración suelta');
    });

    it('rechaza animar `all` y propiedades de diseño aunque usen tokens', () => {
      for (const propiedad of ['all', 'height', 'margin-left', 'top']) {
        const hoja = hojaDe(`.a { transition: ${propiedad} var(--motion-fast) var(--ease-out); }`);
        expect(auditarReglas(hoja.cssRules).join()).toContain(`se anima «${propiedad}»`);
      }
    });

    it('rechaza propiedades de diseño en @keyframes de entrada', () => {
      const hoja = hojaDe('@keyframes e { from { opacity: 0; width: 0; } to { opacity: 1; } }');
      expect(auditarReglas(hoja.cssRules)).toEqual(['@keyframes e: anima «width» (solo opacity y transform)']);
    });

    it('cada periodo largo solo vale para sus bucles autorizados', () => {
      const cruzado = hojaDe('.d { animation: giro var(--motion-ambiente) var(--ease-linear) infinite; } .e { animation: esqueleto-brillo var(--motion-giro) var(--ease-linear) infinite; }');
      expect(auditarReglas(cruzado.cssRules).length).toBe(2);
    });

    it('--motion-ambiente y --motion-giro valen para sus bucles', () => {
      const giro = hojaDe('.g { animation: giro var(--motion-giro) var(--ease-linear) infinite; }');
      expect(auditarReglas(giro.cssRules)).toEqual([]);
      const bien = hojaDe('.a::after { animation: esqueleto-brillo var(--motion-ambiente) var(--ease-in-out) infinite; }');
      const mal = hojaDe('.b { animation: entrada var(--motion-ambiente) var(--ease-out); } .c { animation: x var(--motion-base) var(--ease-out) infinite; }');
      expect(auditarReglas(bien.cssRules)).toEqual([]);
      expect(auditarReglas(mal.cssRules).length).toBe(2);
    });
  });

  describe('los estilos de la app', () => {
    it('las hojas globales cumplen las reglas', () => {
      const fallos: string[] = [];
      for (const hoja of Array.from(document.styleSheets)) {
        try {
          fallos.push(...auditarReglas(hoja.cssRules));
        } catch {
          /* hoja de otro origen: no es nuestra */
        }
      }
      expect(fallos).toEqual([]);
    });

    it('los estilos de cada componente cumplen las reglas', () => {
      const fallos: string[] = [];
      for (const componente of COMPONENTES_CON_ESTILOS) {
        for (const css of estilosDeComponente(componente)) fallos.push(...auditarReglas(hojaDe(css).cssRules));
      }
      expect(fallos).toEqual([]);
    });

    it('la hoja global sí trae los estilos de movimiento (la guardia no está vacía)', () => {
      const nombres = reglasGlobales().filter((r): r is CSSKeyframesRule => r instanceof CSSKeyframesRule).map((r) => r.name);
      expect(nombres).toContain('entrada');
      expect(nombres).toContain('esqueleto-brillo');
      expect(nombres).toContain('aparecer');
      expect(nombres).toContain('giro');
    });
  });

  describe('los tokens', () => {
    const token = (nombre: string): string => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();

    it('ninguna duración de interfaz supera 200 ms', () => {
      for (const nombre of ['--motion-fast', '--motion-base', '--motion-slow', '--motion-salida']) {
        const ms = parsearDuracionMs(token(nombre));
        expect(ms).not.toBeNull();
        expect(ms as number).toBeLessThanOrEqual(TECHO_MS);
      }
    });

    it('las hojas son la excepción: recorren toda su altura en ≤ 360 ms y se van antes de lo que tardan en llegar', () => {
      const ms = (nombre: string) => parsearDuracionMs(token(nombre)) as number;
      expect(ms('--motion-hoja')).toBeLessThanOrEqual(360);
      expect(ms('--motion-hoja-sale')).toBeLessThan(ms('--motion-hoja'));
    });

    it('microinteracciones de 100–140 ms, entradas de 160–200 ms y escalón de 20–30 ms', () => {
      const ms = (nombre: string) => parsearDuracionMs(token(nombre)) as number;
      expect(ms('--motion-fast')).toBeGreaterThanOrEqual(100);
      expect(ms('--motion-fast')).toBeLessThanOrEqual(140);
      expect(ms('--motion-base')).toBeGreaterThanOrEqual(160);
      expect(ms('--motion-slow')).toBeLessThanOrEqual(TECHO_MS);
      expect(ms('--motion-salida')).toBeLessThanOrEqual(80);
      expect(ms('--motion-escalon')).toBeGreaterThanOrEqual(20);
      expect(ms('--motion-escalon')).toBeLessThanOrEqual(30);
    });

    it('el escalonado entra con los tokens, solo anima los 10 primeros hijos y el escalón es ≤ 30 ms', () => {
      const todas = reglasGlobales().filter((r): r is CSSStyleRule => r instanceof CSSStyleRule);
      expect(todas.find((r) => r.selectorText === '.escalonado > *')?.style.animation).toContain('var(--motion-base)');
      const retrasos = todas.filter((r) => /^\.escalonado > :nth-child\(\d+\)$/.test(r.selectorText));
      expect(retrasos.length).toBe(10);
      for (const r of retrasos) expect(r.style.getPropertyValue('animation-delay')).toContain('var(--motion-escalon)');
      const resto = todas.find((r) => r.selectorText.startsWith('.escalonado > :nth-child(n'));
      expect(resto?.style.getPropertyValue('animation-name')).toBe('none');
    });

    it('«reducir movimiento» pone el desplazamiento en 0, sin escala y con cambios casi instantáneos', () => {
      const bloques: CSSStyleRule[] = [];
      for (const regla of reglasGlobales()) {
        if (!(regla instanceof CSSMediaRule) || !regla.conditionText.includes('prefers-reduced-motion')) continue;
        for (const interna of Array.from(regla.cssRules)) {
          if (interna instanceof CSSStyleRule && interna.selectorText === ':root') bloques.push(interna);
        }
      }
      expect(bloques.length).toBe(1);

      const estilo = bloques[0].style;
      expect(estilo.getPropertyValue('--motion-shift').trim()).toBe('0px');
      expect(estilo.getPropertyValue('--motion-shift-hoja').trim()).toBe('0px');
      expect(estilo.getPropertyValue('--motion-press-scale').trim()).toBe('1');
      for (const nombre of ['--motion-fast', '--motion-base', '--motion-slow', '--motion-salida', '--motion-escalon']) {
        expect(parsearDuracionMs(estilo.getPropertyValue(nombre)) as number).toBeLessThanOrEqual(80);
      }
    });
  });
});
