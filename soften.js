const fs = require('fs');
const path = require('path');

const directory = path.join(__dirname, 'app', 'dashboard');

const replacements = [
  { from: /border-gray-200/g, to: 'border-slate-100' },
  { from: /border-gray-100/g, to: 'border-slate-100/50' },
  { from: /shadow-sm/g, to: 'shadow-[0_2px_20px_-4px_rgba(0,0,0,0.04)]' },
  { from: /shadow-md/g, to: 'shadow-[0_8px_30px_-4px_rgba(0,0,0,0.06)]' },
  { from: /rounded-2xl/g, to: 'rounded-3xl' },
  { from: /rounded-xl/g, to: 'rounded-2xl' },
  { from: /rounded-lg/g, to: 'rounded-xl' },
  { from: /bg-gray-50/g, to: 'bg-slate-50/80' },
  { from: /text-gray-900/g, to: 'text-slate-800' },
  { from: /text-gray-800/g, to: 'text-slate-700' },
  { from: /text-gray-700/g, to: 'text-slate-600' },
  { from: /text-gray-600/g, to: 'text-slate-500' },
  { from: /text-gray-500/g, to: 'text-slate-400' },
  { from: /text-gray-400/g, to: 'text-slate-300' },
  { from: /border-indigo-200/g, to: 'border-indigo-100/50' },
  { from: /bg-indigo-600/g, to: 'bg-indigo-500' },
  { from: /bg-white/g, to: 'bg-white/90 backdrop-blur-md' }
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
    console.log(`Updated: ${file}`);
  }
});

// Also update global background in layout to be softer
const layoutPath = path.join(__dirname, 'app', 'layout.tsx');
if (fs.existsSync(layoutPath)) {
  let layoutContent = fs.readFileSync(layoutPath, 'utf8');
  layoutContent = layoutContent.replace('bg-white', 'bg-slate-50 text-slate-800');
  fs.writeFileSync(layoutPath, layoutContent, 'utf8');
  console.log('Updated app/layout.tsx');
}
