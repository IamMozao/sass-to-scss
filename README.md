# Sass to SCSS

A small web page that converts indented Sass (`.sass`) to SCSS (`.scss`) right in the browser. Paste your Sass or upload a `.sass` file, and the SCSS updates as you type. Every brace, semicolon and keyword the converter adds is shown in pink.

No build step and no dependencies. Nothing is uploaded anywhere: the conversion runs entirely in your browser.

## Use it

- Open `index.html` in a browser, or
- host it with GitHub Pages: **Settings → Pages → Deploy from a branch → `main` / root**.

Features:

- paste text, upload a file, or drag a file onto the page
- live conversion with line numbers
- indent output with 2 spaces, 4 spaces or tabs
- copy the result with one click
- your last input is kept in your browser for next time

## Use the converter in Node

`sass2scss.js` works on its own:

```js
const sassToScss = require('./sass2scss.js');

const scss = sassToScss(sassSource);        // 2-space indent
const scss4 = sassToScss(sassSource, '    '); // 4-space indent
```

## What it converts

| Sass | SCSS |
| --- | --- |
| Indentation-based nesting | `{ }` blocks |
| Line endings | `;` after declarations and statements |
| `=name($args)` | `@mixin name($args)` |
| `+name($args)` | `@include name($args)` |
| `:property value` (old syntax) | `property: value` |
| `@import foo, bar` | `@import "foo", "bar"` |
| `/* comment` with indented lines | closed `/* ... */` block |
| `// comment` with indented lines | `//` on every line |
| `@if` / `@else if` / `@else` | `} @else {` chains |

It also handles nested properties (`font:` with indented `family:`), selectors split across lines with trailing commas, maps and arguments spread over several lines inside parentheses, `@content` blocks, `using (...)`, interpolation (`#{...}`), and trailing comments after a value.

## Tests

```sh
node test/run.js
```

`test/input.sass` is converted and compared against `test/expected.scss`.

## Limits

This is a line-based converter, not the full Sass parser. It nests by indentation the way Sass does, but it doesn't check that your Sass is valid. If the input has errors, the output will carry them over. For a final check, compile the result with [Dart Sass](https://sass-lang.com/dart-sass/).
