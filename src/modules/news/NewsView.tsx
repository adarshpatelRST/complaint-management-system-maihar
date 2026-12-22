import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Droplets,
  ExternalLink,
  Flame,
  Info,
  Landmark,
  Megaphone,
  Newspaper,
  Radio,
  Share2,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { NewsItem } from '../../types';
import { getNewsDisplayTime } from '../../utils/format';
import { UI } from '../../theme/tokens';

type NewsCategoryFilter = 'all' | 'announcement' | 'sanitation' | 'water' | 'temple' | 'civic';

export const NewsView: React.FC = () => {
  const { language, t, showToast, news } = useApp();
  const [selectedCategory, setSelectedCategory] = useState<NewsCategoryFilter>('all');
  const [activeModalItem, setActiveModalItem] = useState<NewsItem | null>(null);
  const [activeModalPhotoIndex, setActiveModalPhotoIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const openArticleModal = (item: NewsItem) => {
    setActiveModalItem(item);
    setActiveModalPhotoIndex(0);
  };

  const isHi = language === 'hi';

  // Dynamic today string
  const todayFormatted = useMemo(() => {
    const today = new Date();
    return today.toLocaleDateString(isHi ? 'hi-IN' : 'en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, [isHi]);

  const filterOptions: { id: NewsCategoryFilter; label: string }[] = [
    { id: 'all', label: t.newsFilterAll },
    { id: 'sanitation', label: isHi ? 'स्वच्छता' : 'Sanitation' },
    { id: 'water', label: isHi ? 'जल प्रदाय' : 'Water Supply' },
    { id: 'temple', label: isHi ? 'मंदिर व दर्शन' : 'Temple & Darshan' },
    { id: 'announcement', label: isHi ? 'घोषणाएं' : 'Announcements' },
    { id: 'civic', label: isHi ? 'लोक निर्माण' : 'Civic Works' },
  ];

  const filteredNews = selectedCategory === 'all'
    ? news
    : news.filter((item) => item.category === selectedCategory);

  const breakingNews = news.find((item) => item.isBreaking);

  const handleShare = async (item: NewsItem) => {
    const title = isHi ? item.titleHi : item.titleEn;
    const summary = isHi ? item.summaryHi : item.summaryEn;
    const dept = isHi ? item.sourceDeptHi : item.sourceDeptEn;
    const shareText = `🏛️ *मैहर नगर पालिका समाचार अपडेट*\n📰 *${title}*\n\n${summary}\n\n📍 स्रोत: ${dept}\n📲 मैहर नगर पालिका सेवा ऐप`;

    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: shareText,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedId(item.id);
      showToast(
        isHi ? 'समाचार कॉपी किया गया' : 'News Copied',
        isHi ? 'व्हाट्सएप या संदेश पर साझा करें' : 'Ready to share via messaging',
        'Info'
      );
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      showToast('Share', title, 'Info');
    }
  };

  return (
    <div className="p-4 lg:p-6 max-w-7xl mx-auto w-full space-y-5">
      {/* Live Bulletin Banner */}
      <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-sky-700 rounded-2xl p-4 text-white shadow-md relative overflow-hidden">
        <div className="relative z-10 space-y-2">
          {/* Live indicator badge */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-600/90 text-white text-[11px] font-bold tracking-wide shadow-xs border border-red-400/40">
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
              <span>{t.newsTodayLive}</span>
            </span>

            <span className="text-[11px] text-sky-100 flex items-center gap-1 bg-black/20 px-2 py-0.5 rounded-md backdrop-blur-xs font-medium">
              <Calendar className="w-3 h-3 text-sky-300" />
              <span>{todayFormatted}</span>
            </span>
          </div>

          <h1 className="text-lg font-bold leading-tight">
            {t.newsTitle}
          </h1>
          <p className="text-xs text-sky-100 leading-relaxed">
            {t.newsSub}
          </p>
        </div>

        <Newspaper className="w-36 h-36 absolute -right-6 -bottom-8 text-white/10 pointer-events-none" />
      </div>

      {/* Breaking / Featured News Card */}
      {breakingNews && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => openArticleModal(breakingNews)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openArticleModal(breakingNews);
            }
          }}
          className="bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 dark:border-amber-700 rounded-xl p-3.5 shadow-xs space-y-2 relative cursor-pointer hover:shadow-md transition-all text-left"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500 text-white font-bold text-[11px] tracking-wide shadow-xs">
              <Flame className="w-3.5 h-3.5 fill-current" />
              <span>{t.newsBreakingBadge}</span>
            </span>

            <span className="text-[11px] font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              <span>{getNewsDisplayTime(breakingNews, language)}</span>
            </span>
          </div>

          <h2 className="text-sm font-bold text-amber-950 dark:text-amber-100 leading-snug">
            {isHi ? breakingNews.titleHi : breakingNews.titleEn}
          </h2>

          <p className="text-xs text-amber-900/80 dark:text-amber-200/90 leading-relaxed line-clamp-2">
            {isHi ? breakingNews.summaryHi : breakingNews.summaryEn}
          </p>

          <div className="flex items-center justify-between pt-1 border-t border-amber-200 dark:border-amber-800/60 text-[11px]">
            <span className="text-amber-800 dark:text-amber-400 font-medium">
              {isHi ? breakingNews.sourceDeptHi : breakingNews.sourceDeptEn}
            </span>
            <span className="text-amber-700 dark:text-amber-300 font-bold flex items-center gap-0.5">
              <span>{isHi ? 'विस्तार से पढ़ें' : 'Read details'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      )}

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

      {/* News List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredNews.map((item) => (
          <article
            key={item.id}
            className="bg-[var(--mnp-card-bg)] rounded-xl border border-[var(--mnp-border)] shadow-xs overflow-hidden hover:border-[var(--mnp-primary)]/40 transition-all flex flex-col"
          >
            {/* Optional Banner Photo */}
            {(item.photos?.[0] || item.photo) && (
              <div
                className="h-36 w-full bg-zinc-900 overflow-hidden relative cursor-pointer"
                onClick={() => openArticleModal(item)}
              >
                <img
                  src={item.photos?.[0] || item.photo}
                  alt={isHi ? item.titleHi : item.titleEn}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                <div className="absolute bottom-2 left-2 text-white text-[10px] font-semibold bg-black/60 px-2 py-0.5 rounded-full backdrop-blur-xs">
                  {isHi ? item.categoryLabelHi : item.categoryLabelEn}
                </div>
                {item.photos && item.photos.length > 1 && (
                  <div className="absolute bottom-2 right-2 text-white text-[10px] font-bold bg-black/70 px-2 py-0.5 rounded-full backdrop-blur-xs">
                    +{item.photos.length - 1} {isHi ? 'तस्वीरें' : 'more'}
                  </div>
                )}
              </div>
            )}

            <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
              <div className="space-y-1.5">
                {/* Meta Row: Dept & Time */}
                <div className="flex items-center justify-between text-[11px] text-muted flex-wrap gap-1">
                  <span className="font-semibold text-[var(--mnp-primary)] px-2 py-0.5 rounded-md bg-[var(--mnp-primary)]/10">
                    {isHi ? item.categoryLabelHi : item.categoryLabelEn}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>{getNewsDisplayTime(item, language)}</span>
                  </span>
                </div>

                {/* Headline */}
                <h3
                  onClick={() => openArticleModal(item)}
                  className="text-sm font-bold text-[var(--mnp-text)] leading-snug cursor-pointer hover:text-[var(--mnp-primary)]"
                >
                  {isHi ? item.titleHi : item.titleEn}
                </h3>

                {/* Summary */}
                <p className="text-xs text-muted leading-relaxed line-clamp-2">
                  {isHi ? item.summaryHi : item.summaryEn}
                </p>
              </div>

              {/* Action Buttons: Read Full & Share */}
              <div className="flex items-center justify-between pt-2 border-t border-[var(--mnp-border)] text-xs">
                <span className="text-[11px] text-muted truncate max-w-[180px]">
                  {isHi ? item.sourceDeptHi : item.sourceDeptEn}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleShare(item)}
                    className="p-1.5 rounded-lg border border-[var(--mnp-border)] text-muted hover:text-[var(--mnp-text)] hover:bg-[var(--mnp-hover)] transition-colors"
                    title={isHi ? 'साझा करें' : 'Share'}
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openArticleModal(item)}
                    className="px-2.5 py-1 rounded-lg bg-[var(--mnp-primary)] text-white font-semibold text-[11px] hover:opacity-90 transition-opacity flex items-center gap-1 shadow-xs"
                  >
                    <span>{isHi ? 'पूरा पढ़ें' : 'Read'}</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Full News Article Modal */}
      {activeModalItem && (() => {
        const modalPhotos = Array.from(
          new Set(
            [...(activeModalItem.photos || []), activeModalItem.photo].filter(
              (u): u is string => Boolean(u && u.trim())
            )
          )
        );
        const safePhotoIdx =
          modalPhotos.length > 0 ? Math.min(activeModalPhotoIndex, modalPhotos.length - 1) : 0;
        const selectedModalPhoto = modalPhotos[safePhotoIdx];

        return (
          <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 flex flex-col justify-end sm:justify-center items-center p-0 sm:p-4 backdrop-blur-xs animate-in fade-in"
          onClick={() => setActiveModalItem(null)}
        >
          <div
            className="w-full sm:max-w-lg bg-white text-[#1A2433] rounded-t-3xl sm:rounded-2xl max-h-[85vh] flex flex-col shadow-2xl border border-[#E8EEF5] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-3.5 border-b border-[#E8EEF5] flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[#2196F3] text-white">
                  <Newspaper className="w-4 h-4" />
                </span>
                <span className="text-xs font-bold text-[#1A2433]">
                  {isHi ? activeModalItem.categoryLabelHi : activeModalItem.categoryLabelEn}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModalItem(null)}
                className="p-1 rounded-full text-[#6C7D93] hover:text-[#1A2433] hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content Scroll */}
            <div className="p-4 overflow-y-auto space-y-3.5 bg-white">
                {selectedModalPhoto && (
                  <div className="space-y-2.5">
                    <div
                      role={modalPhotos.length > 1 ? 'button' : undefined}
                      tabIndex={modalPhotos.length > 1 ? 0 : undefined}
                      onClick={() => {
                        if (modalPhotos.length > 1) {
                          setActiveModalPhotoIndex((prev) => (prev + 1) % modalPhotos.length);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (modalPhotos.length > 1 && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          setActiveModalPhotoIndex((prev) => (prev + 1) % modalPhotos.length);
                        }
                      }}
                      className={`w-full rounded-xl overflow-hidden bg-slate-50 border border-[#E8EEF5] shadow-xs relative flex items-center justify-center ${
                        modalPhotos.length > 1 ? 'cursor-pointer' : ''
                      }`}
                    >
                      <img
                        src={selectedModalPhoto}
                        alt={isHi ? activeModalItem.titleHi : activeModalItem.titleEn}
                        className="w-full max-h-72 min-h-[13rem] object-contain"
                      />
                      {modalPhotos.length > 1 && (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold backdrop-blur-xs tabular-nums">
                          {safePhotoIdx + 1} / {modalPhotos.length}
                        </span>
                      )}
                    </div>
                    {modalPhotos.length > 1 && (
                      <div className="grid grid-cols-3 gap-2">
                        {modalPhotos.map((imgUrl, idx) => {
                          const isSelected = idx === safePhotoIdx;
                          return (
                            <button
                              key={`news-modal-img-${idx}`}
                              type="button"
                              onClick={() => setActiveModalPhotoIndex(idx)}
                              aria-label={isHi ? `तस्वीर ${idx + 1} देखें` : `View image ${idx + 1}`}
                              className={`h-20 rounded-lg overflow-hidden bg-slate-100 border-2 transition-all cursor-pointer ${
                                isSelected
                                  ? 'border-[#2196F3] ring-2 ring-[#2196F3]/40 opacity-100 shadow-xs'
                                  : 'border-[#E8EEF5] opacity-75 hover:opacity-100 hover:border-[#2196F3]/60'
                              }`}
                            >
                              <img
                                src={imgUrl}
                                alt={`${isHi ? activeModalItem.titleHi : activeModalItem.titleEn} ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#6C7D93]">
                  <span className="font-semibold text-emerald-600 flex items-center gap-1">
                    <Radio className="w-3.5 h-3.5 text-red-500 animate-pulse" />
                    <span>{getNewsDisplayTime(activeModalItem, language)}</span>
                  </span>
                  <span>{todayFormatted}</span>
                </div>

                <h2 className="text-base font-bold text-[#1A2433] leading-snug">
                  {isHi ? activeModalItem.titleHi : activeModalItem.titleEn}
                </h2>
              </div>

              {/* Highlight summary box */}
              <div className="p-3 rounded-xl bg-[#E8F4FE] border border-[#D1DFEE] text-xs text-[#1A2433] leading-relaxed font-medium">
                {isHi ? activeModalItem.summaryHi : activeModalItem.summaryEn}
              </div>

              {/* Full body */}
              <div className="text-xs text-[#4B5B70] leading-relaxed space-y-2 whitespace-pre-line">
                {isHi ? activeModalItem.contentHi : activeModalItem.contentEn}
              </div>

              {/* Official source department signoff */}
              <div className="pt-3 border-t border-[#E8EEF5] text-xs text-[#6C7D93] flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-wide font-semibold">
                    {isHi ? 'जारीकर्ता विभाग' : 'Issuing Department'}
                  </div>
                  <div className="font-bold text-[#1A2433] text-[11px]">
                    {isHi ? activeModalItem.sourceDeptHi : activeModalItem.sourceDeptEn}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleShare(activeModalItem)}
                  className="px-3 py-1.5 rounded-lg bg-slate-50 border border-[#D1DFEE] text-[#1A2433] font-semibold text-xs flex items-center gap-1.5 hover:bg-slate-100"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{isHi ? 'शेयर करें' : 'Share'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
};
