import React, { useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  Check,
  ClipboardList,
  Edit3,
  Eye,
  Megaphone,
  Newspaper,
  Plus,
  Radio,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Truck,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { CATEGORIES, SAMPLE_PHOTOS, WARDS } from '../../constants';
import { StatusBadge } from '../../components/StatusBadge';
import { UI } from '../../theme/tokens';
import { useApp } from '../../store/AppContext';
import { AchievementItem, ComplaintCategoryId, NewsItem, Notice, OfficerRole } from '../../types';
import { formatDate } from '../../utils/format';
import { OfficerComplaintDetail } from './OfficerComplaintDetail';

type AdminTab = 'employees' | 'works' | 'news' | 'notices' | 'live_feeds' | 'city_info' | 'requests';

export const AdminPortalView: React.FC = () => {
  const {
    language,
    t,
    employees,
    loggedInEmployee,
    notices,
    templeFeed,
    garbageRoutes,
    contacts,
    wardDirectory,
    helplines,
    complaints,
    addEmployee,
    updateEmployee,
    deleteEmployee,
    addNotice,
    deleteNotice,
    updateTempleFeed,
    updateGarbageRoute,
    addContact,
    updateContact,
    deleteContact,
    updateWardDirectoryEntry,
    updateHelpline,
    achievements,
    addAchievement,
    updateAchievement,
    deleteAchievement,
    news,
    addNews,
    updateNews,
    deleteNews,
  } = useApp();

  const [tab, setTab] = useState<AdminTab>('employees');
  const [viewingComplaintId, setViewingComplaintId] = useState<string | null>(null);
  const [requestFilter, setRequestFilter] = useState<'all' | 'app_issues' | 'municipal'>('all');

  // --- Employees Form State ---
  const [showAddEmp, setShowAddEmp] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empCode, setEmpCode] = useState('');
  const [empMobile, setEmpMobile] = useState('');
  const [empPin, setEmpPin] = useState('1234');
  const [empRole, setEmpRole] = useState<OfficerRole>('field_staff');
  const [empDept, setEmpDept] = useState<ComplaintCategoryId | 'all'>('sanitation');
  const [empError, setEmpError] = useState('');

  // --- Notice Form State ---
  const [showAddNotice, setShowAddNotice] = useState(false);
  const [noticeType, setNoticeType] = useState<Notice['type']>('notice');
  const [noticeRef, setNoticeRef] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [broadcastPush, setBroadcastPush] = useState(true);
  const [noticeError, setNoticeError] = useState('');

  // --- Live Feeds Local Drafts ---
  const [ropewayText, setRopewayText] = useState(
    language === 'hi' ? templeFeed.ropewayStatusHi : templeFeed.ropewayStatusEn
  );
  const [toiletsText, setToiletsText] = useState(
    language === 'hi' ? templeFeed.toiletsWaterNoteHi : templeFeed.toiletsWaterNoteEn
  );

  // --- City Info Sub-tab ---
  const [infoSubTab, setInfoSubTab] = useState<'contacts' | 'wards' | 'helplines'>('contacts');
  const [showAddContact, setShowAddContact] = useState(false);
  const [ctDept, setCtDept] = useState('');
  const [ctOfficer, setCtOfficer] = useState('');
  const [ctDesig, setCtDesig] = useState('');
  const [ctPhone, setCtPhone] = useState('');
  const [editingWard, setEditingWard] = useState<number | null>(null);
  const [wardCouncillor, setWardCouncillor] = useState('');
  const [wardOfficer, setWardOfficer] = useState('');
  const [wardPhone, setWardPhone] = useState('');
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [editCtOfficer, setEditCtOfficer] = useState('');
  const [editCtPhone, setEditCtPhone] = useState('');
  const [editingHelplineId, setEditingHelplineId] = useState<string | null>(null);
  const [editHlNumber, setEditHlNumber] = useState('');

  // --- Municipal Works (Achievements) Form State ---
  const [showWorkModal, setShowWorkModal] = useState(false);
  const [editingWorkId, setEditingWorkId] = useState<string | null>(null);
  const [workTitleHi, setWorkTitleHi] = useState('');
  const [workTitleEn, setWorkTitleEn] = useState('');
  const [workCategory, setWorkCategory] = useState<AchievementItem['category']>('roads');
  const [workDescHi, setWorkDescHi] = useState('');
  const [workDescEn, setWorkDescEn] = useState('');
  const [workCompletionDate, setWorkCompletionDate] = useState('');
  const [workWard, setWorkWard] = useState<number | undefined>(1);
  const [workBudget, setWorkBudget] = useState('');
  const [workMetricValue, setWorkMetricValue] = useState('');
  const [workMetricLabelHi, setWorkMetricLabelHi] = useState('');
  const [workMetricLabelEn, setWorkMetricLabelEn] = useState('');
  const [workPhotoBefore, setWorkPhotoBefore] = useState('');
  const [workPhotoAfter, setWorkPhotoAfter] = useState('');
  const [workError, setWorkError] = useState('');
  const [searchWork, setSearchWork] = useState('');

  // --- City News Form State ---
  const [showNewsModal, setShowNewsModal] = useState(false);
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [newsTitleHi, setNewsTitleHi] = useState('');
  const [newsTitleEn, setNewsTitleEn] = useState('');
  const [newsCategory, setNewsCategory] = useState<NewsItem['category']>('announcement');
  const [newsSummaryHi, setNewsSummaryHi] = useState('');
  const [newsSummaryEn, setNewsSummaryEn] = useState('');
  const [newsContentHi, setNewsContentHi] = useState('');
  const [newsContentEn, setNewsContentEn] = useState('');
  const [newsDate, setNewsDate] = useState('');
  const [newsTimeHi, setNewsTimeHi] = useState('');
  const [newsTimeEn, setNewsTimeEn] = useState('');
  const [newsSourceDeptHi, setNewsSourceDeptHi] = useState('');
  const [newsSourceDeptEn, setNewsSourceDeptEn] = useState('');
  const [newsPhoto, setNewsPhoto] = useState('');
  const [newsIsBreaking, setNewsIsBreaking] = useState(false);
  const [newsError, setNewsError] = useState('');
  const [searchNews, setSearchNews] = useState('');

  if (viewingComplaintId) {
    return (
      <OfficerComplaintDetail
        complaintId={viewingComplaintId}
        onBack={() => setViewingComplaintId(null)}
        canAssign={true}
      />
    );
  }

  const roleLabels: Record<OfficerRole, string> = {
    field_staff: t.roleFieldStaff,
    dept_officer: t.roleDeptOfficer,
    cmo: language === 'hi' ? 'सीएमओ (CMO)' : 'CMO',
    mayor: t.roleMayor,
    admin: t.roleAdmin,
  };

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedMobile = empMobile.replace(/\D/g, '');
    const cleanCode = empCode.trim().toUpperCase();
    if (empName.trim().length < 2 || cleanCode.length < 3 || !/^[6-9]\d{9}$/.test(cleanedMobile) || empPin.length !== 4) {
      setEmpError(
        language === 'hi'
          ? 'कृपया नाम, कर्मचारी आईडी, 10 अंकों का वैध मोबाइल (6-9 से शुरू) और 4 अंकों का पिन भरें।'
          : 'Please enter name, employee code, valid 10-digit mobile (starting 6-9), and 4-digit PIN.'
      );
      return;
    }
    if (employees.some((x) => x.empCode.toUpperCase() === cleanCode)) {
      setEmpError(
        language === 'hi' ? 'यह कर्मचारी आईडी पहले से मौजूद है।' : 'Employee code already exists.'
      );
      return;
    }
    if (employees.some((x) => x.mobile === cleanedMobile)) {
      setEmpError(
        language === 'hi'
          ? 'यह मोबाइल नंबर पहले से किसी अन्य कर्मचारी के लिए पंजीकृत है।'
          : 'This mobile number is already registered to another employee.'
      );
      return;
    }
    const finalDept: ComplaintCategoryId | 'all' =
      empRole === 'dept_officer' || empRole === 'field_staff'
        ? empDept === 'all'
          ? 'sanitation'
          : empDept
        : 'all';

    addEmployee({
      empCode: cleanCode,
      nameHi: empName.trim(),
      nameEn: empName.trim(),
      mobile: cleanedMobile,
      pin: empPin,
      role: empRole,
      department: finalDept,
      wards: [1, 2, 3, 4, 5],
      active: true,
    });
    setEmpName('');
    setEmpCode('');
    setEmpMobile('');
    setEmpPin('1234');
    setEmpError('');
    setShowAddEmp(false);
  };

  const handleAddNotice = (e: React.FormEvent) => {
    e.preventDefault();
    if (noticeTitle.trim().length < 4 || noticeBody.trim().length < 6) {
      setNoticeError(
        language === 'hi'
          ? 'कृपया सूचना का शीर्षक और विवरण दर्ज करें।'
          : 'Please enter notice title and body.'
      );
      return;
    }
    addNotice(
      {
        type: noticeType,
        refNo:
          noticeRef.trim() ||
          `MNP/2026/${String(Math.floor(100 + Math.random() * 900))}`,
        titleHi: noticeTitle.trim(),
        titleEn: noticeTitle.trim(),
        bodyHi: noticeBody.trim(),
        bodyEn: noticeBody.trim(),
        date: new Date().toISOString().slice(0, 10),
      },
      broadcastPush
    );
    setNoticeTitle('');
    setNoticeBody('');
    setNoticeRef('');
    setNoticeError('');
    setShowAddNotice(false);
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ctDept.trim() || !ctOfficer.trim() || !ctPhone.trim()) return;
    addContact({
      departmentHi: ctDept.trim(),
      departmentEn: ctDept.trim(),
      officerNameHi: ctOfficer.trim(),
      officerNameEn: ctOfficer.trim(),
      designationHi: ctDesig.trim() || (language === 'hi' ? 'अधिकारी' : 'Officer'),
      designationEn: ctDesig.trim() || 'Officer',
      phone: ctPhone.trim(),
      officeHoursHi: 'सोम–शनि, प्रातः 10:00 – सायं 5:30',
      officeHoursEn: 'Mon–Sat, 10:00 AM – 5:30 PM',
    });
    setCtDept('');
    setCtOfficer('');
    setCtDesig('');
    setCtPhone('');
    setShowAddContact(false);
  };

  const openAddWork = () => {
    setEditingWorkId(null);
    setWorkTitleHi('');
    setWorkTitleEn('');
    setWorkCategory('roads');
    setWorkDescHi('');
    setWorkDescEn('');
    setWorkCompletionDate(new Date().toISOString().split('T')[0]);
    setWorkWard(1);
    setWorkBudget('');
    setWorkMetricValue('');
    setWorkMetricLabelHi('');
    setWorkMetricLabelEn('');
    setWorkPhotoBefore('');
    setWorkPhotoAfter('');
    setWorkError('');
    setShowWorkModal(true);
  };

  const openEditWork = (item: AchievementItem) => {
    setEditingWorkId(item.id);
    setWorkTitleHi(item.titleHi);
    setWorkTitleEn(item.titleEn);
    setWorkCategory(item.category);
    setWorkDescHi(item.descriptionHi);
    setWorkDescEn(item.descriptionEn);
    setWorkCompletionDate(item.completionDate);
    setWorkWard(item.ward || 1);
    setWorkBudget(item.budget || '');
    setWorkMetricValue(item.keyMetric?.value || '');
    setWorkMetricLabelHi(item.keyMetric?.labelHi || '');
    setWorkMetricLabelEn(item.keyMetric?.labelEn || '');
    setWorkPhotoBefore(item.photoBefore || '');
    setWorkPhotoAfter(item.photoAfter || item.photo || '');
    setWorkError('');
    setShowWorkModal(true);
  };

  const isValidMediaUrl = (val: string) =>
    !val.trim() || /^(https?:\/\/|\/|data:image\/|pgmedia:\/\/)/i.test(val.trim());

  const getWorkValidationError = (overrides?: {
    titleHi?: string;
    titleEn?: string;
    ward?: number | undefined;
    photoBefore?: string;
    photoAfter?: string;
  }) => {
    const titleHi = overrides?.titleHi ?? workTitleHi;
    const titleEn = overrides?.titleEn ?? workTitleEn;
    const ward = overrides && 'ward' in overrides ? overrides.ward : workWard;
    const photoBefore = overrides?.photoBefore ?? workPhotoBefore;
    const photoAfter = overrides?.photoAfter ?? workPhotoAfter;

    if (titleHi.trim().length < 2) {
      return language === 'hi'
        ? 'कृपया कार्य का हिन्दी शीर्षक कम से कम 2 अक्षरों में दर्ज करें।'
        : 'Please enter a Hindi title (at least 2 characters).';
    }
    if (titleEn.trim().length < 2) {
      return language === 'hi'
        ? 'कृपया कार्य का अंग्रेज़ी शीर्षक कम से कम 2 अक्षरों में दर्ज करें।'
        : 'Please enter an English title (at least 2 characters).';
    }
    if (ward !== undefined && !WARDS.some((w) => w.id === ward)) {
      return language === 'hi'
        ? 'कृपया सूची में से एक मान्य वार्ड चुनें।'
        : 'Please select a valid municipal ward.';
    }
    if (!isValidMediaUrl(photoBefore) || !isValidMediaUrl(photoAfter)) {
      return language === 'hi'
        ? 'फोटो URL http://, https:// या / से शुरू होना चाहिए।'
        : 'Photo URL must start with http://, https://, or /.';
    }
    return '';
  };

  const handleSaveWork = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = getWorkValidationError();
    if (validationError) {
      setWorkError(validationError);
      return;
    }
    setWorkError('');

    const categoryLabels: Record<AchievementItem['category'], { hi: string; en: string }> = {
      roads: { hi: 'सड़क विकास', en: 'Roads & Infrastructure' },
      water: { hi: 'जल प्रदाय व ड्रेनेज', en: 'Water & Drainage' },
      sanitation: { hi: 'स्वास्थ्य व स्वच्छता', en: 'Health & Sanitation' },
      beautification: { hi: 'सौंदर्यीकरण व भवन', en: 'Beautification & Halls' },
      pilgrim: { hi: 'तीर्थ सेवा व आश्रय', en: 'Pilgrim & Shelters' },
      energy: { hi: 'जनकल्याण योजनाएं', en: 'Social Welfare' },
    };

    const payload = {
      titleHi: workTitleHi.trim(),
      titleEn: workTitleEn.trim(),
      category: workCategory,
      categoryLabelHi: categoryLabels[workCategory].hi,
      categoryLabelEn: categoryLabels[workCategory].en,
      descriptionHi: workDescHi.trim(),
      descriptionEn: workDescEn.trim(),
      completionDate: workCompletionDate || new Date().toISOString().split('T')[0],
      ward: workWard,
      wardNameHi: workWard ? `वार्ड ${workWard}` : undefined,
      wardNameEn: workWard ? `Ward ${workWard}` : undefined,
      budget: workBudget.trim() || undefined,
      keyMetric: workMetricValue.trim()
        ? {
          value: workMetricValue.trim(),
          labelHi: workMetricLabelHi.trim() || 'कुल पैमाना',
          labelEn: workMetricLabelEn.trim() || 'Metric',
        }
        : undefined,
      photoBefore: workPhotoBefore.trim() || undefined,
      photoAfter: workPhotoAfter.trim() || undefined,
      photo: workPhotoAfter.trim() || workPhotoBefore.trim() || undefined,
      statusBadgeHi: 'कार्य पूर्ण',
      statusBadgeEn: 'Completed',
    };

    if (editingWorkId) {
      updateAchievement(editingWorkId, payload);
    } else {
      addAchievement(payload);
    }
    setShowWorkModal(false);
  };

  const openAddNews = () => {
    setEditingNewsId(null);
    setNewsTitleHi('');
    setNewsTitleEn('');
    setNewsCategory('announcement');
    setNewsSummaryHi('');
    setNewsSummaryEn('');
    setNewsContentHi('');
    setNewsContentEn('');
    setNewsDate(new Date().toISOString().split('T')[0]);
    setNewsTimeHi('10:00 पूर्वाह्न');
    setNewsTimeEn('10:00 AM');
    setNewsSourceDeptHi(language === 'hi' ? 'नगर पालिका प्रशासन मैहर' : 'Municipal Administration Maihar');
    setNewsSourceDeptEn('Municipal Administration Maihar');
    setNewsPhoto('');
    setNewsIsBreaking(false);
    setNewsError('');
    setShowNewsModal(true);
  };

  const openEditNews = (item: NewsItem) => {
    setEditingNewsId(item.id);
    setNewsTitleHi(item.titleHi);
    setNewsTitleEn(item.titleEn);
    setNewsCategory(item.category);
    setNewsSummaryHi(item.summaryHi);
    setNewsSummaryEn(item.summaryEn);
    setNewsContentHi(item.contentHi);
    setNewsContentEn(item.contentEn);
    setNewsDate(item.date);
    setNewsTimeHi(item.timeHi);
    setNewsTimeEn(item.timeEn);
    setNewsSourceDeptHi(item.sourceDeptHi);
    setNewsSourceDeptEn(item.sourceDeptEn);
    setNewsPhoto(item.photo || '');
    setNewsIsBreaking(Boolean(item.isBreaking));
    setNewsError('');
    setShowNewsModal(true);
  };

  const getNewsValidationError = (overrides?: {
    titleHi?: string;
    titleEn?: string;
    category?: NewsItem['category'];
    date?: string;
    summaryHi?: string;
    summaryEn?: string;
    photo?: string;
  }): string => {
    const titleHi = (overrides?.titleHi ?? newsTitleHi).trim();
    const titleEn = (overrides?.titleEn ?? newsTitleEn).trim();
    const category = overrides?.category ?? newsCategory;
    const date = (overrides?.date ?? newsDate).trim();
    const summaryHi = (overrides?.summaryHi ?? newsSummaryHi).trim();
    const summaryEn = (overrides?.summaryEn ?? newsSummaryEn).trim();
    const photo = (overrides?.photo ?? newsPhoto).trim();

    if (titleHi.length < 2) {
      return language === 'hi'
        ? 'शीर्षक (हिन्दी) कम से कम 2 अक्षरों का होना चाहिए।'
        : 'Title (Hindi) must be at least 2 characters.';
    }
    if (titleEn.length < 2) {
      return language === 'hi'
        ? 'शीर्षक (अंग्रेज़ी) कम से कम 2 अक्षरों का होना चाहिए।'
        : 'Title (English) must be at least 2 characters.';
    }
    if (!['announcement', 'sanitation', 'water', 'temple', 'civic', 'alert'].includes(category)) {
      return language === 'hi' ? 'कृपया मान्य श्रेणी चुनें।' : 'Please select a valid category.';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return language === 'hi'
        ? 'कृपया मान्य प्रकाशन तिथि (YYYY-MM-DD) चुनें।'
        : 'Please select a valid publish date (YYYY-MM-DD).';
    }
    if (summaryHi.length < 2) {
      return language === 'hi'
        ? 'संक्षिप्त विवरण (हिन्दी) कम से कम 2 अक्षरों का होना चाहिए।'
        : 'Summary (Hindi) must be at least 2 characters.';
    }
    if (summaryEn.length < 2) {
      return language === 'hi'
        ? 'संक्षिप्त विवरण (अंग्रेज़ी) कम से कम 2 अक्षरों का होना चाहिए।'
        : 'Summary (English) must be at least 2 characters.';
    }
    if (!isValidMediaUrl(photo)) {
      return language === 'hi'
        ? 'फोटो URL http://, https:// या / से शुरू होना चाहिए।'
        : 'Photo URL must start with http://, https://, or /.';
    }
    return '';
  };

  const handleSaveNews = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = getNewsValidationError();
    if (validationErr) {
      setNewsError(validationErr);
      return;
    }
    setNewsError('');

    const newsCategoryLabels: Record<NewsItem['category'], { hi: string; en: string }> = {
      announcement: { hi: 'घोषणा', en: 'Announcement' },
      sanitation: { hi: 'स्वच्छता', en: 'Sanitation' },
      water: { hi: 'पेयजल', en: 'Water Supply' },
      temple: { hi: 'मंदिर दर्शन', en: 'Temple & Darshan' },
      civic: { hi: 'लोक निर्माण', en: 'Civic Works' },
      alert: { hi: 'सतर्कता अलर्ट', en: 'Alert' },
    };

    const payload = {
      titleHi: newsTitleHi.trim(),
      titleEn: newsTitleEn.trim(),
      category: newsCategory,
      categoryLabelHi: newsCategoryLabels[newsCategory].hi,
      categoryLabelEn: newsCategoryLabels[newsCategory].en,
      summaryHi: newsSummaryHi.trim(),
      summaryEn: newsSummaryEn.trim(),
      contentHi: newsContentHi.trim() || newsSummaryHi.trim(),
      contentEn: newsContentEn.trim() || newsSummaryEn.trim(),
      date: newsDate || new Date().toISOString().split('T')[0],
      timeHi: newsTimeHi.trim() || '10:00 पूर्वाह्न',
      timeEn: newsTimeEn.trim() || '10:00 AM',
      isToday: true,
      isBreaking: newsIsBreaking,
      sourceDeptHi: newsSourceDeptHi.trim() || (language === 'hi' ? 'नगर पालिका प्रशासन' : 'Municipal Administration'),
      sourceDeptEn: newsSourceDeptEn.trim() || 'Municipal Administration',
      photo: newsPhoto.trim() || undefined,
    };

    if (editingNewsId) {
      updateNews(editingNewsId, payload);
    } else {
      addNews(payload);
    }
    setShowNewsModal(false);
  };

  const tabs: {
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
      { id: 'employees', label: t.adminTabEmployees, icon: Users },
      { id: 'works', label: language === 'hi' ? 'नगरपालिका द्वारा किये गए कार्य' : 'Works Done by Nagar Palika', icon: Trophy },
      { id: 'news', label: language === 'hi' ? 'नगर समाचार अपडेट' : 'City News Updates', icon: Newspaper },
      { id: 'notices', label: t.adminTabNotices, icon: Megaphone },
      { id: 'live_feeds', label: t.adminTabLiveFeeds, icon: Radio },
      { id: 'city_info', label: t.adminTabCityInfo, icon: Building2 },
      { id: 'requests', label: t.adminTabRequests, icon: ClipboardList },
    ];

  return (
    <div className="p-4 lg:p-6 max-w-7xl mx-auto w-full space-y-4">
      {/* Horizontal Pill Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`${active ? UI.chipActive : UI.chipInactive} inline-flex items-center gap-1.5`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: EMPLOYEES & ROLE MANAGEMENT */}
      {tab === 'employees' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className={UI.sectionTitle}>
              {t.adminTabEmployees} ({employees.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowAddEmp((v) => !v)}
              className="min-h-[40px] px-3 rounded-[10px] bg-[var(--mnp-accent)] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" />
              <span>{t.addEmployeeBtn}</span>
            </button>
          </div>

          {showAddEmp && (
            <form onSubmit={handleAddEmployee} className={`${UI.card} p-3.5 space-y-2.5`}>
              <h3 className="text-xs font-bold text-[var(--mnp-primary)]">{t.addEmployeeBtn}</h3>
              <input
                type="text"
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder={language === 'hi' ? 'कर्मचारी का पूरा नाम' : 'Full name'}
                className={UI.input}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={empCode}
                  onChange={(e) => setEmpCode(e.target.value)}
                  placeholder="EMP-FS-06"
                  className={`${UI.input} uppercase`}
                />
                <input
                  type="tel"
                  maxLength={10}
                  value={empMobile}
                  onChange={(e) => setEmpMobile(e.target.value.replace(/\D/g, ''))}
                  placeholder={language === 'hi' ? '10 अंक मोबाइल' : '10-digit mobile'}
                  className={`${UI.input} tabular-nums`}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={empRole}
                  onChange={(e) => {
                    const nextRole = e.target.value as OfficerRole;
                    setEmpRole(nextRole);
                    if (nextRole === 'dept_officer' || nextRole === 'field_staff') {
                      if (empDept === 'all') setEmpDept('sanitation');
                    } else {
                      setEmpDept('all');
                    }
                  }}
                  className={UI.input}
                >
                  <option value="field_staff">{roleLabels.field_staff}</option>
                  <option value="dept_officer">{roleLabels.dept_officer}</option>
                  <option value="cmo">{roleLabels.cmo}</option>
                  <option value="mayor">{roleLabels.mayor}</option>
                  <option value="admin">{roleLabels.admin}</option>
                </select>
                <input
                  type="text"
                  maxLength={4}
                  value={empPin}
                  onChange={(e) => setEmpPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="PIN (1234)"
                  className={`${UI.input} tabular-nums`}
                />
              </div>
              <select
                value={empDept}
                disabled={empRole === 'cmo' || empRole === 'mayor' || empRole === 'admin'}
                onChange={(e) => setEmpDept(e.target.value as ComplaintCategoryId | 'all')}
                className={`${UI.input} disabled:opacity-60`}
              >
                {(empRole === 'cmo' || empRole === 'mayor' || empRole === 'admin') && (
                  <option value="all">
                    {language === 'hi' ? 'सभी विभाग (प्रशासन)' : 'All departments (Leadership)'}
                  </option>
                )}
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {language === 'hi' ? c.deptHi : c.deptEn}
                  </option>
                ))}
              </select>
              {empError && <p className={UI.errorText}>{empError}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddEmp(false)}
                  className={`${UI.btnOutline} text-xs`}
                >
                  {t.cancel}
                </button>
                <button type="submit" className={`${UI.btnSuccess} flex-1 text-xs`}>
                  {t.saveChangesBtn}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {employees.map((emp) => {
              const isSelf = loggedInEmployee?.id === emp.id;
              const empDeptCat = CATEGORIES.find((c) => c.id === emp.department);
              const needsSpecificDept = emp.role === 'dept_officer' || emp.role === 'field_staff';
              return (
                <div key={emp.id} className={`${UI.card} p-3.5 space-y-2.5 text-xs`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-bold text-[var(--mnp-text)] truncate">
                        {language === 'hi' ? emp.nameHi : emp.nameEn}
                      </div>
                      <div className="text-[11px] text-[var(--mnp-text-muted)] tabular-nums">
                        {emp.empCode} · +91 {emp.mobile} · PIN: {emp.pin}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--mnp-primary)]">
                        <Building2 className="w-3 h-3 shrink-0" />
                        <span>
                          {empDeptCat
                            ? language === 'hi'
                              ? empDeptCat.deptHi
                              : empDeptCat.deptEn
                            : language === 'hi'
                              ? 'सभी विभाग'
                              : 'All Departments'}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${emp.active
                        ? 'bg-[var(--mnp-success-bg)] text-[var(--mnp-success)]'
                        : 'bg-[var(--mnp-error-bg)] text-[var(--mnp-error)]'
                        }`}
                    >
                      {emp.active ? t.activeLabel : t.inactiveLabel}
                    </span>
                  </div>

                  {/* Role & Department Assignment + Actions */}
                  <div className="space-y-2 pt-2 border-t border-[var(--mnp-border)]">
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        aria-label={t.editRoleLabel}
                        value={emp.role}
                        disabled={isSelf}
                        onChange={(e) => {
                          const nextRole = e.target.value as OfficerRole;
                          const nextDept: ComplaintCategoryId | 'all' =
                            nextRole === 'dept_officer' || nextRole === 'field_staff'
                              ? emp.department === 'all'
                                ? 'sanitation'
                                : emp.department
                              : 'all';
                          updateEmployee(emp.id, { role: nextRole, department: nextDept });
                        }}
                        className="min-h-[40px] px-2 rounded-[8px] border border-[var(--mnp-border-strong)] bg-[var(--mnp-surface)] text-xs font-semibold text-[var(--mnp-text)] disabled:opacity-60"
                      >
                        <option value="field_staff">{roleLabels.field_staff}</option>
                        <option value="dept_officer">{roleLabels.dept_officer}</option>
                        <option value="cmo">{roleLabels.cmo}</option>
                        <option value="mayor">{roleLabels.mayor}</option>
                        <option value="admin">{roleLabels.admin}</option>
                      </select>

                      <select
                        aria-label={t.departmentLabel}
                        value={emp.department}
                        disabled={isSelf || !needsSpecificDept}
                        onChange={(e) =>
                          updateEmployee(emp.id, {
                            department: e.target.value as ComplaintCategoryId | 'all',
                          })
                        }
                        className="min-h-[40px] px-2 rounded-[8px] border border-[var(--mnp-border-strong)] bg-[var(--mnp-surface)] text-xs font-semibold text-[var(--mnp-text)] disabled:opacity-60"
                      >
                        {!needsSpecificDept && (
                          <option value="all">
                            {language === 'hi' ? 'सभी विभाग' : 'All Depts'}
                          </option>
                        )}
                        {CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {language === 'hi' ? c.labelHi : c.labelEn}
                          </option>
                        ))}
                      </select>
                    </div>

                    {!isSelf && (
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => updateEmployee(emp.id, { active: !emp.active })}
                          className="min-h-[38px] px-3 rounded-[8px] border border-[var(--mnp-border-strong)] text-[11px] font-bold text-[var(--mnp-text)] hover:bg-[var(--mnp-surface-muted)]"
                        >
                          {emp.active ? t.inactiveLabel : t.activeLabel}
                        </button>
                        <button
                          type="button"
                          aria-label={t.deleteBtn}
                          onClick={() => deleteEmployee(emp.id)}
                          className="min-h-[38px] min-w-[38px] rounded-[8px] border border-[#F5B8B8] dark:border-[#7A272D] bg-[var(--mnp-error-bg)] text-[var(--mnp-error)] flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: MUNICIPAL WORKS (ACHIEVEMENTS) MANAGEMENT */}
      {tab === 'works' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className={UI.sectionTitle}>
              {language === 'hi' ? 'नगरपालिका द्वारा किये गए कार्य' : 'Works Done by Nagar Palika'} ({achievements.length})
            </h2>
            <button
              type="button"
              onClick={openAddWork}
              className="min-h-[40px] px-3 rounded-[10px] bg-[var(--mnp-primary)] hover:bg-[var(--mnp-primary-hover)] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>{language === 'hi' ? 'नया कार्य जोड़ें' : 'Add Work'}</span>
            </button>
          </div>

          {/* Search bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--mnp-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchWork}
              onChange={(e) => setSearchWork(e.target.value)}
              placeholder={language === 'hi' ? 'कार्य या वार्ड खोजें...' : 'Search municipal work...'}
              className={`${UI.input} pl-9 text-xs`}
            />
          </div>

          {/* Add / Edit Modal Card */}
          {showWorkModal && (
            <form noValidate onSubmit={handleSaveWork} className={`${UI.card} p-4 space-y-3 border-2 border-[var(--mnp-primary)]/40 shadow-md`}>
              <div className="flex items-center justify-between border-b border-[var(--mnp-border)] pb-2.5">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[var(--mnp-primary)]" />
                  <span className="text-sm font-bold text-[var(--mnp-text)]">
                    {editingWorkId
                      ? (language === 'hi' ? 'कार्य विवरण संपादित करें' : 'Edit Municipal Work')
                      : (language === 'hi' ? 'नया नगरपालिका कार्य जोड़ें' : 'Add Municipal Work')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWorkModal(false)}
                  className="min-h-[32px] min-w-[32px] rounded-full hover:bg-[var(--mnp-surface-muted)] flex items-center justify-center text-[var(--mnp-text-muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                    {language === 'hi' ? 'शीर्षक (हिन्दी)' : 'Title (Hindi)'} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={workTitleHi}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWorkTitleHi(val);
                      if (workError) setWorkError(getWorkValidationError({ titleHi: val }));
                    }}
                    placeholder="उदा. घंटाघर से स्टेशन रोड चौड़ीकरण एवं डामरीकरण"
                    className={`${UI.input} w-full`}
                  />
                </div>

                <div>
                  <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                    {language === 'hi' ? 'शीर्षक (अंग्रेज़ी)' : 'Title (English)'} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={workTitleEn}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWorkTitleEn(val);
                      if (workError) setWorkError(getWorkValidationError({ titleEn: val }));
                    }}
                    placeholder="e.g. Ghantaghar to Station Road Widening & Asphalt"
                    className={`${UI.input} w-full`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                      {language === 'hi' ? 'श्रेणी (Category)' : 'Category'}
                    </label>
                    <select
                      value={workCategory}
                      onChange={(e) => setWorkCategory(e.target.value as AchievementItem['category'])}
                      className={`${UI.input} w-full text-xs`}
                    >
                      <option value="roads">सड़क विकास (Roads)</option>
                      <option value="water">जल प्रदाय व ड्रेनेज (Water & Drainage)</option>
                      <option value="sanitation">स्वास्थ्य व स्वच्छता (Health & Sanitation)</option>
                      <option value="beautification">सौंदर्यीकरण व भवन (Beautification & Halls)</option>
                      <option value="pilgrim">तीर्थ सेवा व आश्रय (Pilgrim & Shelters)</option>
                      <option value="energy">जनकल्याण योजनाएं (Social Welfare)</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                      {language === 'hi' ? 'वार्ड संख्या (Ward No.)' : 'Ward Number'}
                    </label>
                    <select
                      value={workWard ?? ''}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : undefined;
                        setWorkWard(val);
                        if (workError) setWorkError(getWorkValidationError({ ward: val }));
                      }}
                      className={`${UI.input} w-full text-xs`}
                    >
                      <option value="">
                        {language === 'hi' ? 'सभी वार्ड / नगर स्तर' : 'All Wards / Citywide'}
                      </option>
                      {WARDS.map((w) => (
                        <option key={w.id} value={w.id}>
                          {language === 'hi' ? w.nameHi : w.nameEn}
                        </option>
                      ))}
                      {workWard !== undefined && !WARDS.some((w) => w.id === workWard) && (
                        <option value={workWard}>
                          {language === 'hi' ? `वार्ड ${workWard}` : `Ward ${workWard}`}
                        </option>
                      )}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                      {language === 'hi' ? 'स्वीकृत बजट' : 'Approved Budget'}
                    </label>
                    <input
                      type="text"
                      value={workBudget}
                      onChange={(e) => setWorkBudget(e.target.value)}
                      placeholder="उदा. ₹48.5 लाख"
                      className={`${UI.input} w-full`}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                      {language === 'hi' ? 'पूर्ण होने की तिथि' : 'Completion Date'}
                    </label>
                    <input
                      type="date"
                      value={workCompletionDate}
                      onChange={(e) => setWorkCompletionDate(e.target.value)}
                      className={`${UI.input} w-full`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                      {language === 'hi' ? 'पैमाना (Value)' : 'Metric Value'}
                    </label>
                    <input
                      type="text"
                      value={workMetricValue}
                      onChange={(e) => setWorkMetricValue(e.target.value)}
                      placeholder="12.5 किमी"
                      className={`${UI.input} w-full`}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                      {language === 'hi' ? 'पैमाना लेबल (हिन्दी / English)' : 'Metric Label'}
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={workMetricLabelHi}
                        onChange={(e) => setWorkMetricLabelHi(e.target.value)}
                        placeholder="सड़क डामरीकरण"
                        className={`${UI.input} flex-1 text-xs`}
                      />
                      <input
                        type="text"
                        value={workMetricLabelEn}
                        onChange={(e) => setWorkMetricLabelEn(e.target.value)}
                        placeholder="Road Asphalt"
                        className={`${UI.input} flex-1 text-xs`}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                    {language === 'hi' ? 'विवरण (हिन्दी)' : 'Description (Hindi)'}
                  </label>
                  <textarea
                    rows={2}
                    value={workDescHi}
                    onChange={(e) => setWorkDescHi(e.target.value)}
                    placeholder="कार्य का विस्तृत विवरण लिखें..."
                    className={`${UI.input} w-full`}
                  />
                </div>

                <div>
                  <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                    {language === 'hi' ? 'विवरण (अंग्रेज़ी)' : 'Description (English)'}
                  </label>
                  <textarea
                    rows={2}
                    value={workDescEn}
                    onChange={(e) => setWorkDescEn(e.target.value)}
                    placeholder="Enter detailed description in English..."
                    className={`${UI.input} w-full`}
                  />
                </div>

                {/* Photos & Presets */}
                <div className="space-y-1.5 p-2.5 rounded-[12px] bg-[var(--mnp-surface-muted)] border border-[var(--mnp-border)]">
                  <div className="font-bold text-[var(--mnp-text)] text-xs mb-1">
                    {language === 'hi' ? 'कार्य की तस्वीरें (Before / After Photos)' : 'Work Photos'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[11px] text-[var(--mnp-text-secondary)] block mb-1">Before Photo URL:</span>
                      <input
                        type="text"
                        value={workPhotoBefore}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWorkPhotoBefore(val);
                          if (workError) setWorkError(getWorkValidationError({ photoBefore: val }));
                        }}
                        placeholder="URL..."
                        className={`${UI.input} w-full text-xs`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setWorkPhotoBefore(SAMPLE_PHOTOS.pothole);
                          if (workError) setWorkError(getWorkValidationError({ photoBefore: SAMPLE_PHOTOS.pothole }));
                        }}
                        className="text-[10px] text-[var(--mnp-primary)] font-bold mt-1 hover:underline block"
                      >
                        + {language === 'hi' ? 'सैंपल गढ्ढा फोटो' : 'Sample Pothole'}
                      </button>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--mnp-text-secondary)] block mb-1">After Photo URL:</span>
                      <input
                        type="text"
                        value={workPhotoAfter}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWorkPhotoAfter(val);
                          if (workError) setWorkError(getWorkValidationError({ photoAfter: val }));
                        }}
                        placeholder="URL..."
                        className={`${UI.input} w-full text-xs`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setWorkPhotoAfter(SAMPLE_PHOTOS.repairedRoad);
                          if (workError) setWorkError(getWorkValidationError({ photoAfter: SAMPLE_PHOTOS.repairedRoad }));
                        }}
                        className="text-[10px] text-[var(--mnp-primary)] font-bold mt-1 hover:underline block"
                      >
                        + {language === 'hi' ? 'सैंपल पूर्ण फोटो' : 'Sample Repaired'}
                      </button>
                    </div>
                  </div>
                </div>

                {workError && (
                  <p className={UI.errorText} role="alert">
                    {workError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowWorkModal(false)}
                    className="min-h-[42px] px-3.5 rounded-[10px] border border-[var(--mnp-border-strong)] text-xs font-bold text-[var(--mnp-text-muted)] hover:bg-[var(--mnp-surface-muted)]"
                  >
                    {t.cancel || (language === 'hi' ? 'रद्द करें' : 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 rounded-[10px] bg-[var(--mnp-primary)] hover:bg-[var(--mnp-primary-hover)] text-white text-xs font-bold shadow-xs"
                  >
                    {editingWorkId
                      ? (language === 'hi' ? 'परिवर्तन सुरक्षित करें' : 'Update Work')
                      : (language === 'hi' ? 'कार्य दर्ज करें' : 'Save Work')}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Works List */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
            {achievements
              .filter((ach) => {
                if (!searchWork.trim()) return true;
                const q = searchWork.toLowerCase();
                return (
                  ach.titleHi.toLowerCase().includes(q) ||
                  ach.titleEn.toLowerCase().includes(q) ||
                  ach.category.toLowerCase().includes(q) ||
                  (ach.ward && `वार्ड ${ach.ward} ward ${ach.ward}`.toLowerCase().includes(q))
                );
              })
              .map((item) => {
                const photo = item.photoAfter || item.photo || item.photoBefore;
                return (
                  <div key={item.id} className={`${UI.card} p-3.5 space-y-2.5 text-xs`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] font-bold text-[10px]">
                            {language === 'hi' ? item.categoryLabelHi : item.categoryLabelEn}
                          </span>
                          {item.ward && (
                            <span className="px-2 py-0.5 rounded-full bg-[var(--mnp-surface-muted)] text-[var(--mnp-text-muted)] font-semibold text-[10px] border border-[var(--mnp-border)]">
                              {language === 'hi' ? `वार्ड ${item.ward}` : `Ward ${item.ward}`}
                            </span>
                          )}
                          <span className="text-[10.5px] text-[var(--mnp-text-muted)] tabular-nums">
                            {formatDate(item.completionDate, language)}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[var(--mnp-text)] leading-snug">
                          {language === 'hi' ? item.titleHi : item.titleEn}
                        </h3>
                        <p className="text-[11.5px] text-[var(--mnp-text-secondary)] line-clamp-2">
                          {language === 'hi' ? item.descriptionHi : item.descriptionEn}
                        </p>
                      </div>

                      {photo && (
                        <img
                          src={photo}
                          alt={item.titleHi}
                          className="w-14 h-14 rounded-[10px] object-cover shrink-0 bg-[var(--mnp-surface-muted)] border border-[var(--mnp-border)]"
                        />
                      )}
                    </div>

                    <div className="pt-2 border-t border-[var(--mnp-border)] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--mnp-primary)]">
                        {item.budget && <span>बजट: {item.budget}</span>}
                        {item.keyMetric && (
                          <span className="text-[var(--mnp-success)]">
                            • {item.keyMetric.value} ({language === 'hi' ? item.keyMetric.labelHi : item.keyMetric.labelEn})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditWork(item)}
                          aria-label={language === 'hi' ? 'संपादित करें' : 'Edit'}
                          className="min-h-[34px] min-w-[34px] rounded-[8px] border border-[var(--mnp-border-strong)] text-[var(--mnp-primary)] hover:bg-[var(--mnp-surface-muted)] flex items-center justify-center transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteAchievement(item.id)}
                          aria-label={t.deleteBtn}
                          className="min-h-[34px] min-w-[34px] rounded-[8px] border border-[#F5B8B8] dark:border-[#7A272D] bg-[var(--mnp-error-bg)] text-[var(--mnp-error)] flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB: CITY NEWS MANAGEMENT */}
      {tab === 'news' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className={UI.sectionTitle}>
              {language === 'hi' ? 'नगर समाचार अपडेट' : 'City News Updates'} ({news.length})
            </h2>
            <button
              type="button"
              onClick={openAddNews}
              className="min-h-[40px] px-3 rounded-[10px] bg-[var(--mnp-primary)] hover:bg-[var(--mnp-primary-hover)] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>{language === 'hi' ? 'नया समाचार प्रकाशित करें' : 'Publish News'}</span>
            </button>
          </div>

          {/* Search bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--mnp-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchNews}
              onChange={(e) => setSearchNews(e.target.value)}
              placeholder={language === 'hi' ? 'समाचार खोजें...' : 'Search news...'}
              className={`${UI.input} pl-9 text-xs`}
            />
          </div>

          {/* Add / Edit News Modal Card */}
          {showNewsModal && (
            <form noValidate onSubmit={handleSaveNews} className={`${UI.card} p-4 space-y-3 border-2 border-[var(--mnp-primary)]/40 shadow-md`}>
              <div className="flex items-center justify-between border-b border-[var(--mnp-border)] pb-2.5">
                <div className="flex items-center gap-2">
                  <Newspaper className="w-4 h-4 text-[var(--mnp-primary)]" />
                  <span className="text-sm font-bold text-[var(--mnp-text)]">
                    {editingNewsId
                      ? (language === 'hi' ? 'समाचार विवरण संपादित करें' : 'Edit News Article')
                      : (language === 'hi' ? 'नया समाचार प्रकाशित करें' : 'Publish News Article')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewsModal(false)}
                  className="min-h-[32px] min-w-[32px] rounded-full hover:bg-[var(--mnp-surface-muted)] flex items-center justify-center text-[var(--mnp-text-muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                    {language === 'hi' ? 'शीर्षक (हिन्दी)' : 'Title (Hindi)'} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newsTitleHi}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewsTitleHi(val);
                      if (newsError) setNewsError(getNewsValidationError({ titleHi: val }));
                    }}
                    placeholder="उदा. शारदा देवी मेला: नगर पालिका द्वारा विशेष सफाई एवं प्रकाश व्यवस्था"
                    className={`${UI.input} w-full`}
                  />
                </div>

                <div>
                  <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                    {language === 'hi' ? 'शीर्षक (अंग्रेज़ी)' : 'Title (English)'} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newsTitleEn}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewsTitleEn(val);
                      if (newsError) setNewsError(getNewsValidationError({ titleEn: val }));
                    }}
                    placeholder="e.g. Sharda Devi Fair: Special Cleanliness & Lighting Drive"
                    className={`${UI.input} w-full`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                      {language === 'hi' ? 'श्रेणी (Category)' : 'Category'}
                    </label>
                    <select
                      value={newsCategory}
                      onChange={(e) => {
                        const val = e.target.value as NewsItem['category'];
                        setNewsCategory(val);
                        if (newsError) setNewsError(getNewsValidationError({ category: val }));
                      }}
                      className={`${UI.input} w-full text-xs`}
                    >
                      <option value="announcement">घोषणा (Announcement)</option>
                      <option value="sanitation">स्वच्छता (Sanitation)</option>
                      <option value="water">पेयजल (Water Supply)</option>
                      <option value="temple">मंदिर दर्शन (Temple & Darshan)</option>
                      <option value="civic">लोक निर्माण (Civic Works)</option>
                      <option value="alert">सतर्कता अलर्ट (Alert)</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                      {language === 'hi' ? 'प्रकाशन तिथि' : 'Publish Date'}
                    </label>
                    <input
                      type="date"
                      value={newsDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewsDate(val);
                        if (newsError) setNewsError(getNewsValidationError({ date: val }));
                      }}
                      className={`${UI.input} w-full`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                      {language === 'hi' ? 'स्रोत विभाग (हिन्दी)' : 'Source Dept (Hindi)'}
                    </label>
                    <input
                      type="text"
                      value={newsSourceDeptHi}
                      onChange={(e) => setNewsSourceDeptHi(e.target.value)}
                      placeholder="उदा. स्वास्थ्य एवं स्वच्छता शाखा"
                      className={`${UI.input} w-full`}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                      {language === 'hi' ? 'स्रोत विभाग (अंग्रेज़ी)' : 'Source Dept (English)'}
                    </label>
                    <input
                      type="text"
                      value={newsSourceDeptEn}
                      onChange={(e) => setNewsSourceDeptEn(e.target.value)}
                      placeholder="e.g. Health & Sanitation Dept"
                      className={`${UI.input} w-full`}
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                    {language === 'hi' ? 'संक्षिप्त विवरण (Summary Hindi)' : 'Summary (Hindi)'} <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={newsSummaryHi}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewsSummaryHi(val);
                      if (newsError) setNewsError(getNewsValidationError({ summaryHi: val }));
                    }}
                    placeholder="समाचार का संक्षिप्त सारांश..."
                    className={`${UI.input} w-full`}
                  />
                </div>

                <div>
                  <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                    {language === 'hi' ? 'संक्षिप्त विवरण (Summary English)' : 'Summary (English)'} <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={newsSummaryEn}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewsSummaryEn(val);
                      if (newsError) setNewsError(getNewsValidationError({ summaryEn: val }));
                    }}
                    placeholder="Brief news summary in English..."
                    className={`${UI.input} w-full`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-[var(--mnp-text-secondary)] block mb-1">
                      {language === 'hi' ? 'फोटो URL (वैकल्पिक)' : 'Photo URL (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={newsPhoto}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewsPhoto(val);
                        if (!isValidMediaUrl(val) || newsError) {
                          setNewsError(getNewsValidationError({ photo: val }));
                        }
                      }}
                      placeholder="https://..."
                      className={`${UI.input} w-full text-xs`}
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-5">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newsIsBreaking}
                        onChange={(e) => setNewsIsBreaking(e.target.checked)}
                        className="w-4 h-4 rounded text-[var(--mnp-primary)] focus:ring-[var(--mnp-primary)]"
                      />
                      <span className="font-bold text-[var(--mnp-error)] flex items-center gap-1">
                        <span>🔥</span>
                        <span>{language === 'hi' ? 'मुख्य/ब्रेकिंग समाचार' : 'Breaking News'}</span>
                      </span>
                    </label>
                  </div>
                </div>

                {newsError && (
                  <p className={UI.errorText} role="alert">
                    {newsError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowNewsModal(false)}
                    className="min-h-[42px] px-3.5 rounded-[10px] border border-[var(--mnp-border-strong)] text-xs font-bold text-[var(--mnp-text-muted)] hover:bg-[var(--mnp-surface-muted)]"
                  >
                    {t.cancel || (language === 'hi' ? 'रद्द करें' : 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 rounded-[10px] bg-[var(--mnp-primary)] hover:bg-[var(--mnp-primary-hover)] text-white text-xs font-bold shadow-xs"
                  >
                    {editingNewsId
                      ? (language === 'hi' ? 'समाचार अपडेट करें' : 'Update News')
                      : (language === 'hi' ? 'समाचार प्रकाशित करें' : 'Publish News')}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* News List */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
            {news
              .filter((item) => {
                if (!searchNews.trim()) return true;
                const q = searchNews.toLowerCase();
                return (
                  item.titleHi.toLowerCase().includes(q) ||
                  item.titleEn.toLowerCase().includes(q) ||
                  item.category.toLowerCase().includes(q) ||
                  item.sourceDeptHi.toLowerCase().includes(q) ||
                  item.sourceDeptEn.toLowerCase().includes(q)
                );
              })
              .map((item) => {
                return (
                  <div key={item.id} className={`${UI.card} p-3.5 space-y-2 text-xs`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {item.isBreaking && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FFEBEE] text-[#D32F2F] dark:bg-[#3A1518] dark:text-[#F87171] font-bold text-[10px] flex items-center gap-1">
                              <span>🔥</span>
                              <span>{language === 'hi' ? 'ब्रेकिंग' : 'Breaking'}</span>
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] font-bold text-[10px]">
                            {language === 'hi' ? item.categoryLabelHi : item.categoryLabelEn}
                          </span>
                          <span className="text-[10.5px] text-[var(--mnp-text-muted)] tabular-nums">
                            {item.date} • {language === 'hi' ? item.timeHi : item.timeEn}
                          </span>
                        </div>

                        <h3 className="text-sm font-bold text-[var(--mnp-text)] leading-snug">
                          {language === 'hi' ? item.titleHi : item.titleEn}
                        </h3>
                        <p className="text-[11.5px] text-[var(--mnp-text-secondary)] line-clamp-2">
                          {language === 'hi' ? item.summaryHi : item.summaryEn}
                        </p>
                        <div className="text-[10.5px] text-[var(--mnp-text-muted)] font-medium">
                          📍 {language === 'hi' ? item.sourceDeptHi : item.sourceDeptEn}
                        </div>
                      </div>

                      {item.photo && (
                        <img
                          src={item.photo}
                          alt={item.titleHi}
                          className="w-14 h-14 rounded-[10px] object-cover shrink-0 bg-[var(--mnp-surface-muted)] border border-[var(--mnp-border)]"
                        />
                      )}
                    </div>

                    <div className="pt-2 border-t border-[var(--mnp-border)] flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditNews(item)}
                        aria-label={language === 'hi' ? 'संपादित करें' : 'Edit'}
                        className="min-h-[34px] min-w-[34px] rounded-[8px] border border-[var(--mnp-border-strong)] text-[var(--mnp-primary)] hover:bg-[var(--mnp-surface-muted)] flex items-center justify-center transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteNews(item.id)}
                        aria-label={t.deleteBtn}
                        className="min-h-[34px] min-w-[34px] rounded-[8px] border border-[#F5B8B8] dark:border-[#7A272D] bg-[var(--mnp-error-bg)] text-[var(--mnp-error)] flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB 2: NOTICES & TENDERS MANAGEMENT */}
      {tab === 'notices' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className={UI.sectionTitle}>
              {t.tabNotices} ({notices.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowAddNotice((v) => !v)}
              className="min-h-[40px] px-3 rounded-[10px] bg-[var(--mnp-accent)] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addNoticeBtn}</span>
            </button>
          </div>

          {showAddNotice && (
            <form onSubmit={handleAddNotice} className={`${UI.card} p-3.5 space-y-2.5`}>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={noticeType}
                  onChange={(e) => setNoticeType(e.target.value as Notice['type'])}
                  className={UI.input}
                >
                  <option value="notice">{language === 'hi' ? 'सामान्य सूचना' : 'General Notice'}</option>
                  <option value="tender">{language === 'hi' ? 'निविदा (Tender)' : 'Tender'}</option>
                  <option value="navratri">{language === 'hi' ? 'नवरात्रि / मंदिर सूचना' : 'Navratri / Temple'}</option>
                </select>
                <input
                  type="text"
                  value={noticeRef}
                  onChange={(e) => setNoticeRef(e.target.value)}
                  placeholder="MNP/2026/501"
                  className={UI.input}
                />
              </div>
              <input
                type="text"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder={language === 'hi' ? 'सूचना का शीर्षक...' : 'Notice headline...'}
                className={UI.input}
              />
              <textarea
                rows={3}
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                placeholder={language === 'hi' ? 'सूचना का पूरा विवरण...' : 'Full announcement details...'}
                className={UI.textarea}
              />
              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--mnp-text-secondary)] cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={broadcastPush}
                  onChange={(e) => setBroadcastPush(e.target.checked)}
                  className="w-4 h-4 accent-[#2196F3]"
                />
                <span>{t.broadcastPushLabel}</span>
              </label>
              {noticeError && <p className={UI.errorText}>{noticeError}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddNotice(false)}
                  className={`${UI.btnOutline} text-xs`}
                >
                  {t.cancel}
                </button>
                <button type="submit" className={`${UI.btnPrimary} flex-1 text-xs`}>
                  {t.addNoticeBtn}
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {notices.map((n) => (
              <div key={n.id} className={`${UI.card} p-3.5 space-y-1.5 text-xs`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--mnp-primary)] tabular-nums">
                    {n.refNo} · {formatDate(n.date, language)}
                  </span>
                  <button
                    type="button"
                    aria-label={t.deleteBtn}
                    onClick={() => deleteNotice(n.id)}
                    className="min-h-[36px] min-w-[36px] rounded-[8px] text-[var(--mnp-error)] hover:bg-[var(--mnp-error-bg)] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="text-sm font-bold text-[var(--mnp-text)]">
                  {language === 'hi' ? n.titleHi : n.titleEn}
                </div>
                <p className="text-[var(--mnp-text-secondary)] leading-relaxed">
                  {language === 'hi' ? n.bodyHi : n.bodyEn}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: REAL-TIME DATA FEEDS (Temple Crowd/Parking/Ropeway + Garbage Van Live Status) */}
      {tab === 'live_feeds' && (
        <div className="space-y-4">
          {/* Maa Sharda Temple Live Feed */}
          <section className={`${UI.card} p-3.5 space-y-3`}>
            <h2 className={`${UI.sectionTitle} flex items-center gap-1.5`}>
              <Radio className="w-4 h-4 text-[var(--mnp-accent)]" />
              <span>{t.templeLiveFeedTitle}</span>
            </h2>

            {/* Crowd Level */}
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[var(--mnp-text-secondary)]">
                {t.crowdLevelTitle}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['low', 'medium', 'high'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => updateTempleFeed({ crowdLevel: lvl })}
                    className={`min-h-[44px] rounded-[10px] border text-xs font-bold ${templeFeed.crowdLevel === lvl
                      ? 'bg-[var(--mnp-primary)] text-white border-[var(--mnp-primary)]'
                      : 'bg-[var(--mnp-surface-muted)] text-[var(--mnp-text-secondary)] border-[var(--mnp-border)]'
                      }`}
                  >
                    {lvl === 'low'
                      ? language === 'hi'
                        ? 'कम भीड़'
                        : 'Low'
                      : lvl === 'medium'
                        ? language === 'hi'
                          ? 'मध्यम'
                          : 'Medium'
                        : language === 'hi'
                          ? 'अधिक भीड़'
                          : 'High'}
                  </button>
                ))}
              </div>
            </div>

            {/* Parking Zones Live Capacity */}
            <div className="space-y-2 pt-2 border-t border-[var(--mnp-border)]">
              <p className="text-xs font-bold text-[var(--mnp-text-secondary)]">{t.parkingTitle}</p>
              {templeFeed?.parkingZones?.map((pk) => (
                <div key={pk.id} className={`${UI.surfaceMuted} p-2.5 space-y-2 text-xs`}>
                  <div className="font-bold text-[var(--mnp-text)]">
                    {language === 'hi' ? pk.nameHi : pk.nameEn}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={pk.capacity}
                      value={pk.available}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(pk.capacity, Number(e.target.value) || 0));
                        const nextStatus: 'open' | 'tight' | 'full' =
                          val === 0 ? 'full' : val < pk.capacity * 0.2 ? 'tight' : 'open';
                        updateTempleFeed({
                          parkingZones: templeFeed.parkingZones.map((z) =>
                            z.id === pk.id ? { ...z, available: val, status: nextStatus } : z
                          ),
                        });
                      }}
                      className="w-20 min-h-[40px] px-2.5 rounded-[8px] border border-[var(--mnp-border-strong)] bg-[var(--mnp-surface)] text-xs font-bold tabular-nums"
                    />
                    <span className="text-[var(--mnp-text-muted)] tabular-nums">/ {pk.capacity}</span>
                    <select
                      value={pk.status}
                      onChange={(e) =>
                        updateTempleFeed({
                          parkingZones: templeFeed.parkingZones.map((z) =>
                            z.id === pk.id
                              ? { ...z, status: e.target.value as 'open' | 'tight' | 'full' }
                              : z
                          ),
                        })
                      }
                      className="flex-1 min-h-[40px] px-2 rounded-[8px] border border-[var(--mnp-border-strong)] bg-[var(--mnp-surface)] text-xs font-semibold"
                    >
                      <option value="open">{language === 'hi' ? 'उपलब्ध (Open)' : 'Open'}</option>
                      <option value="tight">{language === 'hi' ? 'सीमित (Tight)' : 'Tight'}</option>
                      <option value="full">{language === 'hi' ? 'पूर्ण (Full)' : 'Full'}</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>

            {/* Ropeway & Water Notes */}
            <div className="space-y-2 pt-2 border-t border-[var(--mnp-border)]">
              <label className="block text-xs font-bold text-[var(--mnp-text-secondary)]">
                {t.ropewayStairsTitle}
              </label>
              <input
                type="text"
                value={ropewayText}
                onChange={(e) => setRopewayText(e.target.value)}
                className={UI.input}
              />
              <label className="block text-xs font-bold text-[var(--mnp-text-secondary)]">
                {t.toiletsWaterTitle}
              </label>
              <textarea
                rows={2}
                value={toiletsText}
                onChange={(e) => setToiletsText(e.target.value)}
                className={UI.textarea}
              />
              <button
                type="button"
                onClick={() =>
                  updateTempleFeed({
                    ropewayStatusHi: ropewayText,
                    ropewayStatusEn: ropewayText,
                    toiletsWaterNoteHi: toiletsText,
                    toiletsWaterNoteEn: toiletsText,
                  })
                }
                className={`${UI.btnPrimary} w-full text-xs`}
              >
                {t.saveChangesBtn}
              </button>
            </div>
          </section>

          {/* Garbage Van Live Route Status */}
          <section className={`${UI.card} p-3.5 space-y-2.5`}>
            <h2 className={`${UI.sectionTitle} flex items-center gap-1.5`}>
              <Truck className="w-4 h-4 text-[var(--mnp-success)]" />
              <span>{t.garbageLiveFeedTitle}</span>
            </h2>
            <div className="space-y-2">
              {garbageRoutes.map((route) => (
                <div key={route.id} className={`${UI.surfaceMuted} p-3 space-y-2 text-xs`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--mnp-text)]">{route.vehicleNo}</span>
                    <span className="text-[11px] font-bold text-[var(--mnp-primary)] tabular-nums">
                      {t.wardLabel}: {route.wardsCovered.join(', ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={route.status || 'on_route'}
                      onChange={(e) =>
                        updateGarbageRoute(route.id, {
                          status: e.target.value as 'on_route' | 'delayed' | 'completed',
                        })
                      }
                      className="min-h-[40px] px-2 rounded-[8px] border border-[var(--mnp-border-strong)] bg-[var(--mnp-surface)] text-xs font-semibold"
                    >
                      <option value="on_route">
                        {language === 'hi' ? 'मार्ग पर सक्रिय' : 'On Route'}
                      </option>
                      <option value="delayed">
                        {language === 'hi' ? 'विलंबित (Delayed)' : 'Delayed'}
                      </option>
                      <option value="completed">
                        {language === 'hi' ? 'संग्रहण पूर्ण' : 'Completed'}
                      </option>
                    </select>
                    <input
                      type="text"
                      value={language === 'hi' ? route.scheduleHi : route.scheduleEn}
                      onChange={(e) =>
                        updateGarbageRoute(route.id, {
                          scheduleHi: e.target.value,
                          scheduleEn: e.target.value,
                        })
                      }
                      className="min-h-[40px] px-2.5 rounded-[8px] border border-[var(--mnp-border-strong)] bg-[var(--mnp-surface)] text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: CITY INFORMATION (Contacts, Ward Directory, Helplines) */}
      {tab === 'city_info' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-[10px] bg-[var(--mnp-surface)] border border-[var(--mnp-border)]">
            {(['contacts', 'wards', 'helplines'] as const).map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setInfoSubTab(sub)}
                className={`min-h-[38px] rounded-[8px] text-[11px] font-bold ${infoSubTab === sub
                  ? 'bg-[var(--mnp-primary)] text-white'
                  : 'text-[var(--mnp-text-secondary)]'
                  }`}
              >
                {sub === 'contacts'
                  ? t.tabContacts
                  : sub === 'wards'
                    ? t.tabWards
                    : t.tileHelplines}
              </button>
            ))}
          </div>

          {/* Municipal Contacts */}
          {infoSubTab === 'contacts' && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setShowAddContact((v) => !v)}
                className={`${UI.btnAccent} w-full text-xs flex items-center justify-center gap-1.5`}
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'hi' ? 'नया विभाग संपर्क जोड़ें' : 'Add Department Contact'}</span>
              </button>

              {showAddContact && (
                <form onSubmit={handleAddContact} className={`${UI.card} p-3.5 space-y-2`}>
                  <input
                    type="text"
                    value={ctDept}
                    onChange={(e) => setCtDept(e.target.value)}
                    placeholder={language === 'hi' ? 'विभाग का नाम' : 'Department name'}
                    className={UI.input}
                  />
                  <input
                    type="text"
                    value={ctOfficer}
                    onChange={(e) => setCtOfficer(e.target.value)}
                    placeholder={language === 'hi' ? 'अधिकारी का नाम' : 'Officer name'}
                    className={UI.input}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={ctDesig}
                      onChange={(e) => setCtDesig(e.target.value)}
                      placeholder={language === 'hi' ? 'पदनाम' : 'Designation'}
                      className={UI.input}
                    />
                    <input
                      type="text"
                      value={ctPhone}
                      onChange={(e) => setCtPhone(e.target.value)}
                      placeholder="07674-000399"
                      className={UI.input}
                    />
                  </div>
                  <button type="submit" className={`${UI.btnSuccess} w-full text-xs`}>
                    {t.saveChangesBtn}
                  </button>
                </form>
              )}

              {contacts.map((ct) => {
                const isEdit = editingContactId === ct.id;
                return (
                  <div key={ct.id} className={`${UI.card} p-3.5 space-y-2 text-xs`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[var(--mnp-text)]">
                          {language === 'hi' ? ct.departmentHi : ct.departmentEn}
                        </div>
                        <div className="text-[var(--mnp-text-secondary)]">
                          {language === 'hi' ? ct.officerNameHi : ct.officerNameEn} · {ct.phone}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingContactId(isEdit ? null : ct.id);
                            setEditCtOfficer(language === 'hi' ? ct.officerNameHi : ct.officerNameEn);
                            setEditCtPhone(ct.phone);
                          }}
                          className="min-h-[36px] min-w-[36px] rounded-[8px] hover:bg-[var(--mnp-surface-muted)] flex items-center justify-center text-[var(--mnp-primary)]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteContact(ct.id)}
                          className="min-h-[36px] min-w-[36px] rounded-[8px] hover:bg-[var(--mnp-error-bg)] flex items-center justify-center text-[var(--mnp-error)]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isEdit && (
                      <div className="pt-2 border-t border-[var(--mnp-border)] space-y-2">
                        <input
                          type="text"
                          value={editCtOfficer}
                          onChange={(e) => setEditCtOfficer(e.target.value)}
                          className={UI.input}
                        />
                        <input
                          type="text"
                          value={editCtPhone}
                          onChange={(e) => setEditCtPhone(e.target.value)}
                          className={UI.input}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateContact(ct.id, {
                              officerNameHi: editCtOfficer,
                              officerNameEn: editCtOfficer,
                              phone: editCtPhone,
                            });
                            setEditingContactId(null);
                          }}
                          className={`${UI.btnSuccess} w-full text-xs`}
                        >
                          {t.saveChangesBtn}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Ward Directory Editor */}
          {infoSubTab === 'wards' && (
            <div className="space-y-2">
              {wardDirectory.map((w) => {
                const isEdit = editingWard === w.ward;
                return (
                  <div key={w.ward} className={`${UI.card} p-3.5 space-y-2 text-xs`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[var(--mnp-primary)]">
                          {t.wardLabel} {w.ward} — {language === 'hi' ? w.areaHi : w.areaEn}
                        </div>
                        <div className="text-[var(--mnp-text-secondary)]">
                          {language === 'hi' ? w.councillorHi : w.councillorEn} · {w.phone}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingWard(isEdit ? null : w.ward);
                          setWardCouncillor(language === 'hi' ? w.councillorHi : w.councillorEn);
                          setWardOfficer(language === 'hi' ? w.wardOfficerHi : w.wardOfficerEn);
                          setWardPhone(w.phone);
                        }}
                        className="min-h-[36px] min-w-[36px] rounded-[8px] hover:bg-[var(--mnp-surface-muted)] flex items-center justify-center text-[var(--mnp-primary)]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>

                    {isEdit && (
                      <div className="pt-2 border-t border-[var(--mnp-border)] space-y-2">
                        <input
                          type="text"
                          value={wardCouncillor}
                          onChange={(e) => setWardCouncillor(e.target.value)}
                          placeholder={t.councillorLabel}
                          className={UI.input}
                        />
                        <input
                          type="text"
                          value={wardOfficer}
                          onChange={(e) => setWardOfficer(e.target.value)}
                          placeholder={t.wardOfficerLabel}
                          className={UI.input}
                        />
                        <input
                          type="text"
                          value={wardPhone}
                          onChange={(e) => setWardPhone(e.target.value)}
                          placeholder="Phone"
                          className={UI.input}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateWardDirectoryEntry(w.ward, {
                              councillorHi: wardCouncillor,
                              councillorEn: wardCouncillor,
                              wardOfficerHi: wardOfficer,
                              wardOfficerEn: wardOfficer,
                              phone: wardPhone,
                            });
                            setEditingWard(null);
                          }}
                          className={`${UI.btnSuccess} w-full text-xs`}
                        >
                          {t.saveChangesBtn}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Emergency Helplines Editor */}
          {infoSubTab === 'helplines' && (
            <div className="space-y-2">
              {helplines.map((hl) => {
                const isEdit = editingHelplineId === hl.id;
                return (
                  <div key={hl.id} className={`${UI.card} p-3.5 space-y-2 text-xs`}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[var(--mnp-text)]">
                          {language === 'hi' ? hl.titleHi : hl.titleEn}
                        </div>
                        <div className="font-bold text-[var(--mnp-primary)] tabular-nums">
                          {hl.sampleNumber}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingHelplineId(isEdit ? null : hl.id);
                          setEditHlNumber(hl.sampleNumber);
                        }}
                        className="min-h-[36px] min-w-[36px] rounded-[8px] hover:bg-[var(--mnp-surface-muted)] flex items-center justify-center text-[var(--mnp-primary)]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>
                    {isEdit && (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={editHlNumber}
                          onChange={(e) => setEditHlNumber(e.target.value)}
                          className={`${UI.input} flex-1 tabular-nums`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateHelpline(hl.id, { sampleNumber: editHlNumber.trim() });
                            setEditingHelplineId(null);
                          }}
                          className="min-h-[48px] px-3 rounded-[10px] bg-[var(--mnp-success)] text-white flex items-center justify-center"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: ALL CITIZEN REQUESTS */}
      {tab === 'requests' && (() => {
        const appIssuesCount = complaints.filter((c) => c.category === 'app_issue').length;
        const filteredComplaints = complaints.filter((c) => {
          if (requestFilter === 'app_issues') return c.category === 'app_issue';
          if (requestFilter === 'municipal') return c.category !== 'app_issue';
          return true;
        });

        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className={UI.sectionTitle}>
                {t.allRequestsTab} ({complaints.length})
              </h2>
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap gap-1.5 p-1 rounded-[10px] bg-[var(--mnp-surface-muted)] border border-[var(--mnp-border)]">
              <button
                type="button"
                onClick={() => setRequestFilter('all')}
                className={`px-3 py-1.5 rounded-[8px] text-xs font-bold transition-colors ${requestFilter === 'all'
                  ? 'bg-[var(--mnp-primary)] text-white shadow-xs'
                  : 'text-[var(--mnp-text-muted)] hover:text-[var(--mnp-text)]'
                  }`}
              >
                {language === 'hi' ? 'सभी अनुरोध' : 'All Requests'} ({complaints.length})
              </button>
              <button
                type="button"
                onClick={() => setRequestFilter('app_issues')}
                className={`px-3 py-1.5 rounded-[8px] text-xs font-bold transition-colors flex items-center gap-1.5 ${requestFilter === 'app_issues'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/30'
                  }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'ऐप समस्याएं' : 'App Issues'}</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
                  {appIssuesCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRequestFilter('municipal')}
                className={`px-3 py-1.5 rounded-[8px] text-xs font-bold transition-colors ${requestFilter === 'municipal'
                  ? 'bg-[var(--mnp-primary)] text-white shadow-xs'
                  : 'text-[var(--mnp-text-muted)] hover:text-[var(--mnp-text)]'
                  }`}
              >
                {language === 'hi' ? 'नागरिक समस्याएं' : 'Municipal Grievances'} (
                {complaints.length - appIssuesCount})
              </button>
            </div>

            {filteredComplaints.length === 0 ? (
              <div className={`${UI.card} p-6 text-center text-xs text-[var(--mnp-text-muted)] space-y-1`}>
                <p className="font-bold">
                  {language === 'hi' ? 'कोई शिकायत नहीं मिली' : 'No requests found'}
                </p>
                <p>
                  {requestFilter === 'app_issues'
                    ? language === 'hi'
                      ? 'वर्तमान में कोई ऐप संबंधित शिकायत लंबित नहीं है।'
                      : 'No app related issues currently pending.'
                    : ''}
                </p>
              </div>
            ) : (
              filteredComplaints.map((c) => {
                const cat = CATEGORIES.find((x) => x.id === c.category);
                const isAppIssue = c.category === 'app_issue';

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setViewingComplaintId(c.id)}
                    className={`${UI.cardInteractive} w-full p-3.5 text-left space-y-2 ${isAppIssue ? 'border-l-4 border-l-purple-600' : ''
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[var(--mnp-primary)] tabular-nums">
                          {c.id}
                        </span>
                        {isAppIssue ? (
                          <span className="inline-flex items-center gap-1 bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            <Wrench className="w-3 h-3" />
                            <span>{language === 'hi' ? 'सीधे Admin को' : 'Direct to Admin'}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--mnp-text-muted)]">
                            {t.wardLabel} {c.ward}
                          </span>
                        )}
                      </div>
                      <StatusBadge status={c.status} />
                    </div>

                    <div className="text-sm font-bold text-[var(--mnp-text)]">
                      {cat ? (language === 'hi' ? cat.labelHi : cat.labelEn) : c.category}
                    </div>

                    <div className="flex items-center justify-between text-xs text-[var(--mnp-text-muted)]">
                      <span className="truncate">
                        {c.name} · {c.landmark}
                      </span>
                      <span className="text-[var(--mnp-primary)] font-bold inline-flex items-center gap-1 shrink-0 ml-2">
                        <Eye className="w-3.5 h-3.5" />
                        {t.viewRequestBtn}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        );
      })()}
    </div>
  );
};
