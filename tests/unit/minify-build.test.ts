import { describe, expect, it } from 'vitest';
import { minifySource, minifyRawCss } from '../../scripts/minify-build.mjs';

describe('production template minification', () => {
  it('minifies Lit templates while retaining expressions and whitespace in preformatted text', () => {
    const source = 'const x = html`\n  <div>  Hello ${name}  </div>\n  <pre>  keep  spaces  </pre>\n`;';
    const output = minifySource(source, 'component.ts')!.code;
    expect(output).toContain('${name}');
    expect(output).toContain('<pre>  keep  spaces  </pre>');
    expect(output.length).toBeLessThan(source.length);
  });

  it('minifies modern nested CSS and preserves an interpolated stylesheet', () => {
    const source = 'const x = css`\n ${unsafeCSS(styles)}\n :host { color: red; & a { color: blue; } }\n`;';
    const output = minifySource(source, 'styles.ts')!.code;
    expect(output).toContain('${unsafeCSS(styles)}');
    expect(output).toContain('& a');
    expect(output.length).toBeLessThan(source.length);
    expect(minifyRawCss('a { color: red; }')).toBe('a{color:red}');
  });

  it('preserves CSS interpolations inside container query values and at stylesheet level', () => {
    const source = 'const x = css`\n  @container (width < ${unsafeCSS(width)}px) { a { color: red; } }\n  ${unsafeCSS(styles)}\n`;';
    const output = minifySource(source, 'container-styles.ts')!.code;
    expect(output).toContain('${unsafeCSS(width)}px');
    expect(output).toContain('${unsafeCSS(styles)}');
  });
});
