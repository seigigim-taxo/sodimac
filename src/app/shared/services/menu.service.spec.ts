import { MenuService } from './menu.service';

describe('MenuService', () => {
  it('parte cerrado, abre y cierra', () => {
    const menu = new MenuService();
    expect(menu.abierto()).toBeFalse();

    menu.abrir();
    expect(menu.abierto()).toBeTrue();

    menu.cerrar();
    expect(menu.abierto()).toBeFalse();
  });
});
