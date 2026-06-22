const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, 'src');

let results = [];

function walk(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      walk(fullPath);
    } else if (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx') || fullPath.endsWith('.js') || fullPath.endsWith('.jsx')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const lines = content.split('\n').length;
      if (lines > 300) {
        results.push({ file: fullPath.replace(srcDir, ''), lines });
      }
    }
  }
}

walk(srcDir);
results.sort((a, b) => b.lines - a.lines);
console.log(JSON.stringify(results, null, 2));
