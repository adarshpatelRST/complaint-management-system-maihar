const fs = require('fs');
const path = require('path');

const pdf = fs.readFileSync('C:/Users/adars/.gemini/antigravity/brain/6c23f97d-e239-4c2c-becb-e2107813e338/.user_uploaded/media_1796024369161_4b5f5c08.pdf');
const outDir = path.resolve('public/work_images');

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

// Function to extract stream by object number
function extractObject(num) {
  const headerBuf = Buffer.from(`\n${num} 0 obj`);
  let objStart = pdf.indexOf(headerBuf);
  if (objStart === -1) {
    const altHeader = Buffer.from(`${num} 0 obj`);
    objStart = pdf.indexOf(altHeader);
  }
  if (objStart === -1) return null;

  const streamToken = Buffer.from('stream');
  const streamIdx = pdf.indexOf(streamToken, objStart);
  if (streamIdx === -1) return null;

  let sStart = streamIdx + 6;
  if (pdf[sStart] === 0x0d && pdf[sStart + 1] === 0x0a) sStart += 2;
  else if (pdf[sStart] === 0x0a) sStart += 1;

  const endToken = Buffer.from('endstream');
  const endIdx = pdf.indexOf(endToken, sStart);
  if (endIdx === -1) return null;

  let sEnd = endIdx;
  while (sEnd > sStart && (pdf[sEnd - 1] === 0x0a || pdf[sEnd - 1] === 0x0d)) {
    sEnd--;
  }

  const header = pdf.slice(objStart, streamIdx).toString('latin1');
  const data = pdf.slice(sStart, sEnd);
  return { header, data };
}

// Map of pages to image objects from previous analysis:
// Page 1: cover (Image13: 13, Image15: 15, Image38: 38)
// Page 2: Work 1 (SDMF Drain) -> Image78 (78)
// Page 3: Work 2 (Dharmashalas) -> Image96 (96), Image97 (97)
// Page 4: Work 3 (Sports complex shops/hall) -> Image100 (100)
// Page 5: Work 4 (Sanjeevani clinics) -> Image103 (103), Image104 (104)
// Page 6: Work 5 (Muktidhams) -> Image107 (107), Image108 (108)
// Page 7: Work 6 (800 seater auditorium) -> Image113 (113)
// Page 8: Work 6 (Gopalbagh talab) -> Image116 (116)
// Page 9: Work 7 (Vishnu sagar maliyan talab) -> Image119 (119)
// Page 10: Work 8 (Entry gates & football ground) -> Image122 (122), Image123 (123)
// Page 11: Work 9 (Rain basera) -> Image126 (126)
// Page 12: Work 10 (SDRF/SDMF drains) -> Image134 (134)
// Page 13: Work 11 (Kayakalp roads phase 1) -> Image137 (137)
// Page 14: Work 11 & 12 (Kayakalp phase 2 & Mangal bhavan) -> Image140 (140)
// Page 15: Work 13 (Welfare schemes / CMO) -> Image143 (143)

const pageImageMap = [
  { page: 1, name: 'cover', images: [13, 15, 38] },
  { page: 2, name: 'work_01_sdmf_drain', images: [78] },
  { page: 3, name: 'work_02_dharmashala_1', images: [96] },
  { page: 3, name: 'work_02_dharmashala_2', images: [97] },
  { page: 4, name: 'work_03_sports_complex', images: [100] },
  { page: 5, name: 'work_04_sanjeevani_clinic_1', images: [103] },
  { page: 5, name: 'work_04_sanjeevani_clinic_2', images: [104] },
  { page: 6, name: 'work_05_muktidham_1', images: [107] },
  { page: 6, name: 'work_05_muktidham_2', images: [108] },
  { page: 7, name: 'work_06_auditorium', images: [113] },
  { page: 8, name: 'work_06_gopalbagh_talab', images: [116] },
  { page: 9, name: 'work_07_vishnu_sagar', images: [119] },
  { page: 10, name: 'work_08_entry_gate', images: [122] },
  { page: 10, name: 'work_08_football_ground', images: [123] },
  { page: 11, name: 'work_09_rain_basera', images: [126] },
  { page: 12, name: 'work_10_sdrf_drain', images: [134] },
  { page: 13, name: 'work_11_kayakalp_roads_1', images: [137] },
  { page: 14, name: 'work_11_kayakalp_roads_2', images: [140] },
  { page: 15, name: 'work_13_welfare_cmo', images: [143] },
];

for (const entry of pageImageMap) {
  for (const imgNum of entry.images) {
    const res = extractObject(imgNum);
    if (!res) {
      console.log(`Failed to find object ${imgNum} for ${entry.name}`);
      continue;
    }
    const isJpeg = res.data[0] === 0xff && res.data[1] === 0xd8;
    const ext = isJpeg ? 'jpg' : 'bin';
    const filename = `${entry.name}_obj${imgNum}.${ext}`;
    const targetPath = path.join(outDir, filename);
    fs.writeFileSync(targetPath, res.data);
    console.log(`Saved ${filename}: ${res.data.length} bytes, JPEG=${isJpeg}`);
  }
}
