// Run with: node test/run.js
const fs = require('fs');
const path = require('path');
const sassToScss = require('../sass2scss.js');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const input = read('input.sass');
const expected = read('expected.scss');

let failed = 0;
function check(name, ok) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name);
  if (!ok) failed++;
}

const out = sassToScss(input);
check('fixture converts to expected.scss', out === expected);
check('marked output strips back to plain output', sassToScss.strip(sassToScss(input, '  ', true)) === out);
check('tab indent option', sassToScss('.a\n  color: red\n', '\t') === '.a {\n\tcolor: red;\n}\n');
check('empty input gives empty output', sassToScss('') === '');
check('Windows line endings', sassToScss('.a\r\n  b: c\r\n') === '.a {\n  b: c;\n}\n');

if (failed) {
  console.error(failed + ' test(s) failed');
  process.exit(1);
}
console.log('All tests passed');
