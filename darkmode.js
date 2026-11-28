const fs = require('fs');
const path = require('path');

const directory = path.join(__dirname, 'app', 'dashboard');

const replacements = [
  { from: /\bbg-white\b(?!\s+dark:)/g, to: 'bg-white dark:bg-[#0f1117] dark:border-slate-800' },
  { from: /\bbg-gray-50\/50\b(?!\s+dark:)/g, to: 'bg-gray-50/50 dark:bg-[#0b1120]' },
  { from: /\bbg-gray-50\/80\b(?!\s+dark:)/g, to: 'bg-gray-50/80 dark:bg-[#151b2b]/80' },
  { from: /\bbg-gray-50\/30\b(?!\s+dark:)/g, to: 'bg-gray-50/30 dark:bg-[#151b2b]/30' },
  { from: /\bbg-gray-50\b(?!\s+dark:|\/)/g, to: 'bg-gray-50 dark:bg-[#151b2b]' },
  { from: /\bbg-gray-100\b(?!\s+dark:)/g, to: 'bg-gray-100 dark:bg-[#1e293b]' },
  { from: /\bborder-gray-50\b(?!\s+dark:)/g, to: 'border-gray-50 dark:border-slate-800/40' },
  { from: /\bborder-gray-100\b(?!\s+dark:)/g, to: 'border-gray-100 dark:border-slate-800' },
  { from: /\bborder-gray-200\b(?!\s+dark:)/g, to: 'border-gray-200 dark:border-slate-700' },
  { from: /\btext-gray-900\b(?!\s+dark:)/g, to: 'text-gray-900 dark:text-slate-100' },
  { from: /\btext-gray-800\b(?!\s+dark:)/g, to: 'text-gray-800 dark:text-slate-200' },
  { from: /\btext-gray-700\b(?!\s+dark:)/g, to: 'text-gray-700 dark:text-slate-300' },
  { from: /\btext-gray-600\b(?!\s+dark:)/g, to: 'text-gray-600 dark:text-slate-400' },
  { from: /\btext-gray-500\b(?!\s+dark:)/g, to: 'text-gray-500 dark:text-slate-400' },
  { from: /\btext-gray-400\b(?!\s+dark:)/g, to: 'text-gray-400 dark:text-slate-500' },
  { from: /\bbg-indigo-50\b(?!\s+dark:)/g, to: 'bg-indigo-50 dark:bg-indigo-500/10' },
  { from: /\bborder-indigo-100\b(?!\s+dark:)/g, to: 'border-indigo-100 dark:border-indigo-500/20' },
  { from: /\bborder-indigo-200\b(?!\s+dark:)/g, to: 'border-indigo-200 dark:border-indigo-500/30' },
  { from: /\btext-indigo-600\b(?!\s+dark:)/g, to: 'text-indigo-600 dark:text-indigo-400' },
  { from: /\btext-indigo-700\b(?!\s+dark:)/g, to: 'text-indigo-700 dark:text-indigo-300' },
  { from: /hover:bg-gray-50\b(?!\s+dark:)/g, to: 'hover:bg-gray-50 dark:hover:bg-slate-800/50' },
  { from: /hover:bg-gray-100\b(?!\s+dark:)/g, to: 'hover:bg-gray-100 dark:hover:bg-slate-800' },
  { from: /hover:text-gray-700\b(?!\s+dark:)/g, to: 'hover:text-gray-700 dark:hover:text-slate-300' },
  { from: /hover:text-gray-800\b(?!\s+dark:)/g, to: 'hover:text-gray-800 dark:hover:text-slate-200' },
  { from: /hover:text-gray-900\b(?!\s+dark:)/g, to: 'hover:text-gray-900 dark:hover:text-white' },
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
    console.log(`Updated for dark mode: ${file}`);
  }
});
