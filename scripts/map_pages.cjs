const fs = require('fs');
const pdf = fs.readFileSync('C:/Users/adars/.gemini/antigravity/brain/6c23f97d-e239-4c2c-becb-e2107813e338/.user_uploaded/media_1796024369161_4b5f5c08.pdf');
const str = pdf.toString('latin1');

// Match all objects: `XX YY obj`
const objRegex = /(\d+)\s+(\d+)\s+obj([\s\S]*?)endobj/g;
let m;
const objects = new Map();

while ((m = objRegex.exec(str)) !== null) {
  const id = `${m[1]} ${m[2]}`;
  const content = m[3];
  objects.set(id, { id, content, index: m.index });
}

console.log('Total objects:', objects.size);

// Find pages
for (const [id, obj] of objects.entries()) {
  if (obj.content.includes('/Type /Page') || obj.content.includes('/Type/Page')) {
    // Look for /Resources or /Contents
    console.log(`\n=== PAGE Object ${id} ===`);
    // Find /XObject references in obj.content or followed resources
    const xobjMatch = obj.content.match(/\/XObject\s*(<<[\s\S]*?>>|\d+\s+\d+\s+R)/);
    if (xobjMatch) {
      console.log('XObject ref in page:', xobjMatch[0]);
      if (xobjMatch[1].endsWith('R')) {
        const resId = xobjMatch[1].replace(/\s*R$/, '');
        const resObj = objects.get(resId);
        if (resObj) console.log('Resolved XObject dict:', resObj.content);
      }
    } else {
      // Find /Resources \d+ \d+ R
      const resMatch = obj.content.match(/\/Resources\s+(\d+\s+\d+)\s+R/);
      if (resMatch) {
        const resObj = objects.get(resMatch[1]);
        if (resObj) {
          const xo = resObj.content.match(/\/XObject\s*(<<[\s\S]*?>>)/);
          if (xo) console.log('Resources XObject:', xo[1]);
          else console.log('Resources snippet:', resObj.content.slice(0, 300));
        }
      }
    }
  }
}
