import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { categoryOf, ITEM_CATEGORIES } from './category-icons';

describe('categoryOf', () => {
  it('todos los íconos existen, salvo el que se sabe que falta', () => {
    const icons = ITEM_CATEGORIES.map((key) => categoryOf(key).icon);
    // Sin equivalente en la wiki: lo aporta el usuario.
    expect(icons.filter((icon) => !existsSync(`public${icon}`))).toEqual(['/assets/ui/Category/Companion/Hound.png']);
  });

  it('nadie más escribe la ruta de un ícono de categoría', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).map((file) => file.replaceAll('\\', '/'));
    const writers = files.filter((file) => /\.(tsx?|css)$/.test(file) && !/\.test\./.test(file))
      .filter((file) => readFileSync(join('src', file), 'utf8').includes('assets/ui/Category'));
    expect(writers).toEqual(['lib/i18n/category-icons.ts']);
  });
});
