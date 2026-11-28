const fs = require('fs');
const path = require('path');

const directory = path.join(__dirname, 'app', 'dashboard');

const replacements = [
  { from: /\bborder-gray-50\b/g, to: 'border-black/5' },
  { from: /\bborder-gray-100\b/g, to: 'border-black/5' },
  { from: /\bborder-gray-200\b/g, to: 'border-black/5' },
  { from: /dark:border-slate-800\/40/g, to: 'dark:border-white/5' },
  { from: /dark:border-slate-800\/30/g, to: 'dark:border-white/5' },
  { from: /dark:border-slate-800\b/g, to: 'dark:border-white/5' },
  { from: /dark:border-slate-700\b/g, to: 'dark:border-white/5' },
];

function walkDir(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      results = results.concat(walkDir(filePath));
    } else if (filePath.endsWith('.tsx')) {
      results.push(filePath);
    }
  });
  return results;
}

const files = walkDir(directory);

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  let original = content;
  
  replacements.forEach(r => {
    content = content.replace(r.from, r.to);
  });
  
  if (content !== original) {
    fs.writeFileSync(file, content, 'utf8');
    console.log(`Updated borders in: ${file}`);
  }
});

// Also update layout
const layoutPath = path.join(__dirname, 'app', 'layout.tsx');
if (fs.existsSync(layoutPath)) {
  let content = fs.readFileSync(layoutPath, 'utf8');
  let original = content;
  replacements.forEach(r => {
    content = content.replace(r.from, r.to);
  });
  if (content !== original) {
    fs.writeFileSync(layoutPath, content, 'utf8');
    console.log('Updated app/layout.tsx');
  }
}
