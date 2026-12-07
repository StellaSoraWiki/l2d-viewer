import { readFile } from 'node:fs/promises';
import { transform } from 'lightningcss';
import { minifyHTMLLiterals } from 'minify-html-literals';

export function minifyRawCss(css) {
  return transform({ filename: 'styles.css', code: Buffer.from(css), minify: true }).code.toString();
}

function minifyInterpolatedCss(css) {
  const expression = '@TEMPLATE_EXPRESSION();';
  const ruleMarker = ':root{--lit-template-expression:0}';
  const dimensionMarker = '2147483647';
  const marked = css
    .replace(/((?:width|inline-size)\s*[<>]=?\s*)@TEMPLATE_EXPRESSION\(\);/g, `$1${dimensionMarker}`)
    .replaceAll(expression, ruleMarker);
  return minifyRawCss(marked)
    .replaceAll(`${dimensionMarker}px`, `${expression}px`)
    .replaceAll(ruleMarker, expression);
}

export function minifySource(source, filename) {
  return minifyHTMLLiterals(source, {
    fileName: filename,
    minifyOptions: {
      collapseWhitespace: true,
      conservativeCollapse: true,
      caseSensitive: true,
      minifyCSS: minifyInterpolatedCss,
    },
  });
}

export function minifyTemplates() {
  return {
    name: 'minify-lit-templates',
    apply: 'build',
    enforce: 'pre',
    async load(id) {
      if (!id.endsWith('.css?raw')) return;
      const css = await readFile(id.slice(0, -4), 'utf8');
      return `export default ${JSON.stringify(minifyRawCss(css))}`;
    },
    transform(source, id) {
      if (!/\/src\/.*\.[jt]s$/.test(id)) return;
      return minifySource(source, id) ?? undefined;
    },
  };
}
