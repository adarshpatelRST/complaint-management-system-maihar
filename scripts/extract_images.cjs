const fs = require('fs');
const path = require('path');

const pdfPath = 'C:/Users/adars/.gemini/antigravity/brain/6c23f97d-e239-4c2c-becb-e2107813e338/.user_uploaded/media_1796024369161_4b5f5c08.pdf';
const outDir = path.resolve('public/work_images');

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

const buf = fs.readFileSync(pdfPath);
console.log('PDF size:', buf.length);

let count = 0;
let idx = 0;

while ((idx = buf.indexOf(Buffer.from('stream'), idx)) !== -1) {
  const headerStart = Math.max(0, idx - 500);
  const header = buf.slice(headerStart, idx).toString('latin1');
  
  if (header.includes('/Subtype /Image') || header.includes('/Subtype/Image')) {
    count++;
    const isJpeg = header.includes('/DCTDecode') || header.includes('/Filter/DCTDecode');
    
    // Find the end of 'stream' keyword (which is followed by \r\n or \n)
    let streamStart = idx + 6;
    if (buf[streamStart] === 0x0d && buf[streamStart + 1] === 0x0a) {
      streamStart += 2;
    } else if (buf[streamStart] === 0x0a) {
      streamStart += 1;
    }
    
    const streamEnd = buf.indexOf(Buffer.from('endstream'), streamStart);
    if (streamEnd !== -1) {
      let data = buf.slice(streamStart, streamEnd);
      // Trim trailing CR/LF before endstream
      while (data.length > 0 && (data[data.length - 1] === 0x0a || data[data.length - 1] === 0x0d)) {
        data = data.slice(0, data.length - 1);
      }
      
      console.log(`Image #${count}: offset ${streamStart}-${streamEnd}, len=${data.length}, isJpeg=${isJpeg}`);
      
      // If it's JPEG or starts with FF D8
      if (data[0] === 0xff && data[1] === 0xd8) {
        const filePath = path.join(outDir, `img_${String(count).padStart(2, '0')}.jpg`);
        fs.writeFileSync(filePath, data);
        console.log(`Saved JPEG: ${filePath} (${data.length} bytes)`);
      } else {
        console.log(`Image #${count} is not raw JPEG (magic: ${data.slice(0, 4).toString('hex')})`);
      }
    }
  }
  idx += 6;
}

console.log(`Done. Found ${count} image objects.`);
