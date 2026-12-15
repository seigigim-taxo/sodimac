import { retirarBienvenida } from './retirar-bienvenida';

describe('retirarBienvenida', () => {
  const montar = (estilo = '') => {
    const portada = document.createElement('div');
    portada.id = 'bienvenida';
    portada.setAttribute('style', estilo);
    document.body.appendChild(portada);
    return portada;
  };

  afterEach(() => document.getElementById('bienvenida')?.remove());

  it('sin portada no hace nada', async () => {
    await expectAsync(retirarBienvenida()).toBeResolved();
  });

  it('sin animaciones (reducir movimiento) la quita enseguida', async () => {
    const portada = montar();

    await retirarBienvenida();

    expect(portada.isConnected).toBeFalse();
  });

  it('espera a que termine la entrada y recién entonces marca la salida', async () => {
    const portada = montar();
    const entrada = portada.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 10_000, fill: 'both' });

    const fin = retirarBienvenida();
    await Promise.resolve();
    expect(portada.classList).not.toContain('sale');
    entrada.finish();
    await fin;

    expect(portada.classList).toContain('sale');
    expect(portada.isConnected).toBeFalse();
  });

  it('un toque la salta aunque la entrada no haya terminado', async () => {
    const portada = montar();
    const entrada = portada.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 10_000 });

    const fin = retirarBienvenida();
    portada.click();
    await Promise.resolve();
    await Promise.resolve();
    entrada.cancel();
    await fin;

    expect(portada.isConnected).toBeFalse();
  });
});
