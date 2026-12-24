// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FormattedText } from './FormattedText';

afterEach(cleanup);
const textOf = (text: string) => render(<FormattedText text={text} />).container.textContent;

describe('FormattedText', () => {
  it('no repite el nombre del daño cuando el texto ya lo escribe', () => {
    expect(textOf('inflict <DT_SLASH_COLOR>Slash Status.')).toBe('inflict Slash Status.');
  });

  it('lo escribe cuando el texto sólo trae el tag', () => {
    expect(textOf('+20 <DT_HEAT> Damage')).toBe('+20 Heat Damage');
  });
});
