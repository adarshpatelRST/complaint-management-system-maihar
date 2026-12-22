import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { pool } from './pool.js';

interface MediaAssetSeed {
  id: string;
  folder: 'works' | 'news';
  relPath: string;
}

const MEDIA_ASSETS: Record<string, MediaAssetSeed> = {
  sdmfDrain: {
    id: 'a1000000-0000-4000-8000-000000000001',
    folder: 'works',
    relPath: 'src/assets/images/works/work_01_sdmf_drain.jpg',
  },
  sahuDharmashala: {
    id: 'a1000000-0000-4000-8000-000000000002',
    folder: 'works',
    relPath: 'src/assets/images/works/work_02_sahu_dharmashala.jpg',
  },
  parshuramDharmashala: {
    id: 'a1000000-0000-4000-8000-000000000003',
    folder: 'works',
    relPath: 'src/assets/images/works/work_02_parshuram_dharmashala.jpg',
  },
  sportsComplex: {
    id: 'a1000000-0000-4000-8000-000000000004',
    folder: 'works',
    relPath: 'src/assets/images/works/work_03_sports_complex.jpg',
  },
  sanjeevaniClinic1: {
    id: 'a1000000-0000-4000-8000-000000000005',
    folder: 'works',
    relPath: 'src/assets/images/works/work_04_sanjeevani_clinic_1.jpg',
  },
  sanjeevaniClinic2: {
    id: 'a1000000-0000-4000-8000-000000000006',
    folder: 'works',
    relPath: 'src/assets/images/works/work_04_sanjeevani_clinic_2.jpg',
  },
  muktidham1: {
    id: 'a1000000-0000-4000-8000-000000000007',
    folder: 'works',
    relPath: 'src/assets/images/works/work_05_muktidham_1.jpg',
  },
  muktidham2: {
    id: 'a1000000-0000-4000-8000-000000000008',
    folder: 'works',
    relPath: 'src/assets/images/works/work_05_muktidham_2.jpg',
  },
  auditorium: {
    id: 'a1000000-0000-4000-8000-000000000009',
    folder: 'works',
    relPath: 'src/assets/images/works/work_06_auditorium.jpg',
  },
  gopalbaghTalab: {
    id: 'a1000000-0000-4000-8000-000000000010',
    folder: 'works',
    relPath: 'src/assets/images/works/work_06_gopalbagh_talab.jpg',
  },
  vishnuSagar: {
    id: 'a1000000-0000-4000-8000-000000000011',
    folder: 'works',
    relPath: 'src/assets/images/works/work_07_vishnu_sagar.jpg',
  },
  entryGate: {
    id: 'a1000000-0000-4000-8000-000000000012',
    folder: 'works',
    relPath: 'src/assets/images/works/work_08_entry_gate.jpg',
  },
  footballGround: {
    id: 'a1000000-0000-4000-8000-000000000013',
    folder: 'works',
    relPath: 'src/assets/images/works/work_08_football_ground.jpg',
  },
  rainBasera: {
    id: 'a1000000-0000-4000-8000-000000000014',
    folder: 'works',
    relPath: 'src/assets/images/works/work_09_rain_basera.jpg',
  },
  sdrfDrain: {
    id: 'a1000000-0000-4000-8000-000000000015',
    folder: 'works',
    relPath: 'src/assets/images/works/work_10_sdrf_drain.jpg',
  },
  kayakalpRoads1: {
    id: 'a1000000-0000-4000-8000-000000000016',
    folder: 'works',
    relPath: 'src/assets/images/works/work_11_kayakalp_roads_1.jpg',
  },
  kayakalpRoads2: {
    id: 'a1000000-0000-4000-8000-000000000017',
    folder: 'works',
    relPath: 'src/assets/images/works/work_11_kayakalp_roads_2.jpg',
  },
  mangalBhavan: {
    id: 'a1000000-0000-4000-8000-000000000018',
    folder: 'works',
    relPath: 'src/assets/images/works/work_12_mangal_bhavan.jpg',
  },
  ghantaghar: {
    id: 'a1000000-0000-4000-8000-000000000019',
    folder: 'works',
    relPath: 'src/assets/images/maihar_ghantaghar_town_1795168386525.jpg',
  },
  maiharCleanStreet: {
    id: 'a1000000-0000-4000-8000-000000000020',
    folder: 'news',
    relPath: 'src/assets/images/maihar_clean_street_1795168386862.jpg',
  },
  temple: {
    id: 'a1000000-0000-4000-8000-000000000021',
    folder: 'news',
    relPath: 'src/assets/images/maihar_sharda_temple_1795168401598.jpg',
  },
};

const ref = (key: keyof typeof MEDIA_ASSETS) => `pgmedia://${MEDIA_ASSETS[key].id}`;

const WORKS_SEED = [
  {
    id: 'ach-sdmf-drain',
    titleHi: 'साक्षी होटल से अमड़ा नाला तक स्टॉर्म वाटर ड्रेन निर्माण (SDMF)',
    titleEn: 'Storm Water Drain Construction: Sakshi Hotel to Amda Nala under SDMF',
    category: 'water',
    categoryLabelHi: 'जल प्रदाय व ड्रेनेज',
    categoryLabelEn: 'Drainage & Water',
    descriptionHi:
      'एस.डी.एम.एफ. योजना अंतर्गत साक्षी होटल से अमड़ा नाला तक आर.सी.सी. स्टॉर्म वाटर ड्रेन का निर्माण। अमरपाटन रोड वार्ड क्र. 14 में जलभराव समस्या का स्थायी निवारण एवं सुदृढ़ जल निकासी व्यवस्था पूर्ण।',
    descriptionEn:
      'Construction of RCC Storm Water Drain from Sakshi Hotel to Amda Nala under SDMF scheme, effectively resolving monsoon waterlogging issues along Amarpatan Road in Ward 14.',
    completionDate: 'दिसंबर 2024',
    wardId: 14,
    wardNameHi: 'वार्ड 14 - अमरपाटन रोड',
    wardNameEn: 'Ward 14 - Amarpatan Road',
    budget: '₹ 1.12 करोड़',
    keyMetricValue: '₹ 1.12 Cr',
    keyMetricLabelHi: 'ड्रेन निर्माण पूर्ण',
    keyMetricLabelEn: 'Drain Construction Completed',
    photoBefore: null,
    photoAfter: null,
    photo: ref('sdmfDrain'),
    photos: [ref('sdmfDrain')],
    statusBadgeHi: 'सफलतापूर्वक पूर्ण',
    statusBadgeEn: 'Completed',
    sortOrder: 1,
  },
  {
    id: 'ach-dharmashala-deviji',
    titleHi: 'वार्ड 1 देवीजी क्षेत्र में साहू समाज एवं परशुराम आश्रम धर्मशाला निर्माण',
    titleEn: 'Sahu Samaj & Parshuram Ashram Dharmashala Construction at Deviji Area, Ward 1',
    category: 'pilgrim',
    categoryLabelHi: 'तीर्थ सेवा व आश्रय',
    categoryLabelEn: 'Pilgrim & Shelters',
    descriptionHi:
      'विशेष निधि अंतर्गत वार्ड क्र. 01 देवीजी क्षेत्र साहिलारा में साहू समाज धर्मशाला (लागत ₹59.45 लाख) एवं परशुराम आश्रम धर्मशाला (लागत ₹59.45 लाख) का भव्य निर्माण। माँ शारदा धाम आने वाले तीर्थयात्रियों एवं सामाजिक आयोजनों हेतु सर्वसुविधायुक्त व्यवस्था।',
    descriptionEn:
      'Under Special Fund, construction of two grand community rest houses: Sahu Samaj Dharmashala (₹59.45 Lakh) and Parshuram Ashram Dharmashala (₹59.45 Lakh) in Ward 1 Deviji area for Maa Sharda pilgrims.',
    completionDate: 'नवंबर 2024',
    wardId: 1,
    wardNameHi: 'वार्ड 1 - देवीजी क्षेत्र / साहिलारा',
    wardNameEn: 'Ward 1 - Deviji Area / Sahilara',
    budget: '₹ 1.189 करोड़',
    keyMetricValue: '2 विशाल धर्मशालाएं',
    keyMetricLabelHi: 'तीर्थयात्री व सामाजिक सुविधा',
    keyMetricLabelEn: 'Pilgrim Facilities Built',
    photoBefore: ref('sahuDharmashala'),
    photoAfter: ref('parshuramDharmashala'),
    photo: ref('sahuDharmashala'),
    photos: [ref('sahuDharmashala'), ref('parshuramDharmashala')],
    statusBadgeHi: 'सफलतापूर्वक पूर्ण',
    statusBadgeEn: 'Completed',
    sortOrder: 2,
  },
  {
    id: 'ach-idsmt-sports-complex',
    titleHi: 'वार्ड 5 खेल मैदान परिसर में अतिरिक्त दुकानें एवं बहुउद्देशीय हॉल निर्माण',
    titleEn: 'Additional Commercial Shops & Multipurpose Community Hall at Ward 5 Sports Ground',
    category: 'beautification',
    categoryLabelHi: 'सौंदर्यीकरण व भवन',
    categoryLabelEn: 'Beautification & Halls',
    descriptionHi:
      'आई.डी.एस.एम.टी. योजना अंतर्गत खेल मैदान परिसर वार्ड क्र. 05 (जेल रोड/पतेहरा) में 10 अतिरिक्त दुकानों का निर्माण (लागत ₹39.19 लाख) एवं भव्य बहुउद्देशीय हॉल का निर्माण (लागत ₹37.11 लाख)। व्यापारिक एवं नागरिक खेल गतिविधियों को सुदृढ़ बढ़ावा।',
    descriptionEn:
      'Construction of 10 commercial shops (₹39.19 Lakh) and a grand multipurpose hall (₹37.11 Lakh) under IDSMT Scheme at Ward 5 Sports Ground near Jail Road.',
    completionDate: 'अक्टूबर 2024',
    wardId: 5,
    wardNameHi: 'वार्ड 5 - खेल मैदान, पतेहरा',
    wardNameEn: 'Ward 5 - Sports Ground, Patehra',
    budget: '₹ 76.30 लाख',
    keyMetricValue: '10 दुकानें + हॉल',
    keyMetricLabelHi: 'व्यापारिक व नागरिक परिसर',
    keyMetricLabelEn: 'Commercial & Community Complex',
    photoBefore: null,
    photoAfter: null,
    photo: ref('sportsComplex'),
    photos: [ref('sportsComplex')],
    statusBadgeHi: 'सफलतापूर्वक पूर्ण',
    statusBadgeEn: 'Completed',
    sortOrder: 3,
  },
  {
    id: 'ach-sanjeevani-clinics',
    titleHi: 'वार्ड 03 एवं वार्ड 19 में दो संजीवनी क्लीनिक भवनों का निर्माण',
    titleEn: 'Two Sanjeevani Clinic Primary Healthcare Centers in Ward 03 & Ward 19',
    category: 'sanitation',
    categoryLabelHi: 'स्वास्थ्य व स्वच्छता',
    categoryLabelEn: 'Health & Sanitation',
    descriptionHi:
      'मुख्यमंत्री संजीवनी क्लीनिक योजना अंतर्गत वार्ड क्र. 03 (उदयपुर) एवं वार्ड क्र. 19 में नागरिकों को उनके घर के समीप निःशुल्क प्राथमिक स्वास्थ्य जांच, दवाइयां व उपचार उपलब्ध कराने हेतु दो आधुनिक संजीवनी क्लीनिक भवनों का निर्माण पूर्ण।',
    descriptionEn:
      'Under CM Sanjeevani Clinic Scheme, construction of two modern primary healthcare clinic buildings in Ward 03 (Udaipur) and Ward 19 providing free medical tests, consultations, and medicines.',
    completionDate: 'सितंबर 2024',
    wardId: 3,
    wardNameHi: 'वार्ड 3 (उदयपुर) एवं वार्ड 19',
    wardNameEn: 'Ward 3 (Udaipur) & Ward 19',
    budget: '₹ 55.00 लाख',
    keyMetricValue: '2 क्लीनिक',
    keyMetricLabelHi: 'निःशुल्क प्राथमिक स्वास्थ्य केंद्र',
    keyMetricLabelEn: 'Free Primary Healthcare Clinics',
    photoBefore: ref('sanjeevaniClinic1'),
    photoAfter: ref('sanjeevaniClinic2'),
    photo: ref('sanjeevaniClinic1'),
    photos: [ref('sanjeevaniClinic1'), ref('sanjeevaniClinic2')],
    statusBadgeHi: 'सफलतापूर्वक पूर्ण',
    statusBadgeEn: 'Completed',
    sortOrder: 4,
  },
  {
    id: 'ach-mini-smart-muktidham',
    titleHi: 'बसोरन टोला, मानपुर एवं पंजाबी समुदाय श्मशान घाटों का उन्नयन व सौंदर्यीकरण',
    titleEn: 'Upgradation & Beautification of Basoran Tola, Manpur & Punjabi Shamshan Ghats',
    category: 'beautification',
    categoryLabelHi: 'सौंदर्यीकरण व भवन',
    categoryLabelEn: 'Beautification & Halls',
    descriptionHi:
      'मिनी स्मार्ट सिटी योजना अंतर्गत नगर के बसोरन टोला, मानपुर तथा पंजाबी समुदाय श्मशान घाटों (मुक्तिधाम) का आधुनिकीकरण, कवर्ड शेड, इंटरलॉकिंग पेवर ब्लॉक, प्रकाश व्यवस्था, जल प्रदाय और गरिमापूर्ण अंत्येष्टि परिसर विकास पूर्ण।',
    descriptionEn:
      'Comprehensive upgradation and beautification of Basoran Tola, Manpur, and Punjabi community cremation grounds (Muktidham) with covered sheds, paver blocks, lighting and water supply under Mini Smart City.',
    completionDate: 'अगस्त 2024',
    wardId: 7,
    wardNameHi: 'वार्ड 7 - हरनामपुर / मानपुर क्षेत्र',
    wardNameEn: 'Ward 7 - Harnampur / Manpur Area',
    budget: '₹ 3.05 करोड़',
    keyMetricValue: '3 मुक्तिधाम',
    keyMetricLabelHi: 'आधुनिक व गरिमापूर्ण श्मशान घाट',
    keyMetricLabelEn: 'Modern Muktidhams Developed',
    photoBefore: ref('muktidham1'),
    photoAfter: ref('muktidham2'),
    photo: ref('muktidham1'),
    photos: [ref('muktidham1'), ref('muktidham2')],
    statusBadgeHi: 'सफलतापूर्वक पूर्ण',
    statusBadgeEn: 'Completed',
    sortOrder: 5,
  },
  {
    id: 'ach-cmuid-auditorium-gopalbagh',
    titleHi: 'रविदास आश्रम के समीप 800 सीटर ऑडिटोरियम एवं वार्ड 24 गोपालबाग तालाब सौंदर्यीकरण',
    titleEn: 'Modern 800-Seater City Auditorium near Ravidas Ashram & Gopalbagh Pond Beautification',
    category: 'beautification',
    categoryLabelHi: 'सौंदर्यीकरण व भवन',
    categoryLabelEn: 'Beautification & Halls',
    descriptionHi:
      'मुख्यमंत्री नगरीय अधोसंरचना निर्माण योजना अंतर्गत रविदास आश्रम के समीप 800 सीटर विशाल वातानुकूलित ऑडिटोरियम भवन निर्माण (लागत ₹9.88 करोड़) एवं वार्ड 24 स्थित गोपालबाग तालाब का पर्यावरण संवर्धन, घाट निर्माण व सौंदर्यीकरण (लागत ₹4.13 करोड़)।',
    descriptionEn:
      'Construction of an 800-seat grand air-conditioned municipal auditorium near Ravidas Ashram (₹9.88 Cr) and environmental rejuvenation & ghat development of historic Gopalbagh Pond in Ward 24 (₹4.13 Cr).',
    completionDate: 'जून 2025',
    wardId: 24,
    wardNameHi: 'वार्ड 24 - गोपालबाग एवं रविदास आश्रम',
    wardNameEn: 'Ward 24 - Gopalbagh & Ravidas Ashram',
    budget: '₹ 14.01 करोड़',
    keyMetricValue: '800 सीट्स',
    keyMetricLabelHi: 'भव्य सभागार + तालाब सौंदर्यीकरण',
    keyMetricLabelEn: '800 Seater Auditorium + Pond',
    photoBefore: ref('auditorium'),
    photoAfter: ref('gopalbaghTalab'),
    photo: ref('auditorium'),
    photos: [ref('auditorium'), ref('gopalbaghTalab')],
    statusBadgeHi: 'प्रगतिरत',
    statusBadgeEn: 'In Progress',
    sortOrder: 6,
  },
  {
    id: 'ach-amrut-vishnu-sagar',
    titleHi: 'विष्णुसागर मलियान तालाब सौंदर्यीकरण, ग्रीन स्पेस एवं पब्लिक पार्क विकास',
    titleEn: 'Vishnu Sagar Maliyan Pond Rejuvenation, Green Space & Public Park under AMRUT 2.0',
    category: 'water',
    categoryLabelHi: 'जल प्रदाय व ड्रेनेज',
    categoryLabelEn: 'Water & Drainage',
    descriptionHi:
      'अमृत 2.0 मिशन के अंतर्गत नगर के प्रमुख विष्णुसागर मलियान तालाब का जल संवर्धन, गाद निष्कासन, पाथवे, फव्वारे एवं सुसज्जित ग्रीन स्पेस/पब्लिक पार्क निर्माण कार्य (लागत ₹3.82 करोड़)। भूजल स्तर वृद्धि व नगर पर्यावरण संरक्षण।',
    descriptionEn:
      'Rejuvenation of historic Vishnu Sagar Maliyan Pond (₹3.00 Cr) and development of public green space & park (₹81.86 Lakh) under AMRUT 2.0, enhancing groundwater levels and city ecology.',
    completionDate: 'मई 2025',
    wardId: 6,
    wardNameHi: 'वार्ड 6 - पतेहरा, बस स्टैंड क्षेत्र',
    wardNameEn: 'Ward 6 - Patehra, Bus Stand Area',
    budget: '₹ 3.82 करोड़',
    keyMetricValue: '₹ 3.82 Cr',
    keyMetricLabelHi: 'तालाब संवर्धन एवं हरित पार्क',
    keyMetricLabelEn: 'Pond Rejuvenation & Green Park',
    photoBefore: null,
    photoAfter: null,
    photo: ref('vishnuSagar'),
    photos: [ref('vishnuSagar')],
    statusBadgeHi: 'प्रगतिरत',
    statusBadgeEn: 'In Progress',
    sortOrder: 7,
  },
  {
    id: 'ach-entry-gates-football',
    titleHi: 'रीवा रोड, सतना रोड व कटनी रोड पर 3 भव्य प्रवेश द्वार एवं फुटबॉल ग्राउण्ड विकास',
    titleEn: '3 Grand City Gateway Arches (Rewa, Satna, Katni Roads) & Stadium Football Ground',
    category: 'roads',
    categoryLabelHi: 'सड़क विकास',
    categoryLabelEn: 'Roads & Gateways',
    descriptionHi:
      'मुख्यमंत्री अधोसंरचना चतुर्थ चरण अंतर्गत मैहर नगर के तीन प्रमुख राजमार्गों (रीवा रोड, सतना रोड एवं कटनी रोड) पर सांस्कृतिक पहचान वाले भव्य प्रवेश द्वार निर्माण एवं स्थानीय स्टेडियम में आधुनिक फुटबॉल मैदान का विकास।',
    descriptionEn:
      'Construction of 3 grand ceremonial entry gates on Rewa, Satna, and Katni state highways along with modern football sports ground at Maihar Stadium under CM Infrastructure Phase 4.',
    completionDate: 'अप्रैल 2025',
    wardId: 10,
    wardNameHi: 'वार्ड 10 - हरदुआ कला व स्टेडियम',
    wardNameEn: 'Ward 10 - Hardua Kalan & Stadium',
    budget: '₹ 5.87 करोड़',
    keyMetricValue: '3 प्रवेश द्वार',
    keyMetricLabelHi: 'राजमार्ग द्वार + फुटबॉल ग्राउण्ड',
    keyMetricLabelEn: '3 Arches + Football Stadium',
    photoBefore: ref('entryGate'),
    photoAfter: ref('footballGround'),
    photo: ref('entryGate'),
    photos: [ref('entryGate'), ref('footballGround')],
    statusBadgeHi: 'प्रगतिरत',
    statusBadgeEn: 'In Progress',
    sortOrder: 8,
  },
  {
    id: 'ach-nulm-rain-basera',
    titleHi: 'वार्ड 05 में सर्वसुविधायुक्त नवीन रैन बसेरा (आश्रय स्थल) निर्माण',
    titleEn: 'Modern Shelter for Urban Homeless (Rain Basera) under NULM at Ward 05',
    category: 'pilgrim',
    categoryLabelHi: 'तीर्थ सेवा व आश्रय',
    categoryLabelEn: 'Pilgrim & Shelters',
    descriptionHi:
      'दीनदयाल अंत्योदय योजना - राष्ट्रीय शहरी आजीविका मिशन (NULM) अंतर्गत वार्ड क्र. 05 में बेसहारा, निराश्रितों एवं दूर-दराज से आने वाले जरूरतमंदों हेतु आधुनिक बहुमंजिला सर्वसुविधायुक्त रैन बसेरा भवन का निर्माण प्रगतिरत।',
    descriptionEn:
      'Construction of a multi-storey fully equipped Shelter for Urban Homeless (Rain Basera) under DAY-NULM in Ward 05 to provide dignified accommodation and essential amenities.',
    completionDate: 'मार्च 2025',
    wardId: 5,
    wardNameHi: 'वार्ड 5 - पतेहरा क्षेत्र',
    wardNameEn: 'Ward 5 - Patehra Area',
    budget: '₹ 2.50 करोड़',
    keyMetricValue: '100+ बेड',
    keyMetricLabelHi: 'आधुनिक आश्रय गृह क्षमता',
    keyMetricLabelEn: 'Homeless Shelter Capacity',
    photoBefore: null,
    photoAfter: null,
    photo: ref('rainBasera'),
    photos: [ref('rainBasera')],
    statusBadgeHi: 'प्रगतिरत',
    statusBadgeEn: 'In Progress',
    sortOrder: 9,
  },
  {
    id: 'ach-sdrf-sdmf-drains',
    titleHi: 'कटनी तिराहा से NH-7 पुलिया एवं ओवरब्रिज से रीवा बायपास स्टॉर्म वाटर ड्रेन निर्माण',
    titleEn: 'Storm Water Drain: Katni Tiraha to NH-7 & Overbridge to Rewa Bypass (SDRF & SDMF)',
    category: 'water',
    categoryLabelHi: 'जल प्रदाय व ड्रेनेज',
    categoryLabelEn: 'Water & Drainage',
    descriptionHi:
      'एस.डी.आर.एफ. योजना अंतर्गत कटनी तिराहा, जैन पेट्रोल पंप होते हुए NH-7 पुलिया तक आर.सी.सी. नाला (लागत ₹2.12 करोड़) तथा एस.डी.एम.एफ. अंतर्गत ओवरब्रिज से रीवा बायपास तक ड्रेन निर्माण (लागत ₹2.43 करोड़)। नगर में वर्षा जलभराव से मुक्ति।',
    descriptionEn:
      'Construction of major RCC storm water drains: Katni Tiraha via Jain Petrol Pump to NH-7 culvert (₹2.12 Cr) and Overbridge to Rewa Bypass (₹2.43 Cr) under SDRF & SDMF schemes.',
    completionDate: 'मई 2025',
    wardId: 12,
    wardNameHi: 'वार्ड 12 - बायपास एवं कटनी रोड',
    wardNameEn: 'Ward 12 - Bypass & Katni Road',
    budget: '₹ 4.55 करोड़',
    keyMetricValue: '₹ 4.55 Cr',
    keyMetricLabelHi: 'दो वृहद स्टॉर्म वाटर ड्रेन',
    keyMetricLabelEn: '2 Major Storm Drains',
    photoBefore: null,
    photoAfter: null,
    photo: ref('sdrfDrain'),
    photos: [ref('sdrfDrain')],
    statusBadgeHi: 'प्रगतिरत',
    statusBadgeEn: 'In Progress',
    sortOrder: 10,
  },
  {
    id: 'ach-kayakalp-roads',
    titleHi: 'कायाकल्प अभियान प्रथम व द्वितीय चरण: सी.सी. रोड, बी.सी. ओव्हरलेइंग एवं 13 मुख्य सड़कें',
    titleEn: 'Kayakalp Campaign Phase 1 & 2: CC Roads, BC Asphalt Overlay & 13 City Streets',
    category: 'roads',
    categoryLabelHi: 'सड़क विकास',
    categoryLabelEn: 'Roads & Infrastructure',
    descriptionHi:
      'कायाकल्प योजना प्रथम चरण (लागत ₹2.61 करोड़) अंतर्गत 9 मुख्य सड़कें एवं द्वितीय चरण (लागत ₹2.01 करोड़) अंतर्गत 4 मुख्य सड़कों सहित कुल 13 प्रमुख मार्गों का चौड़ीकरण, सी.सी. निर्माण एवं बी.सी. डामरीकरण सुदृढ़ीकरण कार्य।',
    descriptionEn:
      'Comprehensive road infrastructure under Kayakalp Phase 1 (₹2.61 Cr - 9 roads) and Phase 2 (₹2.01 Cr - 4 roads): CC construction, BC asphalt overlay, and widening of 13 major city streets.',
    completionDate: 'अप्रैल 2025',
    wardId: 4,
    wardNameHi: 'वार्ड 4 एवं नगर के प्रमुख 13 मार्ग',
    wardNameEn: 'Ward 4 & 13 Major City Arteries',
    budget: '₹ 4.62 करोड़',
    keyMetricValue: '13 मुख्य सड़कें',
    keyMetricLabelHi: 'कायाकल्प चरण 1 व 2 में सुदृढ़',
    keyMetricLabelEn: '13 Streets Upgraded',
    photoBefore: ref('kayakalpRoads1'),
    photoAfter: ref('kayakalpRoads2'),
    photo: ref('kayakalpRoads1'),
    photos: [ref('kayakalpRoads1'), ref('kayakalpRoads2')],
    statusBadgeHi: 'प्रगतिरत',
    statusBadgeEn: 'In Progress',
    sortOrder: 11,
  },
  {
    id: 'ach-8-mangal-bhavan',
    titleHi: 'नगर के विभिन्न 8 वार्डों में सर्वसुविधायुक्त सामुदायिक मंगल भवनों का निर्माण',
    titleEn: 'Sanctioned Construction of 8 Community Mangal Bhavans across Municipal Wards',
    category: 'beautification',
    categoryLabelHi: 'सौंदर्यीकरण व भवन',
    categoryLabelEn: 'Beautification & Halls',
    descriptionHi:
      'नवीन स्वीकृत कार्यों अंतर्गत नगर के वार्ड क्र. 02, 04, 09, 16, 18, 20 एवं 23 में ₹15-15 लाख तथा वार्ड क्र. 19 में ₹30 लाख की लागत से कुल 8 सर्वसुविधायुक्त सामुदायिक मंगल भवनों का निर्माण स्वीकृत। भूमि आवंटन एवं निविदा प्रक्रियाधीन।',
    descriptionEn:
      'Sanctioned construction of 8 Community Mangal Bhavans across Wards 02, 04, 09, 16, 18, 20, 23 (₹15 Lakh each) and Ward 19 (₹30 Lakh) for public and social ceremonies.',
    completionDate: 'अगस्त 2025',
    wardId: 19,
    wardNameHi: 'वार्ड 2, 4, 9, 16, 18, 19, 20, 23',
    wardNameEn: 'Wards 2, 4, 9, 16, 18, 19, 20, 23',
    budget: '₹ 1.35 करोड़',
    keyMetricValue: '8 मंगल भवन',
    keyMetricLabelHi: 'वार्डों में स्वीकृत मंगल भवन',
    keyMetricLabelEn: '8 Sanctioned Bhavans',
    photoBefore: null,
    photoAfter: null,
    photo: ref('mangalBhavan'),
    photos: [ref('mangalBhavan')],
    statusBadgeHi: 'स्वीकृत / प्रक्रियाधीन',
    statusBadgeEn: 'Sanctioned',
    sortOrder: 12,
  },
  {
    id: 'ach-welfare-schemes',
    titleHi: 'सामाजिक सुरक्षा, संबल 2.0, पीएम स्वनिधि (4,427 पथ विक्रेता) एवं जनकल्याण योजनाएं',
    titleEn: 'Social Security, Sambal 2.0, PM SVANidhi (4,427 Street Vendors) & Welfare Schemes',
    category: 'energy',
    categoryLabelHi: 'जनकल्याण योजनाएं',
    categoryLabelEn: 'Social Welfare & Direct Benefits',
    descriptionHi:
      'नगर पालिका योजना शाखा द्वारा संबल 2.0 (10,898 पंजीकृत श्रमिक), पीएम स्वनिधि योजना (4,427 पथ विक्रेताओं को ₹6.45 करोड़ ऋण वितरण), सामाजिक सुरक्षा पेंशन (3,801 हितग्राहियों को ₹600/माह), मुख्यमंत्री कन्या विवाह/निकाह (183 हितग्राहियों को ₹49,000 प्रति कन्या) एवं कर्मकार कल्याण अंतर्गत समग्र लाभ वितरण।',
    descriptionEn:
      'Pioneering public welfare delivery: Sambal 2.0 (10,898 workers), PM SVANidhi (₹6.45 Cr loans to 4,427 vendors), monthly pension to 3,801 beneficiaries, and direct assistance for 183 girl marriages.',
    completionDate: 'मार्च 2025',
    wardId: 4,
    wardNameHi: 'समस्त 24 वार्ड - नगर पालिका मैहर',
    wardNameEn: 'All 24 Wards - Maihar City',
    budget: '₹ 44.00+ करोड़',
    keyMetricValue: '19,000+ हितग्राही',
    keyMetricLabelHi: 'कुल लाभान्वित नागरिक/परिवार',
    keyMetricLabelEn: 'Total Beneficiaries',
    photoBefore: null,
    photoAfter: null,
    photo: ref('ghantaghar'),
    photos: [ref('ghantaghar')],
    statusBadgeHi: 'सतत क्रियान्वित',
    statusBadgeEn: 'Ongoing Active',
    sortOrder: 13,
  },
];

const NEWS_SEED = [
  {
    id: 'news-1',
    titleHi: 'विशेष स्वच्छता महा-अभियान: आज सभी 15 वार्डों में विशेष फॉगिंग व सैनिटाइजेशन दल सक्रिय',
    titleEn: 'Special Sanitation Mega Drive: Fogging & sanitization squad active across all 15 wards today',
    category: 'sanitation',
    categoryLabelHi: 'स्वच्छता एवं स्वास्थ्य',
    categoryLabelEn: 'Sanitation & Health',
    publishedDate: '2026-12-22',
    timeHi: 'आज प्रातः 07:30 बजे',
    timeEn: 'Today 07:30 AM',
    isToday: true,
    isBreaking: true,
    summaryHi:
      'मौसम परिवर्तन को देखते हुए मुख्य नगर पालिका अधिकारी के निर्देश पर आज सुबह 7 बजे से सभी वार्डों में कीटनाशक छिड़काव एवं सघन नाली सफाई अभियान शुरू किया गया है।',
    summaryEn:
      'Following CMO directives, a comprehensive fogging, anti-larva spraying, and storm drain desilting drive was mobilized across all 15 wards starting 7:00 AM today.',
    contentHi:
      'नगर पालिका परिषद मैहर द्वारा आज प्रातःकाल से विशेष स्वच्छता महा-अभियान प्रारंभ किया गया है। स्वास्थ्य शाखा के 6 विशेष उड़नदस्ते और 45 सफाई मित्र वार्ड 1 से 15 तक नालियों की सिल्ट निकालने, ब्लीचिंग पाउडर डालने तथा शाम के समय सघन फॉगिंग करने हेतु तैनात किए गए हैं। नागरिक अपने क्षेत्र में किसी भी कचरा ढेर की सूचना ऐप के माध्यम से तुरंत दर्ज करा सकते हैं।',
    contentEn:
      'Nagar Palika Parishad Maihar has launched an intensive citywide sanitation drive today. Six flying inspection squads and 45 sanitary workers are deployed across Wards 1 to 15 for desilting drains, applying bleaching powder, and conducting thermal fogging. Citizens are encouraged to report any unattended garbage spots directly via this portal.',
    sourceDeptHi: 'स्वास्थ्य एवं स्वच्छता विभाग, मैहर',
    sourceDeptEn: 'Health & Sanitation Dept, Maihar',
    photo: ref('maiharCleanStreet'),
    photos: [ref('maiharCleanStreet')],
  },
  {
    id: 'news-2',
    titleHi: 'अमृत जल प्रदाय समय सारिणी: आज शाम 5:00 से 7:30 बजे तक होगा नियमित पेयजल वितरण',
    titleEn: 'AMRUT Water Supply Schedule: Regular water distribution today from 5:00 PM to 7:30 PM',
    category: 'water',
    categoryLabelHi: 'जल प्रदाय सूचना',
    categoryLabelEn: 'Water Works Bulletin',
    publishedDate: '2026-12-22',
    timeHi: 'आज प्रातः 09:00 बजे',
    timeEn: 'Today 09:00 AM',
    isToday: true,
    isBreaking: false,
    summaryHi:
      'जल शोधन संयंत्र का दैनिक रखरखाव पूर्ण हो चुका है। आज शाम सभी 15 वार्डों में सामान्य दबाव के साथ पेयजल आपूर्ति सुचारू रहेगी।',
    summaryEn:
      'Routine maintenance at the Maihar water filtration plant has concluded. Water supply will proceed smoothly at normal pressure across all wards this evening.',
    contentHi:
      'जल प्रदाय विभाग द्वारा सूचित किया जाता है कि टमस बैराज एवं मुख्य फिल्टर प्लांट से पानी की सप्लाई पूरी तरह सामान्य है। वार्ड 1 से 8 में शाम 5:00 से 6:15 बजे तक तथा वार्ड 9 से 15 में शाम 6:15 से 7:30 बजे तक नियमित पानी छोड़ा जाएगा। नागरिकों से अनुरोध है कि जल का अपव्यय न करें और टोंटियां बंद रखें।',
    contentEn:
      'The Water Works department informs that reservoir levels and filtration systems are operating normally. Wards 1 to 8 will receive water from 5:00 PM to 6:15 PM, and Wards 9 to 15 from 6:15 PM to 7:30 PM. Citizens are kindly requested to avoid water wastage and keep taps properly shut.',
    sourceDeptHi: 'जल प्रदाय एवं संधारण शाखा',
    sourceDeptEn: 'Water Works & Maintenance Wing',
    photo: null,
    photos: [] as string[],
  },
  {
    id: 'news-3',
    titleHi: 'माँ शारदा देवी मंदिर सूचना: आज विशेष संध्या आरती एवं श्रद्धालुओं हेतु सुगम दर्शन व्यवस्था',
    titleEn: 'Maa Sharda Temple Notice: Special Sandhya Aarti & smooth darshan arrangements today',
    category: 'temple',
    categoryLabelHi: 'मंदिर एवं दर्शन बुलेटिन',
    categoryLabelEn: 'Temple & Darshan Bulletin',
    publishedDate: '2026-12-22',
    timeHi: 'आज प्रातः 10:15 बजे',
    timeEn: 'Today 10:15 AM',
    isToday: true,
    isBreaking: false,
    summaryHi:
      'आज शाम 7:30 बजे माँ शारदा देवी की भव्य संध्या महा-आरती संपन्न होगी। रोपवे एवं सीढ़ियों पर कतार प्रबंधन हेतु अतिरिक्त सुरक्षा बल तैनात हैं।',
    summaryEn:
      'Grand Sandhya Maha Aarti scheduled at 7:30 PM today atop Trikuta Hill. Ropeway transit and stairways are operating smoothly with dedicated volunteer assistance.',
    contentHi:
      'त्रिकूटा पहाड़ी स्थित सिद्धपीठ माँ शारदा देवी मंदिर में आज सामान्य दिनों की तुलना में मध्यम भीड़ है। दर्शनार्थियों के लिए सभी 3 पेयजल प्याऊ, निःशुल्क जूता स्टैंड और छायादार शेड में कुलर चालू कर दिए गए हैं। रोपवे का संचालन शाम 7:00 बजे तक निर्बाध रहेगा। वरिष्ठ नागरिकों एवं दिव्यांगजनों हेतु व्हीलचेयर सहायता तलहटी पर उपलब्ध है।',
    contentEn:
      'Devotee footfall at Maa Sharda Devi Temple atop Trikuta Hill is currently moderate. All 3 drinking water kiosks, free shoe deposit booths, and misting fans in waiting shelters are active. The passenger ropeway will operate continuously until 7:00 PM. Wheelchair assistance is available at the base station for seniors.',
    sourceDeptHi: 'माँ शारदा देवी मंदिर प्रबंध समिति',
    sourceDeptEn: 'Maa Sharda Temple Management Trust',
    photo: ref('temple'),
    photos: [ref('temple')],
  },
  {
    id: 'news-4',
    titleHi: 'नगर कर अग्रिम भुगतान छूट: e-Nagarpalika पोर्टल पर आज ही जमा करें और पाएं 10% की विशेष छूट',
    titleEn: 'Municipal Tax Rebate: Pay advance property & water tax online on e-Nagarpalika today for 10% rebate',
    category: 'announcement',
    categoryLabelHi: 'राजस्व एवं कर सूचना',
    categoryLabelEn: 'Revenue & Tax Notice',
    publishedDate: '2026-12-22',
    timeHi: 'आज पूर्वाह्न 11:30 बजे',
    timeEn: 'Today 11:30 AM',
    isToday: true,
    isBreaking: false,
    summaryHi:
      'वित्तीय वर्ष 2025-26 के अग्रिम संपत्ति कर एवं जल कर भुगतान पर नगर पालिका परिषद द्वारा 10% की विशेष छूट दी जा रही है।',
    summaryEn:
      'A special 10% rebate is available on advance payment of Property Tax and Water Charges through the official MP e-Nagarpalika citizen portal.',
    contentHi:
      'राजस्व विभाग, नगर पालिका परिषद मैहर द्वारा सभी भवन स्वामियों एवं नागरिकों को सूचित किया जाता है कि वे आधिकारिक e-Nagarpalika पोर्टल (https://enagarpalika.mp.gov.in) पर अपने प्रॉपर्टी आईडी से ऑनलाइन भुगतान कर छूट का लाभ उठाएं। नागरिक इस ऐप के "सेवाएं > नगर पालिका कर भुगतान" विकल्प पर क्लिक करके सीधे आधिकारिक पोर्टल पर पहुंच सकते हैं।',
    contentEn:
      'Revenue Wing, Nagar Palika Parishad Maihar urges property owners to avail of the 10% advance rebate by paying dues online via the official e-Nagarpalika portal (https://enagarpalika.mp.gov.in). Citizens can use the "Pay Municipal Taxes" service link inside this app to redirect directly to the portal.',
    sourceDeptHi: 'राजस्व शाखा, नगर पालिका मैहर',
    sourceDeptEn: 'Revenue Branch, Nagar Palika Maihar',
    photo: null,
    photos: [] as string[],
  },
  {
    id: 'news-5',
    titleHi: 'घंटाघर मुख्य बाजार में डिवाइडर पेंटिंग व सोलर स्ट्रीट लाइट टेस्टिंग कार्य आज पूर्ण',
    titleEn: 'Divider painting & solar street lighting testing successfully concluded at Ghantaghar today',
    category: 'civic',
    categoryLabelHi: 'लोक निर्माण एवं प्रकाश',
    categoryLabelEn: 'PWD & Public Works',
    publishedDate: '2026-12-22',
    timeHi: 'आज दोपहर 01:45 बजे',
    timeEn: 'Today 01:45 PM',
    isToday: true,
    isBreaking: false,
    summaryHi:
      'घंटाघर चौक से पुरानी गल्ला मंडी तक सड़क डिवाइडर पर रिफ्लेक्टिव जेब्रा पेंटिंग एवं 24 नए सोलर पाथवे लैंप्स का परीक्षण सफल रहा।',
    summaryEn:
      'Reflective zebra marking along road dividers and testing of 24 newly installed solar pathway fixtures between Ghantaghar and Galla Mandi finished today.',
    contentHi:
      'लोक निर्माण शाखा द्वारा नगर सौंदर्यीकरण योजना के अंतर्गत घंटाघर बाजार क्षेत्र में सड़क सुरक्षा बढ़ाने के लिए थर्मोप्लास्टिक रिफ्लेक्टिव पेंटिंग का कार्य पूर्ण कर लिया गया है। साथ ही बिजली बचत हेतु लगाए गए सोलर पाथवे लैंप्स का परीक्षण भी पूरा हो गया है, जिससे रात्रि में यातायात अधिक सुरक्षित और सुगम होगा।',
    contentEn:
      'The Public Works Department has completed high-visibility thermoplastic markings along key road dividers in the Ghantaghar commercial area. Testing of newly installed smart solar fixtures has also concluded, boosting nighttime driver safety and pedestrian visibility.',
    sourceDeptHi: 'लोक निर्माण शाखा (PWD)',
    sourceDeptEn: 'Public Works Dept (PWD)',
    photo: ref('ghantaghar'),
    photos: [ref('ghantaghar')],
  },
  {
    id: 'news-6',
    titleHi: 'नागरिक संवाद शिविर: कल टाउन हॉल मैहर में पेंशन, समग्र व राशन कार्ड सुधार हेतु विशेष कैंप',
    titleEn: 'Citizen Outreach Camp: Special camp tomorrow at Town Hall for pension, Samagra & ration card updates',
    category: 'announcement',
    categoryLabelHi: 'सार्वजनिक जनकल्याण सूचना',
    categoryLabelEn: 'Public Welfare Notice',
    publishedDate: '2026-12-22',
    timeHi: 'आज अपराह्न 03:00 बजे',
    timeEn: 'Today 03:00 PM',
    isToday: true,
    isBreaking: false,
    summaryHi:
      'वृद्धावस्था, विधवा व दिव्यांग पेंशन ई-केवाईसी तथा समग्र आईडी व जन्म प्रमाणपत्र सुधार हेतु कल सुबह 10:30 बजे से विशेष कैंप लगेगा।',
    summaryEn:
      'A special citizen camp will be organized tomorrow at Town Hall from 10:30 AM for pension e-KYC, Samagra ID corrections, and civil certificate inquiries.',
    contentHi:
      'मुख्य नगर पालिका अधिकारी द्वारा जारी आदेशानुसार वार्ड 1 से 15 के सभी पात्र नागरिकों के लिए कल टाउन हॉल मैहर में एक-दिवसीय सहायता शिविर आयोजित किया जा रहा है। शिविर में समग्र आधार ई-केवाईसी, परिवार विभाजन, सामाजिक सुरक्षा पेंशन सत्यापन तथा राशन पर्ची पात्रता की जांच नगर पालिका कर्मचारियों द्वारा मौके पर ही की जाएगी। नागरिक अपने आधार कार्ड व बैंक पासबुक साथ लाएं।',
    contentEn:
      'As directed by the Chief Municipal Officer, an integrated citizen service camp will be held at Town Hall Maihar tomorrow. Municipal teams will process Samagra e-KYC, family card updates, social security pension verifications, and ration card inquiries on the spot. Citizens are requested to bring their Aadhaar and bank passbooks.',
    sourceDeptHi: 'सामान्य प्रशासन एवं जनकल्याण शाखा',
    sourceDeptEn: 'General Administration & Welfare Dept',
    photo: null,
    photos: [] as string[],
  },
];

function resolveRepoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, 'src', 'assets', 'images'))) {
    return cwd;
  }
  const parent = path.resolve(cwd, '..');
  if (fs.existsSync(path.join(parent, 'src', 'assets', 'images'))) {
    return parent;
  }
  throw new Error(`Could not locate src/assets/images from ${cwd}`);
}

export async function seedWorksAndNews(): Promise<void> {
  const repoRoot = resolveRepoRoot();

  for (const asset of Object.values(MEDIA_ASSETS)) {
    const absPath = path.join(repoRoot, asset.relPath);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Seed media file missing: ${absPath}`);
    }
    const buf = fs.readFileSync(absPath);
    const fileName = path.basename(absPath);
    await pool.query(
      `INSERT INTO media_files (id, folder, mime_type, file_name, size_bytes, data, uploaded_by_type)
       VALUES ($1, $2, 'image/jpeg', $3, $4, $5, 'employee')
       ON CONFLICT (id) DO NOTHING`,
      [asset.id, asset.folder, fileName, buf.byteLength, buf]
    );
  }

  for (const w of WORKS_SEED) {
    // Space seeded created_at timestamps slightly in reverse order so sort_order 1 is newest among seeded items,
    // while newly added admin works (NOW()) always sort above all seeded items.
    const createdOffsetMinutes = 60 + w.sortOrder;
    await pool.query(
      `INSERT INTO municipal_works (
        id, title_hi, title_en, category, category_label_hi, category_label_en,
        description_hi, description_en, completion_date, ward_id, ward_name_hi, ward_name_en,
        budget, key_metric_value, key_metric_label_hi, key_metric_label_en,
        photo_before_url, photo_after_url, photo_url, photos_json,
        status_badge_hi, status_badge_en, sort_order, created_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,$21,$22,$23,
        NOW() - ($24 || ' minutes')::interval
      )
      ON CONFLICT (id) DO NOTHING`,
      [
        w.id,
        w.titleHi,
        w.titleEn,
        w.category,
        w.categoryLabelHi,
        w.categoryLabelEn,
        w.descriptionHi,
        w.descriptionEn,
        w.completionDate,
        w.wardId,
        w.wardNameHi,
        w.wardNameEn,
        w.budget,
        w.keyMetricValue,
        w.keyMetricLabelHi,
        w.keyMetricLabelEn,
        w.photoBefore,
        w.photoAfter,
        w.photo,
        JSON.stringify(w.photos),
        w.statusBadgeHi,
        w.statusBadgeEn,
        w.sortOrder,
        String(createdOffsetMinutes),
      ]
    );
  }

  for (let i = 0; i < NEWS_SEED.length; i++) {
    const n = NEWS_SEED[i];
    const createdOffsetMinutes = 60 + i + 1;
    await pool.query(
      `INSERT INTO news_articles (
        id, title_hi, title_en, category, category_label_hi, category_label_en,
        published_date, time_hi, time_en, is_today, is_breaking,
        summary_hi, summary_en, content_hi, content_en, source_dept_hi, source_dept_en,
        photo_url, photos_json, created_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7::date,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,
        NOW() - ($20 || ' minutes')::interval
      )
      ON CONFLICT (id) DO NOTHING`,
      [
        n.id,
        n.titleHi,
        n.titleEn,
        n.category,
        n.categoryLabelHi,
        n.categoryLabelEn,
        n.publishedDate,
        n.timeHi,
        n.timeEn,
        n.isToday,
        n.isBreaking,
        n.summaryHi,
        n.summaryEn,
        n.contentHi,
        n.contentEn,
        n.sourceDeptHi,
        n.sourceDeptEn,
        n.photo,
        JSON.stringify(n.photos),
        String(createdOffsetMinutes),
      ]
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedWorksAndNews()
    .then(async () => {
      console.log('Seeded 13 municipal works, 6 news articles, and media assets successfully.');
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error(err);
      await pool.end().catch(() => {});
      process.exit(1);
    });
}
