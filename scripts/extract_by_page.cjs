const fs = require('fs');
const path = require('path');

const pdf = fs.readFileSync('C:/Users/adars/.gemini/antigravity/brain/6c23f97d-e239-4c2c-becb-e2107813e338/.user_uploaded/media_1796024369161_4b5f5c08.pdf');
const str = pdf.toString('latin1');

const outDir = path.resolve('public/work_images');
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

// Map all objects
const objRegex = /(\d+)\s+(\d+)\s+obj([\s\S]*?)endobj/g;
let m;
const objects = new Map();

while ((m = objRegex.exec(str)) !== null) {
  const num = parseInt(m[1], 10);
  const gen = parseInt(m[2], 10);
  const key = `${num} ${gen}`;
  const raw = m[3];
  
  // check if has stream
  const streamIdx = raw.indexOf('stream');
  let dict = raw;
  let stream = null;
  if (streamIdx !== -1) {
    dict = raw.slice(0, streamIdx);
    let sStart = m.index + m[0].indexOf('stream') + 6;
    if (pdf[sStart] === 0x0d && pdf[sStart+1] === 0x0a) sStart += 2;
    else if (pdf[sStart] === 0x0a) sStart += 1;
    const endstreamPos = str.indexOf('endstream', sStart);
    let sEnd = endstreamPos;
    while (sEnd > sStart && (pdf[sEnd-1] === 0x0a || pdf[sEnd-1] === 0x0d)) {
      sEnd--;
    }
    stream = pdf.slice(sStart, sEnd);
  }
  objects.set(key, { num, gen, dict, stream });
}

// Find Root -> Pages -> Kids
let rootObj = null;
for (const [k, v] of objects.entries()) {
  if (v.dict.includes('/Root')) {
    const rootMatch = v.dict.match(/\/Root\s+(\d+\s+\d+)\s+R/);
    if (rootMatch) rootObj = objects.get(rootMatch[1]);
  }
}
if (!rootObj) {
  // Try 1 0
  rootObj = objects.get('1 0');
}

console.log('Root obj:', rootObj ? rootObj.dict : 'null');
const pagesMatch = rootObj.dict.match(/\/Pages\s+(\d+\s+\d+)\s+R/);
const pagesObj = objects.get(pagesMatch[1]);
console.log('Pages obj:', pagesObj.dict);

function getKids(pObj) {
  const kidsMatch = pObj.dict.match(/\/Kids\s*\[([\s\S]*?)\]/);
  if (!kidsMatch) return [];
  const refs = kidsMatch[1].match(/\d+\s+\d+\s+R/g) || [];
  let res = [];
  for (const r of refs) {
    const kKey = r.replace(/\s*R$/, '');
    const kObj = objects.get(kKey);
    if (kObj.dict.includes('/Type /Pages') || kObj.dict.includes('/Type/Pages')) {
      res = res.concat(getKids(kObj));
    } else {
      res.push(kObj);
    }
  }
  return res;
}

const pageList = getKids(pagesObj);
console.log(`Resolved ${pageList.length} pages in order.`);

pageList.forEach((page, pIdx) => {
  const pageNum = pIdx + 1;
  console.log(`\n--- PAGE ${pageNum} (Obj ${page.num} ${page.gen}) ---`);
  
  // Find all XObject references in this page dict or its resources
  const xmatches = page.dict.match(/\/Image\w+\s+(\d+\s+\d+)\s+R/g) || [];
  console.log(`Page ${pageNum} images:`, xmatches);
  
  xmatches.forEach((xm, imgIdx) => {
    const ref = xm.match(/\d+\s+\d+/)[0];
    const imgObj = objects.get(ref);
    if (imgObj && imgObj.stream) {
      const isJpeg = imgObj.dict.includes('/DCTDecode');
      const filename = `page_${String(pageNum).padStart(2, '0')}_img_${imgIdx + 1}.jpg`;
      const outPath = path.join(outDir, filename);
      if (imgObj.stream[0] === 0xff && imgObj.stream[1] === 0xd8) {
        fs.writeFileSync(outPath, imgObj.stream);
        console.log(`  Saved ${filename}: ${imgObj.stream.length} bytes (JPEG)`);
      } else {
        console.log(`  Stream for ${filename} not raw JPEG, len=${imgObj.stream.length}, dict=${imgObj.dict.slice(0, 100)}`);
      }
    }
  });
});
