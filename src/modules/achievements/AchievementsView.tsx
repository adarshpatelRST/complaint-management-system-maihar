import React, { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Droplets,
  Eye,
  IndianRupee,
  Landmark,
  Layers,
  MapPin,
  Sparkles,
  SunMedium,
  TrendingUp,
  Trophy,
  Truck,
  Wrench,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { AchievementItem } from '../../types';
import { UI } from '../../theme/tokens';

function getProjectPhotoTabs(itemId: string, isHi: boolean) {
  switch (itemId) {
    case 'ach-dharmashala-deviji':
      return {
        tab1: isHi ? 'साहू धर्मशाला' : 'Sahu Dharmashala',
        tab2: isHi ? 'परशुराम आश्रम' : 'Parshuram Ashram',
      };
    case 'ach-sanjeevani-clinics':
      return {
        tab1: isHi ? 'वार्ड 03 क्लीनिक' : 'Ward 03 Clinic',
        tab2: isHi ? 'वार्ड 19 क्लीनिक' : 'Ward 19 Clinic',
      };
    case 'ach-mini-smart-muktidham':
      return {
        tab1: isHi ? 'बसोरन टोला/मानपुर' : 'Basoran Tola',
        tab2: isHi ? 'पंजाबी समुदाय' : 'Punjabi Ghat',
      };
    case 'ach-cmuid-auditorium-gopalbagh':
      return {
        tab1: isHi ? '800 सीटर ऑडिटोरियम' : 'City Auditorium',
        tab2: isHi ? 'गोपालबाग तालाब' : 'Gopalbagh Pond',
      };
    case 'ach-entry-gates-football':
      return {
        tab1: isHi ? '3 राजमार्ग प्रवेश द्वार' : 'Entry Gate Arches',
        tab2: isHi ? 'फुटबॉल स्टेडियम' : 'Football Ground',
      };
    case 'ach-kayakalp-roads':
      return {
        tab1: isHi ? 'प्रथम चरण (9 सड़कें)' : 'Phase 1 (9 Roads)',
        tab2: isHi ? 'द्वितीय चरण (4 सड़कें)' : 'Phase 2 (4 Roads)',
      };
    default:
      return {
        tab1: isHi ? 'फोटो 1' : 'Photo 1',
        tab2: isHi ? 'फोटो 2' : 'Photo 2',
      };
  }
}

function parseBudgetToCrores(raw?: string): { crores: number; hasPlus: boolean } {
  if (!raw) return { crores: 0, hasPlus: false };
  const cleaned = raw.replace(/,/g, '').trim();
  const match = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!match) return { crores: 0, hasPlus: false };
  const val = Number(match[1]);
  if (!Number.isFinite(val)) return { crores: 0, hasPlus: false };

  const hasPlus = cleaned.includes('+');
  if (/करोड़|crore|\bcr\b/i.test(cleaned)) {
    return { crores: val, hasPlus };
  }
  if (/लाख|lakh|lac|\bl\b/i.test(cleaned)) {
    return { crores: val / 100, hasPlus };
  }
  if (/हजार|thousand|\bk\b/i.test(cleaned)) {
    return { crores: val / 10000, hasPlus };
  }
  if (val >= 10000) {
    return { crores: val / 10000000, hasPlus };
  }
  return { crores: val / 100, hasPlus };
}

type CategoryFilter = 'all' | 'roads' | 'sanitation' | 'water' | 'pilgrim' | 'beautification' | 'energy';

export const AchievementsView: React.FC = () => {
  const { language, t, achievements } = useApp();
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activePhotoTab, setActivePhotoTab] = useState<Record<string, 'before' | 'after'>>({});
  const [activePhotoIndex, setActivePhotoIndex] = useState<Record<string, number>>({});
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  const isHi = language === 'hi';

  const summary = useMemo(() => {
    let totalCrores = 0;
    let hasPlus = false;
    let completedCount = 0;
    let ongoingCount = 0;
    const distinctWards = new Set<number>();
    let hasCitywideWork = false;
    const years: number[] = [];

    for (const item of achievements) {
      const parsed = parseBudgetToCrores(item.budget);
      totalCrores += parsed.crores;
      if (parsed.hasPlus) hasPlus = true;

      const statusText = `${item.statusBadgeEn || ''} ${item.statusBadgeHi || ''}`.toLowerCase();
      if (statusText.includes('complete') || statusText.includes('पूर्ण')) {
        completedCount += 1;
      } else {
        ongoingCount += 1;
      }

      if (typeof item.ward === 'number' && Number.isFinite(item.ward)) {
        distinctWards.add(item.ward);
      } else {
        hasCitywideWork = true;
      }

      const yearMatches = (item.completionDate || '').match(/\b20\d{2}\b/g);
      if (yearMatches) {
        for (const ym of yearMatches) {
          years.push(Number(ym));
        }
      }
    }

    const plusSuffix = hasPlus ? '+' : '';
    let formattedBudget = '₹ 0';
    if (totalCrores >= 1) {
      formattedBudget = isHi
        ? `₹ ${totalCrores.toFixed(2)}${plusSuffix} करोड़`
        : `₹ ${totalCrores.toFixed(2)}${plusSuffix} Cr`;
    } else if (totalCrores > 0) {
      const lakhs = totalCrores * 100;
      formattedBudget = isHi
        ? `₹ ${lakhs.toFixed(2)}${plusSuffix} लाख`
        : `₹ ${lakhs.toFixed(2)}${plusSuffix} Lakh`;
    }

    const minYear = years.length ? Math.min(...years) : new Date().getFullYear();
    const maxYear = years.length ? Math.max(...years) : new Date().getFullYear();
    const yearSpan = minYear === maxYear ? `${minYear}` : `${minYear} – ${maxYear}`;

    const wardSummaryValue =
      achievements.length === 0
        ? '0'
        : hasCitywideWork && distinctWards.size === 0
          ? isHi
            ? 'समस्त वार्ड'
            : 'All Wards'
          : isHi
            ? `${distinctWards.size} वार्ड${hasCitywideWork ? ' +' : ''}`
            : `${distinctWards.size} Ward${distinctWards.size === 1 ? '' : 's'}${hasCitywideWork ? ' +' : ''}`;

    return {
      totalCount: achievements.length,
      formattedBudget,
      completedCount,
      ongoingCount,
      wardSummaryValue,
      hasCitywideWork,
      yearSpan,
    };
  }, [achievements, isHi]);

  const filterOptions: { id: CategoryFilter; label: string }[] = [
    { id: 'all', label: isHi ? 'सभी कार्य' : 'All Works' },
    { id: 'roads', label: isHi ? 'सड़क विकास' : 'Roads' },
    { id: 'water', label: isHi ? 'जल प्रदाय व ड्रेनेज' : 'Water & Drainage' },
    { id: 'sanitation', label: isHi ? 'स्वास्थ्य व स्वच्छता' : 'Health & Sanitation' },
    { id: 'beautification', label: isHi ? 'सौंदर्यीकरण व भवन' : 'Beautification & Halls' },
    { id: 'pilgrim', label: isHi ? 'तीर्थ सेवा व आश्रय' : 'Pilgrim & Shelters' },
    { id: 'energy', label: isHi ? 'जनकल्याण योजनाएं' : 'Social Welfare' },
  ];

  const filteredAchievements = selectedCategory === 'all'
    ? achievements
    : achievements.filter((item) => item.category === selectedCategory);

  const togglePhotoTab = (id: string, tab: 'before' | 'after') => {
    setActivePhotoTab((prev) => ({ ...prev, [id]: tab }));
  };

  return (
    <div className="p-4 lg:p-6 max-w-7xl mx-auto w-full space-y-5">
      {/* Hero Achievement Header Banner */}
      <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-600 via-orange-600 to-amber-700 text-white shadow-md relative overflow-hidden">
        <div className="relative z-10 space-y-2">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-white/20 backdrop-blur-md">
              <Trophy className="w-5 h-5 text-amber-200" />
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider bg-black/20 px-2.5 py-0.5 rounded-full border border-white/20">
              {isHi ? 'नगर पालिका परिषद मैहर' : 'Nagar Palika Parishad Maihar'}
            </span>
          </div>
          <h1 className="text-lg font-bold leading-tight">
            {t.achievementsTitle}
          </h1>
          <p className="text-xs text-amber-100 leading-relaxed">
            {t.achievementsSub}
          </p>
        </div>

        {/* Decorative background trophy pattern */}
        <Trophy className="w-36 h-36 absolute -right-6 -bottom-8 text-white/10 pointer-events-none" />
      </div>

      {/* Key Milestones & City Metrics */}
      <div className="bg-[var(--mnp-card-bg)] rounded-xl p-3 border border-[var(--mnp-border)] shadow-xs space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--mnp-text)]">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <span>{isHi ? 'प्रमुख विकास कार्य एक नज़र में' : 'Major Development Works at a Glance'}</span>
          </div>
          <span className="text-[10px] text-muted font-medium tabular-nums">{summary.yearSpan}</span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-center">
          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50">
            <div className="text-base font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
              {summary.totalCount}{' '}
              {isHi ? 'विकास कार्य' : summary.totalCount === 1 ? 'Work' : 'Works'}
            </div>
            <div className="text-[10px] text-emerald-800 dark:text-emerald-400 font-medium">
              {isHi ? 'कुल दर्ज परियोजनाएँ' : 'Total Listed Projects'}
            </div>
          </div>
          <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/50">
            <div className="text-base font-black text-blue-700 dark:text-blue-300 tabular-nums">
              {summary.formattedBudget}
            </div>
            <div className="text-[10px] text-blue-800 dark:text-blue-400 font-medium">
              {isHi ? 'कुल विकास बजट' : 'Total Development Budget'}
            </div>
          </div>
          <div className="p-2 rounded-lg bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800/50">
            <div className="text-base font-black text-cyan-700 dark:text-cyan-300 tabular-nums">
              {summary.completedCount} {isHi ? 'पूर्ण कार्य' : 'Completed'}
            </div>
            <div className="text-[10px] text-cyan-800 dark:text-cyan-400 font-medium tabular-nums">
              {isHi
                ? `${summary.ongoingCount} प्रगतिरत / स्वीकृत`
                : `${summary.ongoingCount} In Progress / Sanctioned`}
            </div>
          </div>
          <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50">
            <div className="text-base font-black text-amber-700 dark:text-amber-300 tabular-nums">
              {summary.wardSummaryValue}
            </div>
            <div className="text-[10px] text-amber-800 dark:text-amber-400 font-medium">
              {summary.hasCitywideWork
                ? isHi
                  ? 'वार्ड व नगर-स्तरीय कार्य'
                  : 'Wards & Citywide Works'
                : isHi
                  ? 'विकास कार्यों से आच्छादित'
                  : 'Wards Covered'}
            </div>
          </div>
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
        {filterOptions.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setSelectedCategory(opt.id)}
            className={`px-3 py-1.5 rounded-full whitespace-nowrap font-medium transition-all ${
              selectedCategory === opt.id
                ? 'bg-[var(--mnp-primary)] text-white shadow-xs font-semibold'
                : 'bg-[var(--mnp-card-bg)] text-[var(--mnp-text)] border border-[var(--mnp-border)] hover:bg-[var(--mnp-hover)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Achievement Cards List */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
        {filteredAchievements.map((item) => {
          const isExpanded = expandedId === item.id;
          const currentTab = activePhotoTab[item.id] || 'after';
          const galleryPhotos = item.photos && item.photos.length > 0 ? item.photos : [];
          const hasGallery = galleryPhotos.length > 1;
          const activeIdx = Math.min(activePhotoIndex[item.id] || 0, Math.max(0, galleryPhotos.length - 1));
          const hasBeforeAfter = !hasGallery && Boolean(item.photoBefore && item.photoAfter);
          const singlePhoto = galleryPhotos[0] || item.photo || item.photoAfter || item.photoBefore;

          return (
            <article
              key={item.id}
              className="bg-[var(--mnp-card-bg)] rounded-xl border border-[var(--mnp-border)] shadow-xs overflow-hidden transition-all"
            >
              {/* Media Section: Multi-photo Gallery, Before/After, or Single Photo */}
              {hasGallery ? (
                <div className="relative">
                  <div
                    className="h-44 w-full bg-zinc-900 overflow-hidden relative cursor-pointer group"
                    onClick={() => {
                      const img = galleryPhotos[activeIdx];
                      if (img) setPreviewImage({ url: img, title: isHi ? item.titleHi : item.titleEn });
                    }}
                  >
                    <img
                      src={galleryPhotos[activeIdx]}
                      alt={isHi ? item.titleHi : item.titleEn}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold backdrop-blur-xs">
                      {activeIdx + 1} / {galleryPhotos.length}
                    </span>
                    <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full backdrop-blur-xs">
                      <Eye className="w-3 h-3" />
                      <span>{isHi ? 'बड़ा देखें' : 'Zoom'}</span>
                    </div>
                  </div>
                  <div className="flex gap-1.5 p-2 bg-[var(--mnp-surface-muted)] border-b border-[var(--mnp-border)] overflow-x-auto">
                    {galleryPhotos.map((imgUrl, idx) => (
                      <button
                        key={`${item.id}-thumb-${idx}`}
                        type="button"
                        onClick={() => setActivePhotoIndex((prev) => ({ ...prev, [item.id]: idx }))}
                        className={`w-11 h-11 rounded-md overflow-hidden shrink-0 border-2 transition-all ${
                          idx === activeIdx
                            ? 'border-[var(--mnp-primary)] ring-1 ring-[var(--mnp-primary)]'
                            : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : hasBeforeAfter ? (() => {
                const tabs = getProjectPhotoTabs(item.id, isHi);
                return (
                  <div className="relative">
                    {/* Photo Tab Selector */}
                    <div className="absolute top-2 left-2 z-10 flex gap-1 bg-black/75 backdrop-blur-md p-1 rounded-lg border border-white/20">
                      <button
                        type="button"
                        onClick={() => togglePhotoTab(item.id, 'before')}
                        className={`px-2 py-0.5 text-[10.5px] font-bold rounded transition-colors ${
                          currentTab === 'before'
                            ? 'bg-[var(--mnp-primary)] text-white shadow-xs'
                            : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        {tabs.tab1}
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePhotoTab(item.id, 'after')}
                        className={`px-2 py-0.5 text-[10.5px] font-bold rounded transition-colors ${
                          currentTab === 'after'
                            ? 'bg-[var(--mnp-primary)] text-white shadow-xs'
                            : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        {tabs.tab2}
                      </button>
                    </div>

                    {/* Photo Display */}
                    <div
                      className="h-44 w-full bg-zinc-900 overflow-hidden relative cursor-pointer group"
                      onClick={() => {
                        const img = currentTab === 'before' ? item.photoBefore : item.photoAfter;
                        if (img) setPreviewImage({ url: img, title: isHi ? item.titleHi : item.titleEn });
                      }}
                    >
                      <img
                        src={currentTab === 'before' ? item.photoBefore : item.photoAfter}
                        alt={isHi ? item.titleHi : item.titleEn}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />

                      <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full backdrop-blur-xs">
                        <Eye className="w-3 h-3" />
                        <span>{isHi ? 'बड़ा देखें' : 'Zoom'}</span>
                      </div>

                      <div className="absolute bottom-2 left-2 text-white text-[11px] font-semibold flex items-center gap-1">
                        <span className="bg-black/75 px-2 py-0.5 rounded text-[10px] flex items-center gap-1 backdrop-blur-xs">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          <span>{currentTab === 'before' ? tabs.tab1 : tabs.tab2}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })() : singlePhoto ? (
                <div
                  className="h-44 w-full bg-zinc-900 overflow-hidden relative cursor-pointer group"
                  onClick={() => {
                    if (singlePhoto) setPreviewImage({ url: singlePhoto, title: isHi ? item.titleHi : item.titleEn });
                  }}
                >
                  <img
                    src={singlePhoto}
                    alt={isHi ? item.titleHi : item.titleEn}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full backdrop-blur-xs">
                    <Eye className="w-3 h-3" />
                    <span>{isHi ? 'बड़ा देखें' : 'Zoom'}</span>
                  </div>
                </div>
              ) : null}

              {/* Card Body */}
              <div className="p-3.5 space-y-2.5">
                {/* Badges Row */}
                <div className="flex items-center justify-between flex-wrap gap-1.5 text-[11px]">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium border ${
                    item.statusBadgeHi?.includes('पूर्ण')
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : item.statusBadgeHi?.includes('प्रगति')
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                      : item.statusBadgeHi?.includes('स्वीकृत')
                      ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                  }`}>
                    <CheckCircle2 className="w-3 h-3 text-current shrink-0" />
                    <span>{isHi ? item.statusBadgeHi : item.statusBadgeEn}</span>
                  </span>

                  <span className="px-2 py-0.5 rounded-md bg-[var(--mnp-bg)] text-muted border border-[var(--mnp-border)] font-medium">
                    {isHi ? item.categoryLabelHi : item.categoryLabelEn}
                  </span>
                </div>

                {/* Title */}
                <h2 className="text-sm font-bold text-[var(--mnp-text)] leading-snug">
                  {isHi ? item.titleHi : item.titleEn}
                </h2>

                {/* Key Metrics & Budget Bar */}
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  {item.keyMetric && (
                    <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40">
                      <div className="text-[10px] text-amber-800 dark:text-amber-400 font-medium">
                        {isHi ? item.keyMetric.labelHi : item.keyMetric.labelEn}
                      </div>
                      <div className="font-extrabold text-amber-900 dark:text-amber-200 text-sm">
                        {item.keyMetric.value}
                      </div>
                    </div>
                  )}

                  {item.budget && (
                    <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40">
                      <div className="text-[10px] text-emerald-800 dark:text-emerald-400 font-medium flex items-center gap-0.5">
                        <IndianRupee className="w-2.5 h-2.5" />
                        <span>{isHi ? 'परियोजना लागत' : 'Project Budget'}</span>
                      </div>
                      <div className="font-extrabold text-emerald-900 dark:text-emerald-200 text-sm">
                        {item.budget}
                      </div>
                    </div>
                  )}
                </div>

                {/* Metadata Row */}
                <div className="flex items-center justify-between text-[11px] text-muted pt-0.5">
                  <div className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[var(--mnp-primary)]" />
                    <span>{isHi ? item.wardNameHi : item.wardNameEn}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>{item.completionDate}</span>
                  </div>
                </div>

                {/* Description */}
                <p className="text-xs text-muted leading-relaxed pt-1 border-t border-[var(--mnp-border)]">
                  {isHi ? item.descriptionHi : item.descriptionEn}
                </p>
              </div>
            </article>
          );
        })}
      </div>

      {/* Image Preview Modal */}
      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85 flex flex-col justify-center items-center p-4 backdrop-blur-xs animate-in fade-in"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="max-w-md w-full bg-[var(--mnp-card-bg)] rounded-2xl overflow-hidden shadow-2xl border border-white/20"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 border-b border-[var(--mnp-border)] flex items-center justify-between">
              <h3 className="text-xs font-bold text-[var(--mnp-text)] line-clamp-1">
                {previewImage.title}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="text-xs px-2.5 py-1 rounded-md bg-[var(--mnp-bg)] text-muted hover:text-[var(--mnp-text)] font-semibold"
              >
                {t.close}
              </button>
            </div>
            <img
              src={previewImage.url}
              alt={previewImage.title}
              className="w-full max-h-[60vh] object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};
