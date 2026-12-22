import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import bcrypt from 'bcryptjs';
import { pool, query } from './pool.js';
import { seedWorksAndNews } from './seedWorksAndNews.js';

const WARDS_SEED = [
  { id: 1, nameHi: 'वार्ड 1 - शारदा देवी पहाड़ी मार्ग / देवीजी', nameEn: 'Ward 1 - Sharda Devi Hill Road / Deviji', lat: 24.2525, lng: 80.7425 },
  { id: 2, nameHi: 'वार्ड 2 - कटरा बाजार', nameEn: 'Ward 2 - Katra Bazar', lat: 24.262, lng: 80.752 },
  { id: 3, nameHi: 'वार्ड 3 - उदयपुर', nameEn: 'Ward 3 - Udaipur', lat: 24.264, lng: 80.7555 },
  { id: 4, nameHi: 'वार्ड 4 - घंटाघर मुख्य बाजार', nameEn: 'Ward 4 - Ghantaghar Main Market', lat: 24.2655, lng: 80.7585 },
  { id: 5, nameHi: 'वार्ड 5 - खेल मैदान, पतेहरा', nameEn: 'Ward 5 - Sports Ground, Patehra', lat: 24.263, lng: 80.768 },
  { id: 6, nameHi: 'वार्ड 6 - पतेहरा, बस स्टैंड क्षेत्र', nameEn: 'Ward 6 - Patehra, Bus Stand Area', lat: 24.2675, lng: 80.762 },
  { id: 7, nameHi: 'वार्ड 7 - हरनामपुर / मानपुर', nameEn: 'Ward 7 - Harnampur / Manpur', lat: 24.2685, lng: 80.754 },
  { id: 8, nameHi: 'वार्ड 8 - पुरानी बस्ती', nameEn: 'Ward 8 - Purani Basti', lat: 24.2695, lng: 80.7605 },
  { id: 9, nameHi: 'वार्ड 9 - सतना रोड', nameEn: 'Ward 9 - Satna Road', lat: 24.2745, lng: 80.763 },
  { id: 10, nameHi: 'वार्ड 10 - हरदुआ कला', nameEn: 'Ward 10 - Hardua Kalan', lat: 24.2725, lng: 80.7565 },
  { id: 11, nameHi: 'वार्ड 11 - इंदिरा नगर', nameEn: 'Ward 11 - Indira Nagar', lat: 24.259, lng: 80.7605 },
  { id: 12, nameHi: 'वार्ड 12 - कटनी रोड / बायपास', nameEn: 'Ward 12 - Katni Road / Bypass', lat: 24.2555, lng: 80.755 },
  { id: 13, nameHi: 'वार्ड 13 - सरला नगर', nameEn: 'Ward 13 - Sarla Nagar', lat: 24.2755, lng: 80.766 },
  { id: 14, nameHi: 'वार्ड 14 - अमरपाटन रोड', nameEn: 'Ward 14 - Amarpatan Road', lat: 24.2602, lng: 80.7805 },
  { id: 15, nameHi: 'वार्ड 15 - बंधवा टोला', nameEn: 'Ward 15 - Bandhwa Tola', lat: 24.254, lng: 80.764 },
  { id: 16, nameHi: 'वार्ड 16 - मैहर नगर विस्तार', nameEn: 'Ward 16 - Maihar Urban Ext', lat: 24.261, lng: 80.751 },
  { id: 18, nameHi: 'वार्ड 18 - मैहर पूर्व', nameEn: 'Ward 18 - Maihar East', lat: 24.266, lng: 80.767 },
  { id: 19, nameHi: 'वार्ड 19 - संजीवनी नगर क्षेत्र', nameEn: 'Ward 19 - Sanjeevani Nagar Area', lat: 24.271, lng: 80.764 },
  { id: 20, nameHi: 'वार्ड 20 - मैहर दक्षिण', nameEn: 'Ward 20 - Maihar South', lat: 24.253, lng: 80.758 },
  { id: 23, nameHi: 'वार्ड 23 - मैहर पश्चिम', nameEn: 'Ward 23 - Maihar West', lat: 24.265, lng: 80.745 },
  { id: 24, nameHi: 'वार्ड 24 - गोपालबाग क्षेत्र', nameEn: 'Ward 24 - Gopalbagh Area', lat: 24.268, lng: 80.749 },
];

const CATEGORIES_SEED = [
  { id: 'handpump', slaHours: 48, labelHi: 'हैंडपंप मरम्मत', labelEn: 'Handpump repair', deptHi: 'जल प्रदाय एवं हैंडपंप शाखा', deptEn: 'Water Works & Handpump Branch' },
  { id: 'water', slaHours: 48, labelHi: 'पेयजल आपूर्ति पाइप लाइन मरम्मत', labelEn: 'Drinking water pipeline repair', deptHi: 'जल प्रदाय शाखा', deptEn: 'Water Works Dept' },
  { id: 'cattle', slaHours: 24, labelHi: 'आवारा, घायल या मृत पशु', labelEn: 'Stray, injured or dead animal', deptHi: 'पशु नियंत्रण एवं स्वच्छता दल', deptEn: 'Cattle Control & Sanitation Squad' },
  { id: 'sanitation', slaHours: 24, labelHi: 'स्वच्छता एवं कचरा', labelEn: 'Sanitation', deptHi: 'स्वास्थ्य एवं स्वच्छता विभाग', deptEn: 'Health & Sanitation Dept' },
  { id: 'roads', slaHours: 120, labelHi: 'सड़क मरम्मत', labelEn: 'Roads', deptHi: 'लोक निर्माण शाखा', deptEn: 'Public Works Dept' },
  { id: 'streetlight', slaHours: 72, labelHi: 'स्ट्रीट लाइट', labelEn: 'Street light', deptHi: 'विद्युत शाखा', deptEn: 'Electrical Wing' },
  { id: 'drainage', slaHours: 48, labelHi: 'नाली एवं जल निकासी', labelEn: 'Drainage', deptHi: 'जल निकासी एवं स्वच्छता', deptEn: 'Drainage & Sanitation' },
  { id: 'other', slaHours: 96, labelHi: 'अन्य नगर समस्या', labelEn: 'Other', deptHi: 'सामान्य प्रशासन', deptEn: 'General Administration' },
  { id: 'app_issue', slaHours: 24, labelHi: 'ऐप संबंधित समस्या (Admin)', labelEn: 'App Related Issue (Admin)', deptHi: 'नगर पालिका IT एवं प्रशासन', deptEn: 'Municipal IT & Admin' },
];

export async function runDbInit() {
  const schemaPath = path.resolve(process.cwd(), '../docs/database-schema.sql');
  if (!fs.existsSync(schemaPath)) {
    throw new Error(`Schema file not found at ${schemaPath}`);
  }
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(sql);

  for (const w of WARDS_SEED) {
    await query(
      `INSERT INTO wards (id, name_hi, name_en, center_lat, center_lng)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [w.id, w.nameHi, w.nameEn, w.lat, w.lng]
    );
  }

  for (const c of CATEGORIES_SEED) {
    await query(
      `INSERT INTO complaint_categories (id, sla_hours, label_hi, label_en, dept_hi, dept_en)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO NOTHING`,
      [c.id, c.slaHours, c.labelHi, c.labelEn, c.deptHi, c.deptEn]
    );
  }

  const defaultPinHash = await bcrypt.hash('1234', 10);
  await query(
    `INSERT INTO employees (emp_code, name_hi, name_en, mobile, role, department_id, password_hash)
     VALUES ('EMP-ADM-01', 'नगर पालिका IT एडमिन', 'Municipal IT Admin', '9800000099', 'admin', 'all', $1)
     ON CONFLICT (emp_code) DO NOTHING`,
    [defaultPinHash]
  );

  await query(
    `INSERT INTO temple_live_feed (
      id, crowd_level, wait_time_minutes, ropeway_status,
      ropeway_note_hi, ropeway_note_en, stairs_note_hi, stairs_note_en,
      aarti_timings_json, facilities_json
    ) VALUES (
      1, 'moderate', 35, 'running',
      'रोपवे सामान्य रूप से संचालित (प्रातः 6:00 से सायं 7:00 बजे तक)।',
      'Ropeway operating normally (6:00 AM to 7:00 PM).',
      '1,063 सीढ़ियाँ · छायादार शेड, विश्राम स्थल व पेयजल पॉइंट उपलब्ध।',
      '1,063 steps · Shaded canopies, rest shelters & drinking water available.',
      '[]'::jsonb,
      '[]'::jsonb
    ) ON CONFLICT (id) DO NOTHING`
  );

  const rpcSchemaPath = path.resolve(process.cwd(), '../docs/amplify-rpc-schema.sql');
  if (fs.existsSync(rpcSchemaPath)) {
    const rpcSql = fs.readFileSync(rpcSchemaPath, 'utf8');
    await pool.query(rpcSql);
  }

  await seedWorksAndNews();

  console.log('Database schema & initial master records verified successfully.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runDbInit()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
