const fs = require('fs');
const path = require('path');

const directory = path.join(__dirname, 'app', 'dashboard');

const replacements = [
  { from: /(?<!-)border(?!\S)/g, to: 'border-[0.5px]' },
  { from: /(?<!-)border-b(?!\S)/g, to: 'border-b-[0.5px]' },
  { from: /(?<!-)border-t(?!\S)/g, to: 'border-t-[0.5px]' },
  { from: /(?<!-)border-r(?!\S)/g, to: 'border-r-[0.5px]' },
  { from: /(?<!-)border-l(?!\S)/g, to: 'border-l-[0.5px]' },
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
    console.log(`Thinned borders in: ${file}`);
  }
});
