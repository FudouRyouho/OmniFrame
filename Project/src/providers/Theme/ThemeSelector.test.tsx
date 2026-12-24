// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_THEME, THEMES } from './theme-base';
import { ThemeProvider } from './theme-context';
import ThemeSelector from './ThemeSelector';

const renderSelector = () => render(<ThemeProvider><ThemeSelector /></ThemeProvider>);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('temas', () => {
  const css = readFileSync('src/styles/themes.css', 'utf8');

  it.each(THEMES.map(({ id }) => id))('%s tiene sus cuatro colores y su emblema', (id) => {
    const body = css.match(new RegExp(`\\.theme-${id} \\{([^}]*--ui-bg:[^}]*)\\}`))?.[1] ?? '';
    for (const token of ['bg', 'primary', 'secondary', 'accent']) {
      expect(body).toMatch(new RegExp(`--ui-${token}: #[0-9a-f]{6};`));
    }
    expect(existsSync(`public/assets/themes/${id}.png`)).toBe(true);
  });
});

describe('ThemeSelector', () => {
  it('ofrece los 20 temas del juego, con el activo marcado', () => {
    renderSelector();
    expect(screen.getAllByRole('button')).toHaveLength(20);
    expect(screen.getByRole('button', { pressed: true })).toHaveTextContent('Fortuna');
  });

  it('al elegir uno lo aplica, saca el anterior y lo recuerda', async () => {
    const { unmount } = renderSelector();
    await userEvent.click(screen.getByRole('button', { name: 'Orokin' }));
    expect(document.documentElement).toHaveClass('theme-orokin');
    expect(document.documentElement).not.toHaveClass(`theme-${DEFAULT_THEME}`);
    unmount();
    renderSelector();
    expect(screen.getByRole('button', { pressed: true })).toHaveTextContent('Orokin');
  });

  it('un tema guardado que ya no existe cae en el tema por defecto', () => {
    localStorage.setItem('themeColor', 'infested');
    renderSelector();
    expect(document.documentElement).toHaveClass(`theme-${DEFAULT_THEME}`);
  });

  it('el buscador filtra por nombre y avisa cuando no hay resultados', async () => {
    renderSelector();
    const search = screen.getByRole('searchbox', { name: 'Search themes' });
    await userEvent.type(search, 'lotus');
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Dark Lotus', 'Lotus']);
    await userEvent.type(search, 'x');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('No themes match "lotusx"')).toBeInTheDocument();
  });
});
