const fs = require('fs');
const path = require('path');

const srcDir = path.resolve('public/work_images');
const destDir = path.resolve('src/assets/images/works');

if (!fs.existsSync(destDir)) {
  fs.mkdirSync(destDir, { recursive: true });
}

const copyList = [
  { from: 'work_01_sdmf_drain_obj78.jpg', to: 'work_01_sdmf_drain.jpg' },
  { from: 'work_02_dharmashala_1_obj96.jpg', to: 'work_02_sahu_dharmashala.jpg' },
  { from: 'work_02_dharmashala_2_obj97.jpg', to: 'work_02_parshuram_dharmashala.jpg' },
  { from: 'work_03_sports_complex_obj100.jpg', to: 'work_03_sports_complex.jpg' },
  { from: 'work_04_sanjeevani_clinic_1_obj103.jpg', to: 'work_04_sanjeevani_clinic_1.jpg' },
  { from: 'work_04_sanjeevani_clinic_2_obj104.jpg', to: 'work_04_sanjeevani_clinic_2.jpg' },
  { from: 'work_05_muktidham_1_obj107.jpg', to: 'work_05_muktidham_1.jpg' },
  { from: 'work_05_muktidham_2_obj108.jpg', to: 'work_05_muktidham_2.jpg' },
  { from: 'work_06_auditorium_obj113.jpg', to: 'work_06_auditorium.jpg' },
  { from: 'work_06_gopalbagh_talab_obj116.jpg', to: 'work_06_gopalbagh_talab.jpg' },
  { from: 'work_07_vishnu_sagar_obj119.jpg', to: 'work_07_vishnu_sagar.jpg' },
  { from: 'work_08_entry_gate_obj122.jpg', to: 'work_08_entry_gate.jpg' },
  { from: 'work_08_football_ground_obj123.jpg', to: 'work_08_football_ground.jpg' },
  { from: 'work_09_rain_basera_obj126.jpg', to: 'work_09_rain_basera.jpg' },
  { from: 'work_10_sdrf_drain_obj134.jpg', to: 'work_10_sdrf_drain.jpg' },
  { from: 'work_11_kayakalp_roads_1_obj137.jpg', to: 'work_11_kayakalp_roads_1.jpg' },
  { from: 'work_11_kayakalp_roads_2_obj140.jpg', to: 'work_11_kayakalp_roads_2.jpg' },
  { from: 'work_11_kayakalp_roads_2_obj140.jpg', to: 'work_12_mangal_bhavan.jpg' },
];

for (const item of copyList) {
  const src = path.join(srcDir, item.from);
  const dest = path.join(destDir, item.to);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
    console.log(`Copied ${item.from} -> ${dest}`);
  } else {
    console.warn(`Source not found: ${src}`);
  }
}
