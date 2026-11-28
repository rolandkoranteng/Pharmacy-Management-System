const fs = require('fs');
const path = require('path');

const directory = path.join(__dirname, 'app', 'dashboard');

const replacements = [
  // Since we already appended dark variants, we have to be careful not to mess them up.
  // We just want to replace border-gray-100 and border-gray-200 in the light mode classes.
  { from: /\bborder-gray-200\b/g, to: 'border-gray-100' },
  { from: /\bborder-gray-100\b/g, to: 'border-gray-100/50' }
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
  
  // We need to apply replacements. Wait, if we replace 200 with 100, and then 100 with 100/50,
  // we'll replace the ones we just changed to 100 into 100/50!
  // It's better to do it simultaneously using a single replace with a function.
  
  content = content.replace(/\bborder-gray-200\b|\bborder-gray-100\b/g, (match) => {
    if (match === 'border-gray-200') return 'border-gray-100';
    if (match === 'border-gray-100') return 'border-gray-100/50';
    return match;
  });
  
  if (content !== original) {
    fs.writeFileSync(file, content, 'utf8');
    console.log(`Softened borders: ${file}`);
  }
});
