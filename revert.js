const fs = require('fs');
const path = require('path');

const directory = path.join(__dirname, 'app', 'dashboard');

const replacements = [
  { from: /border-slate-100\/50/g, to: 'border-gray-100' },
  { from: /border-slate-100/g, to: 'border-gray-200' },
  { from: /shadow-\[0_2px_20px_-4px_rgba\(0,0,0,0\.04\)\]/g, to: 'shadow-sm' },
  { from: /shadow-\[0_8px_30px_-4px_rgba\(0,0,0,0\.06\)\]/g, to: 'shadow-md' },
  { from: /rounded-xl/g, to: 'rounded-lg' },
  { from: /rounded-2xl/g, to: 'rounded-xl' },
  { from: /rounded-3xl/g, to: 'rounded-2xl' },
  { from: /bg-slate-50\/80/g, to: 'bg-gray-50' },
  { from: /text-slate-800/g, to: 'text-gray-900' },
  { from: /text-slate-700/g, to: 'text-gray-800' },
  { from: /text-slate-600/g, to: 'text-gray-700' },
  { from: /text-slate-500/g, to: 'text-gray-600' },
  { from: /text-slate-400/g, to: 'text-gray-500' },
  { from: /text-slate-300/g, to: 'text-gray-400' },
  { from: /border-indigo-100\/50/g, to: 'border-indigo-200' },
  { from: /bg-indigo-500/g, to: 'bg-indigo-600' },
  { from: /bg-white\/90 backdrop-blur-md/g, to: 'bg-white' }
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
    console.log(`Reverted: ${file}`);
  }
});

// Revert app/layout.tsx
const layoutPath = path.join(__dirname, 'app', 'layout.tsx');
if (fs.existsSync(layoutPath)) {
  let layoutContent = fs.readFileSync(layoutPath, 'utf8');
  layoutContent = layoutContent.replace('bg-slate-50 text-slate-800', 'bg-white');
  fs.writeFileSync(layoutPath, layoutContent, 'utf8');
  console.log('Reverted app/layout.tsx');
}
