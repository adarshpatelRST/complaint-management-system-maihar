import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { APP_FLAVOR, resolveInitialAppMode } from '../config/appFlavor';
import { apiClient, getTokens, isLiveApiEnabled } from '../services/apiClient';
import { isNativeApp } from '../utils/nativeBridge';
import { buildComplaintActivityEntry } from '../utils/activityHistory';
import { HELPLINES, SAMPLE_PHOTOS } from '../constants';
import {
  createSeedComplaints,
  createSeedNotifications,
  DEFAULT_CITIZEN_MOBILE,
  DEFAULT_CITIZEN_NAME,
  DEFAULT_CITIZEN_WARD,
  SEED_CITIZENS,
  SEED_CONTACTS,
  SEED_EMPLOYEES,
  SEED_GARBAGE_ROUTES,
  SEED_LOST_FOUND,
  SEED_NOTICES,
  SEED_PAYMENTS,
  SEED_TAX_ACCOUNTS,
  SEED_TEMPLE_FEED,
  SEED_WARD_DIRECTORY,
  SEED_WATER_TANKER_BOOKINGS,
  SEED_JCB_BOOKINGS,
} from '../data/seedData';
import { TRANSLATIONS, Translations } from '../translations';
import {
  ActivityActorRole,
  AppMode,
  AppNotification,
  CitizenAccount,
  CitizenProfile,
  Complaint,
  ComplaintCategoryId,
  ComplaintStatus,
  Contact,
  Employee,
  HelplineItem,
  Language,
  LostAndFoundReport,
  Notice,
  OfficerRole,
  Payment,
  Route,
  TaxAccount,
  TempleLiveFeed,
  WardDirectoryEntry,
  WaterTankerBooking,
  JcbBooking,
  AchievementItem,
  NewsItem,
} from '../types';

const STORAGE_KEY = 'maihar_nagar_palika_portal_v1';
const LEGACY_STORAGE_KEY = 'maihar_nagar_palika_demo_v7';

function normalizeComplaintPhoto(url?: string): string | undefined {
  if (!url) return url;
  if (url.includes('sample_road_pothole')) return SAMPLE_PHOTOS.pothole;
  if (url.includes('sample_road_repaired')) return SAMPLE_PHOTOS.repairedRoad;
  if (url.includes('sample_garbage_point')) return SAMPLE_PHOTOS.garbage;
  if (url.includes('sample_clean_street')) return SAMPLE_PHOTOS.cleanStreet;
  return url;
}

interface PersistedState {
  language: Language;
  darkMode: boolean;
  appMode: AppMode;
  officerRole: OfficerRole | null;
  loggedInEmployeeId: string | null;
  activeStaffId: string;
  citizen: CitizenProfile;
  citizens: CitizenAccount[];
  employees: Employee[];
  complaints: Complaint[];
  taxAccounts: TaxAccount[];
  payments: Payment[];
  notices: Notice[];
  lostAndFound: LostAndFoundReport[];
  notifications: AppNotification[];
  contacts: Contact[];
  wardDirectory: WardDirectoryEntry[];
  garbageRoutes: Route[];
  templeFeed: TempleLiveFeed;
  helplines: HelplineItem[];
  waterTankerBookings: WaterTankerBooking[];
  jcbBookings: JcbBooking[];
  achievements: AchievementItem[];
  news: NewsItem[];
}

function buildInitialState(): PersistedState {
  const live = isLiveApiEnabled();
  return {
    language: 'hi',
    darkMode: false,
    appMode: resolveInitialAppMode('citizen'),
    officerRole: null,
    loggedInEmployeeId: null,
    activeStaffId: live
      ? ''
      : SEED_EMPLOYEES.find((e) => e.role === 'field_staff')?.id || SEED_EMPLOYEES[0].id,
    citizen: {
      isAuthenticated: false,
      mobile: live ? '' : DEFAULT_CITIZEN_MOBILE,
      name: live ? '' : DEFAULT_CITIZEN_NAME,
      ward: DEFAULT_CITIZEN_WARD,
    },
    citizens: live ? [] : SEED_CITIZENS,
    employees: live ? [] : SEED_EMPLOYEES,
    complaints: live ? [] : createSeedComplaints(),
    taxAccounts: live ? [] : SEED_TAX_ACCOUNTS,
    payments: live ? [] : SEED_PAYMENTS,
    notices: SEED_NOTICES,
    lostAndFound: live ? [] : SEED_LOST_FOUND,
    notifications: live ? [] : createSeedNotifications(),
    contacts: SEED_CONTACTS,
    wardDirectory: SEED_WARD_DIRECTORY,
    garbageRoutes: SEED_GARBAGE_ROUTES.map((r) => ({ ...r, status: r.status || 'on_route' })),
    templeFeed: SEED_TEMPLE_FEED,
    helplines: HELPLINES,
    waterTankerBookings: live ? [] : SEED_WATER_TANKER_BOOKINGS,
    jcbBookings: live ? [] : SEED_JCB_BOOKINGS,
    achievements: [],
    news: [],
  };
}

function getCreatedTimestamp(item: { id?: string; createdAt?: string }): number | null {
  if (item.createdAt) {
    const ms = Date.parse(item.createdAt);
    if (!Number.isNaN(ms)) return ms;
  }
  const match = item.id?.match(/^(?:NEWS|ACH|NOT|nt|emp|ct)-(\d{10,})$/);
  if (match) {
    const ms = Number(match[1]);
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

function sortByCreatedDesc<T extends { id?: string; createdAt?: string }>(items: T[]): T[] {
  return items
    .map((item, idx) => ({ item, idx, ts: getCreatedTimestamp(item) }))
    .sort((a, b) => {
      if (a.ts !== null && b.ts !== null && a.ts !== b.ts) {
        return b.ts - a.ts;
      }
      if (a.ts !== null && b.ts === null) return -1;
      if (a.ts === null && b.ts !== null) return 1;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

function stripInlineDataUri(value?: string): string | undefined {
  if (!value) return value;
  return value.startsWith('data:') && value.length > 2048 ? undefined : value;
}

function serializeStateForStorage(
  state: PersistedState,
  compact = isLiveApiEnabled()
): PersistedState {
  const loggedInEmp = state.loggedInEmployeeId
    ? state.employees.find((e) => e.id === state.loggedInEmployeeId)
    : undefined;

  if (compact) {
    return {
      ...state,
      citizens: [],
      employees: loggedInEmp ? [loggedInEmp] : [],
      complaints: [],
      taxAccounts: [],
      payments: [],
      notices: [],
      lostAndFound: [],
      notifications: [],
      waterTankerBookings: [],
      jcbBookings: [],
      achievements: [],
      news: [],
    };
  }

  return {
    ...state,
    complaints: state.complaints.map((c) => ({
      ...c,
      beforePhoto: stripInlineDataUri(c.beforePhoto),
      afterPhoto: stripInlineDataUri(c.afterPhoto),
    })),
    achievements: state.achievements.map((a) => ({
      ...a,
      photo: stripInlineDataUri(a.photo),
      photoBefore: stripInlineDataUri(a.photoBefore),
      photoAfter: stripInlineDataUri(a.photoAfter),
      photos: a.photos?.map((p) => stripInlineDataUri(p)).filter((p): p is string => Boolean(p)),
    })),
    news: state.news.map((n) => ({
      ...n,
      photo: stripInlineDataUri(n.photo),
      photos: n.photos?.map((p) => stripInlineDataUri(p)).filter((p): p is string => Boolean(p)),
    })),
  };
}

function persistStateToStorage(state: PersistedState) {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeStateForStorage(state)));
  } catch {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeStateForStorage(state, true)));
    } catch {
      // Ignore storage quota errors
    }
  }
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return buildInitialState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const fallback = buildInitialState();
    const live = isLiveApiEnabled();
    const tokens = live ? getTokens() : null;

    const citizenState = live && !tokens
      ? { ...fallback.citizen, isAuthenticated: false }
      : { ...fallback.citizen, ...(parsed.citizen || {}) };

    const officerAuthenticated = live
      ? Boolean(tokens && (tokens.userType === 'employee' || (parsed.loggedInEmployeeId && parsed.officerRole)))
      : Boolean(parsed.loggedInEmployeeId && parsed.officerRole);

    const initialMode = resolveInitialAppMode(parsed.appMode);
    const safeInitialMode: AppMode =
      initialMode === 'officer' && citizenState.isAuthenticated && APP_FLAVOR !== 'officer'
        ? 'citizen'
        : initialMode === 'citizen' && officerAuthenticated && APP_FLAVOR !== 'citizen'
          ? 'officer'
          : officerAuthenticated && APP_FLAVOR !== 'citizen' && !citizenState.isAuthenticated
            ? 'officer'
            : initialMode;
    return {
      ...fallback,
      ...parsed,
      appMode: safeInitialMode,
      citizen: citizenState,
      loggedInEmployeeId: live && !tokens ? null : (parsed.loggedInEmployeeId ?? fallback.loggedInEmployeeId),
      officerRole: live && !tokens ? null : (parsed.officerRole ?? fallback.officerRole),
      citizens:
        Array.isArray(parsed.citizens) && parsed.citizens.length > 0
          ? parsed.citizens
          : fallback.citizens,
      employees:
        Array.isArray(parsed.employees) && parsed.employees.length > 0
          ? parsed.employees
          : fallback.employees,
      complaints:
        Array.isArray(parsed.complaints) && parsed.complaints.length > 0
          ? parsed.complaints.map((c) => ({
            ...c,
            beforePhoto: normalizeComplaintPhoto(c.beforePhoto),
            afterPhoto: normalizeComplaintPhoto(c.afterPhoto),
          }))
          : fallback.complaints,
      taxAccounts:
        Array.isArray(parsed.taxAccounts) && parsed.taxAccounts.length > 0
          ? parsed.taxAccounts
          : fallback.taxAccounts,
      payments: Array.isArray(parsed.payments) ? parsed.payments : fallback.payments,
      notices:
        Array.isArray(parsed.notices) && parsed.notices.length > 0
          ? parsed.notices
          : fallback.notices,
      lostAndFound: Array.isArray(parsed.lostAndFound)
        ? parsed.lostAndFound
        : fallback.lostAndFound,
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : fallback.notifications,
      contacts:
        Array.isArray(parsed.contacts) && parsed.contacts.length > 0
          ? parsed.contacts
          : fallback.contacts,
      wardDirectory:
        Array.isArray(parsed.wardDirectory) && parsed.wardDirectory.length > 0
          ? parsed.wardDirectory
          : fallback.wardDirectory,
      garbageRoutes:
        Array.isArray(parsed.garbageRoutes) && parsed.garbageRoutes.length > 0
          ? parsed.garbageRoutes
          : fallback.garbageRoutes,
      templeFeed: parsed.templeFeed ? { ...fallback.templeFeed, ...parsed.templeFeed } : fallback.templeFeed,
      helplines:
        Array.isArray(parsed.helplines) && parsed.helplines.length > 0
          ? parsed.helplines
          : fallback.helplines,
      waterTankerBookings:
        Array.isArray(parsed.waterTankerBookings) && parsed.waterTankerBookings.length > 0
          ? parsed.waterTankerBookings
          : fallback.waterTankerBookings,
      jcbBookings:
        Array.isArray(parsed.jcbBookings) && parsed.jcbBookings.length > 0
          ? parsed.jcbBookings
          : fallback.jcbBookings,
      achievements:
        !isLiveApiEnabled() && Array.isArray(parsed.achievements)
          ? parsed.achievements
          : fallback.achievements,
      news:
        !isLiveApiEnabled() && Array.isArray(parsed.news)
          ? parsed.news
          : fallback.news,
    };
  } catch {
    return buildInitialState();
  }
}

export interface ToastMessage {
  id: string;
  title: string;
  body?: string;
  channel?: 'SMS' | 'Push' | 'Info';
}

interface AppContextValue extends PersistedState {
  t: Translations;
  toast: ToastMessage | null;
  loggedInEmployee: Employee | null;
  isRefreshing: boolean;
  refreshAppData: (options?: { silent?: boolean }) => Promise<boolean>;
  dismissToast: () => void;
  showToast: (title: string, body?: string, channel?: 'SMS' | 'Push' | 'Info') => void;
  setLanguage: (lang: Language) => void;
  toggleDarkMode: () => void;
  setAppMode: (mode: AppMode) => void;
  setOfficerRole: (role: OfficerRole | null) => void;
  setActiveStaffId: (staffId: string) => void;

  // Citizen Auth
  findCitizenByMobile: (mobile: string) => CitizenAccount | undefined;
  findDeletedCitizenByMobile: (mobile: string) => CitizenAccount | undefined;
  loginCitizen: (
    mobile: string,
    pin?: string,
    syncedCitizen?: { name: string; ward: number }
  ) => { ok: boolean; error?: string; deletedAccount?: boolean };
  registerCitizen: (mobile: string, name: string, ward: number, pin?: string) => void;
  recoverCitizen: (
    mobile: string,
    pin?: string,
    syncedCitizen?: { name: string; ward: number }
  ) => { ok: boolean; error?: string };
  completeOnboarding: (mobile: string, name: string, ward: number, pin?: string) => void;
  signOutCitizen: () => void;
  deleteCitizenAccount: () => Promise<void>;
  updateCitizenWard: (ward: number) => void;

  // Bookings (Water Tanker & JCB)
  bookWaterTanker: (
    booking: Omit<WaterTankerBooking, 'id' | 'bookedAt' | 'status'>
  ) => WaterTankerBooking;
  bookJcb: (
    booking: Omit<JcbBooking, 'id' | 'bookedAt' | 'status'>
  ) => JcbBooking;

  // Employee Auth
  loginEmployee: (
    identifier: string,
    pin: string
  ) => { ok: boolean; error?: string; employee?: Employee };
  setAuthenticatedEmployee: (employee: Employee) => void;
  logoutEmployee: () => void;

  // Complaints
  createComplaint: (input: {
    category: ComplaintCategoryId;
    ward: number;
    landmark: string;
    lat?: number;
    lng?: number;
    description?: string;
    beforePhoto?: string;
  }) => Promise<Complaint>;
  assignComplaint: (complaintId: string, staffId: string, note?: string, assignedBy?: string) => void;
  addOfficerDirective: (complaintId: string, note: string, byLabel: string) => void;
  startComplaintWork: (complaintId: string, staffName: string) => void;
  resolveComplaint: (complaintId: string, afterPhoto: string, remark: string, staffName: string) => void;
  rateComplaint: (complaintId: string, rating: number, comment?: string) => void;
  reopenComplaint: (complaintId: string, reason: string) => void;

  // Bills & Temple
  payTaxBill: (
    propertyId: string,
    taxType: 'property' | 'water',
    method: 'UPI' | 'Card'
  ) => Payment | null;
  addLostAndFound: (report: Omit<LostAndFoundReport, 'id' | 'createdAt'>) => void;

  // Admin Management & Real-Time Feeds
  addEmployee: (emp: Omit<Employee, 'id'>) => void;
  updateEmployee: (id: string, patch: Partial<Employee>) => void;
  deleteEmployee: (id: string) => void;
  addNotice: (notice: Omit<Notice, 'id'>, broadcastPush?: boolean) => void;
  updateNotice: (id: string, patch: Partial<Notice>) => void;
  deleteNotice: (id: string) => void;
  updateTempleFeed: (patch: Partial<TempleLiveFeed>) => void;
  updateGarbageRoute: (id: string, patch: Partial<Route>) => void;
  addContact: (contact: Omit<Contact, 'id'>) => void;
  updateContact: (id: string, patch: Partial<Contact>) => void;
  deleteContact: (id: string) => void;
  updateWardDirectoryEntry: (ward: number, patch: Partial<WardDirectoryEntry>) => void;
  updateHelpline: (id: string, patch: Partial<HelplineItem>) => void;

  // Municipal Works (Achievements) & News Management
  addAchievement: (item: Omit<AchievementItem, 'id'>) => void;
  updateAchievement: (id: string, patch: Partial<AchievementItem>) => void;
  deleteAchievement: (id: string) => void;
  addNews: (item: Omit<NewsItem, 'id'>) => void;
  updateNews: (id: string, patch: Partial<NewsItem>) => void;
  deleteNews: (id: string) => void;

  // Notifications & Reset
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;
  const refreshInFlightRef = useRef<Promise<boolean> | null>(null);
  const lastAutoRefreshAtRef = useRef<number>(0);

  useEffect(() => {
    persistStateToStorage(state);
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = state.language;
  }, [state.darkMode, state.language]);

  const syncPublicFeeds = async (): Promise<boolean> => {
    if (!isLiveApiEnabled()) return true;
    const [bootRes, worksRes, newsRes] = await Promise.allSettled([
      apiClient.getPublicBootstrap(),
      apiClient.getMunicipalWorks(),
      apiClient.getCityNews(),
    ]);

    const boot = bootRes.status === 'fulfilled' ? bootRes.value : null;
    const works = worksRes.status === 'fulfilled' ? worksRes.value : null;
    const news = newsRes.status === 'fulfilled' ? newsRes.value : null;

    if (boot || works || news) {
      setState((prev) => ({
        ...prev,
        notices: Array.isArray(boot?.notices)
          ? sortByCreatedDesc(boot.notices)
          : prev.notices,
        templeFeed: boot?.templeFeed ? boot.templeFeed : prev.templeFeed,
        achievements: Array.isArray(works?.works) ? works.works : prev.achievements,
        news: Array.isArray(news?.news) ? sortByCreatedDesc(news.news) : prev.news,
      }));
    }

    return Boolean(boot || works || news);
  };

  const syncLiveCitizenData = async (): Promise<boolean> => {
    if (!isLiveApiEnabled() || !getTokens()) return true;
    try {
      const [profileRes, compRes, tankerRes, jcbRes, notifRes] = await Promise.allSettled([
        apiClient.getMyCitizenProfile(),
        apiClient.getMyComplaints(),
        apiClient.getMyTankerBookings(),
        apiClient.getMyJcbBookings(),
        apiClient.getMyNotifications(),
      ]);
      const profile = profileRes.status === 'fulfilled' ? profileRes.value : null;
      const comp = compRes.status === 'fulfilled' ? compRes.value : null;
      const tanker = tankerRes.status === 'fulfilled' ? tankerRes.value : null;
      const jcb = jcbRes.status === 'fulfilled' ? jcbRes.value : null;
      const notif = notifRes.status === 'fulfilled' ? notifRes.value : null;
      const stillHasToken = Boolean(getTokens());

      if (profile || comp || tanker || jcb || notif || !stillHasToken) {
        setState((prev) => ({
          ...prev,
          citizen: profile?.citizen
            ? {
                isAuthenticated: true,
                mobile: profile.citizen.mobile,
                name: profile.citizen.name,
                ward: profile.citizen.ward,
              }
            : !stillHasToken
              ? {
                  isAuthenticated: false,
                  mobile: '',
                  name: '',
                  ward: DEFAULT_CITIZEN_WARD,
                }
              : prev.citizen,
          complaints: Array.isArray(comp?.complaints) ? comp.complaints : prev.complaints,
          waterTankerBookings: Array.isArray(tanker?.bookings)
            ? tanker.bookings
            : prev.waterTankerBookings,
          jcbBookings: Array.isArray(jcb?.bookings) ? jcb.bookings : prev.jcbBookings,
          notifications: Array.isArray(notif?.notifications)
            ? notif.notifications
            : prev.notifications,
        }));
      }

      return Boolean(profile || comp);
    } catch {
      // Keep current state when offline or token expired
      return false;
    }
  };

  const syncLiveOfficerData = async (): Promise<boolean> => {
    if (!isLiveApiEnabled() || !getTokens()) return true;
    try {
      const currentRole = stateRef.current.officerRole;
      const fetchEmployees = currentRole !== 'field_staff';
      const fetchBookings =
        !currentRole || currentRole === 'admin' || currentRole === 'dept_officer';

      const [meRes, compRes, empRes, tankerRes, jcbRes, notifRes] = await Promise.allSettled([
        apiClient.getMyOfficerProfile(),
        apiClient.getScopedOfficerComplaints(),
        fetchEmployees ? apiClient.getAdminEmployees() : Promise.resolve(null),
        fetchBookings ? apiClient.getAdminTankerBookings() : Promise.resolve(null),
        fetchBookings ? apiClient.getAdminJcbBookings() : Promise.resolve(null),
        apiClient.getOfficerNotifications(),
      ]);

      const me = meRes.status === 'fulfilled' ? meRes.value : null;
      const comp = compRes.status === 'fulfilled' ? compRes.value : null;
      const emp = empRes.status === 'fulfilled' ? empRes.value : null;
      const tanker = tankerRes.status === 'fulfilled' ? tankerRes.value : null;
      const jcb = jcbRes.status === 'fulfilled' ? jcbRes.value : null;
      const notif = notifRes.status === 'fulfilled' ? notifRes.value : null;
      const stillHasToken = Boolean(getTokens());

      if (me || comp || emp || tanker || jcb || notif || !stillHasToken) {
        setState((prev: any) => {
          if (!stillHasToken) {
            return {
              ...prev,
              loggedInEmployeeId: null,
              officerRole: null,
            };
          }
          const restoredEmp = me?.employee;
          let nextEmployees = Array.isArray(emp?.employees)
            ? sortByCreatedDesc(emp.employees)
            : prev.employees;
          if (restoredEmp) {
            const exists = nextEmployees.some(
              (e: Employee) => e.id === restoredEmp.id || e.empCode === restoredEmp.empCode
            );
            nextEmployees = exists
              ? nextEmployees.map((e: Employee) =>
                  e.id === restoredEmp.id || e.empCode === restoredEmp.empCode
                    ? { ...e, ...restoredEmp }
                    : e
                )
              : [restoredEmp, ...nextEmployees];
          }
          return {
            ...prev,
            ...(restoredEmp
              ? {
                  appMode: APP_FLAVOR === 'citizen' ? prev.appMode : ('officer' as AppMode),
                  loggedInEmployeeId: restoredEmp.id,
                  officerRole: restoredEmp.role,
                }
              : {}),
            complaints: Array.isArray(comp?.complaints)
              ? sortByCreatedDesc(comp.complaints)
              : prev.complaints,
            employees: nextEmployees,
            waterTankerBookings: Array.isArray(tanker?.bookings)
              ? tanker.bookings
              : prev.waterTankerBookings,
            jcbBookings: Array.isArray(jcb?.bookings) ? jcb.bookings : prev.jcbBookings,
            notifications: Array.isArray(notif?.notifications)
              ? notif.notifications
              : prev.notifications,
          };
        });
      }

      return Boolean(me || comp);
    } catch {
      // Keep current state on network failure
      return false;
    }
  };

  const refreshAppData = (options?: { silent?: boolean }): Promise<boolean> => {
    if (!isLiveApiEnabled()) {
      return Promise.resolve(true);
    }
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const silent = Boolean(options?.silent);
    setIsRefreshing(true);

    const run = (async () => {
      try {
        lastAutoRefreshAtRef.current = Date.now();
        const tokens = getTokens();
        const current = stateRef.current;
        const isEmployeeSession = Boolean(
          tokens &&
            (tokens.userType === 'employee' ||
              (!tokens.userType &&
                (Boolean(current.loggedInEmployeeId) || current.appMode === 'officer')))
        );
        const isCitizenSession = Boolean(
          tokens &&
            !isEmployeeSession &&
            (tokens.userType === 'citizen' ||
              (!tokens.userType && current.citizen.isAuthenticated))
        );

        const tasks: Promise<boolean>[] = [syncPublicFeeds()];
        if (isEmployeeSession) {
          tasks.push(syncLiveOfficerData());
        } else if (isCitizenSession) {
          tasks.push(syncLiveCitizenData());
        }

        const results = await Promise.all(tasks);
        const allOk = results.every(Boolean);
        if (!allOk && !silent) {
          const lang = stateRef.current.language;
          showToast(
            lang === 'hi' ? 'रिफ्रेश नहीं हो सका' : 'Refresh Incomplete',
            lang === 'hi'
              ? 'नेटवर्क त्रुटि। पहले से सहेजा गया डेटा दिखाया जा रहा है।'
              : 'Unable to fetch latest data. Showing previously loaded records.',
            'Info'
          );
        }
        return allOk;
      } finally {
        refreshInFlightRef.current = null;
        setIsRefreshing(false);
      }
    })();

    refreshInFlightRef.current = run;
    return run;
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const path = window.location.pathname.toLowerCase();
    const portalParam = new URLSearchParams(window.location.search).get('portal')?.toLowerCase();
    if (
      state.citizen.isAuthenticated &&
      APP_FLAVOR !== 'officer' &&
      (portalParam === 'officer' || path.endsWith('/officer') || path.includes('/officer/'))
    ) {
      showToast(
        state.language === 'hi' ? 'लॉगआउट आवश्यक' : 'Logout Required',
        'Please logout from the Citizen App before switching to the Officer App.',
        'Info'
      );
    } else if (
      state.loggedInEmployeeId &&
      state.officerRole &&
      APP_FLAVOR !== 'citizen' &&
      portalParam === 'citizen'
    ) {
      showToast(
        state.language === 'hi' ? 'लॉगआउट आवश्यक' : 'Logout Required',
        'Please logout from the Officer App before switching to the Citizen App.',
        'Info'
      );
    }
  }, []);

  useEffect(() => {
    if (!isLiveApiEnabled()) return;
    void refreshAppData({ silent: true });

    const maybeAutoRefresh = () => {
      if (Date.now() - lastAutoRefreshAtRef.current < 4000) return;
      void refreshAppData({ silent: true });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        maybeAutoRefresh();
      }
    };

    window.addEventListener('focus', maybeAutoRefresh);
    document.addEventListener('visibilitychange', handleVisibility);

    let appStateHandle: { remove: () => Promise<void> } | null = null;
    let disposed = false;
    if (isNativeApp()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          maybeAutoRefresh();
        }
      }).then((h) => {
        if (disposed) {
          void h.remove();
        } else {
          appStateHandle = h;
        }
      });
    }

    return () => {
      disposed = true;
      window.removeEventListener('focus', maybeAutoRefresh);
      document.removeEventListener('visibilitychange', handleVisibility);
      void appStateHandle?.remove();
    };
  }, []);

  const showToast = (title: string, body?: string, channel: 'SMS' | 'Push' | 'Info' = 'Info') => {
    const id = `toast-${Date.now()}`;
    setToast({ id, title, body, channel });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const pushNotification = (
    titleHi: string,
    titleEn: string,
    bodyHi: string,
    bodyEn: string,
    channel: 'SMS' | 'Push' | 'Info',
    complaintId?: string,
    targetMobile?: string,
    targetEmployeeId?: string
  ) => {
    const notif: AppNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      titleHi,
      titleEn,
      bodyHi,
      bodyEn,
      time: new Date().toISOString(),
      read: false,
      channel,
      complaintId,
      targetMobile,
      targetEmployeeId,
    };
    setState((prev) => ({
      ...prev,
      notifications: [notif, ...prev.notifications],
    }));
    showToast(
      state.language === 'hi' ? titleHi : titleEn,
      state.language === 'hi' ? bodyHi : bodyEn,
      channel
    );
  };

  /**
   * Common stakeholder notification dispatcher for local/offline synchronization
   * across Citizen, CMO, Admin, Mayor, matching Department Supervisor, and assigned
   * Field Staff — strictly excluding the actor performing the action.
   */
  const dispatchStakeholderNotifications = (input: {
    complaintId?: string;
    citizenMobile?: string;
    categoryId: string;
    assignedTo?: string;
    extraEmployeeId?: string;
    actorType: 'citizen' | 'employee';
    actorMobile?: string;
    actorEmployeeId?: string;
    titleHi: string;
    titleEn: string;
    bodyHi: string;
    bodyEn: string;
    channel?: 'SMS' | 'Push' | 'Info';
  }) => {
    const now = new Date().toISOString();
    const channel = input.channel || 'Push';
    const created: AppNotification[] = [];

    if (
      input.citizenMobile &&
      !(input.actorType === 'citizen' && input.actorMobile === input.citizenMobile)
    ) {
      created.push({
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        titleHi: input.titleHi,
        titleEn: input.titleEn,
        bodyHi: input.bodyHi,
        bodyEn: input.bodyEn,
        time: now,
        read: false,
        channel,
        complaintId: input.complaintId,
        targetMobile: input.citizenMobile,
      });
    }

    const notifiedEmployeeIds = new Set<string>();
    for (const emp of stateRef.current.employees) {
      if (!emp.active) continue;
      if (input.actorType === 'employee' && input.actorEmployeeId === emp.id) continue;
      const isLeadershipOrAdmin = emp.role === 'cmo' || emp.role === 'mayor' || emp.role === 'admin';
      const isMatchingSupervisor =
        emp.role === 'dept_officer' &&
        (emp.department === 'all' ||
          emp.department === input.categoryId ||
          (emp.department === 'water' && input.categoryId === 'handpump'));
      const isAssignedStaff = Boolean(input.assignedTo && emp.id === input.assignedTo);
      const isPreviousStaff = Boolean(input.extraEmployeeId && emp.id === input.extraEmployeeId);
      if (isLeadershipOrAdmin || isMatchingSupervisor || isAssignedStaff || isPreviousStaff) {
        if (!notifiedEmployeeIds.has(emp.id)) {
          notifiedEmployeeIds.add(emp.id);
          created.push({
            id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            titleHi: input.titleHi,
            titleEn: input.titleEn,
            bodyHi: input.bodyHi,
            bodyEn: input.bodyEn,
            time: now,
            read: false,
            channel,
            complaintId: input.complaintId,
            targetEmployeeId: emp.id,
          });
        }
      }
    }

    if (created.length > 0) {
      setState((prev) => ({
        ...prev,
        notifications: [...created, ...prev.notifications],
      }));
    }
  };

  const setLanguage = (language: Language) => {
    setState((prev) => ({ ...prev, language }));
  };

  const toggleDarkMode = () => {
    setState((prev) => ({ ...prev, darkMode: !prev.darkMode }));
  };

  const setAppMode = (appMode: AppMode) => {
    if (APP_FLAVOR === 'citizen' && appMode !== 'citizen') return;
    if (APP_FLAVOR === 'officer' && appMode !== 'officer') return;
    if (appMode === 'officer' && state.citizen.isAuthenticated) {
      showToast(
        state.language === 'hi' ? 'लॉगआउट आवश्यक' : 'Logout Required',
        'Please logout from the Citizen App before switching to the Officer App.',
        'Info'
      );
      return;
    }
    if (appMode === 'citizen' && state.loggedInEmployeeId && state.officerRole) {
      showToast(
        state.language === 'hi' ? 'लॉगआउट आवश्यक' : 'Logout Required',
        'Please logout from the Officer App before switching to the Citizen App.',
        'Info'
      );
      return;
    }
    setState((prev) => {
      if (appMode === 'officer' && prev.citizen.isAuthenticated) {
        return prev;
      }
      if (appMode === 'citizen' && prev.loggedInEmployeeId && prev.officerRole) {
        return prev;
      }
      return { ...prev, appMode };
    });
    if (isLiveApiEnabled()) {
      void refreshAppData({ silent: true });
    }
  };

  const setOfficerRole = (officerRole: OfficerRole | null) => {
    setState((prev) => ({ ...prev, officerRole }));
  };

  const setActiveStaffId = (activeStaffId: string) => {
    setState((prev) => ({ ...prev, activeStaffId }));
  };

  const findCitizenByMobile = (mobile: string) => {
    const cleaned = mobile.replace(/\D/g, '');
    return state.citizens.find((c) => c.mobile === cleaned && !c.deletedAt);
  };

  const findDeletedCitizenByMobile = (mobile: string) => {
    const cleaned = mobile.replace(/\D/g, '');
    return state.citizens.find((c) => c.mobile === cleaned && Boolean(c.deletedAt));
  };

  const loginCitizen = (
    mobile: string,
    pin?: string,
    syncedCitizen?: { name: string; ward: number }
  ): { ok: boolean; error?: string; deletedAccount?: boolean } => {
    const cleaned = mobile.replace(/\D/g, '');
    if (syncedCitizen) {
      const cleanName = syncedCitizen.name.trim() || DEFAULT_CITIZEN_NAME;
      setState((prev) => {
        const exists = prev.citizens.some((c) => c.mobile === cleaned);
        const nextCitizens = exists
          ? prev.citizens.map((c) =>
            c.mobile === cleaned
              ? {
                  ...c,
                  name: cleanName,
                  ward: syncedCitizen.ward,
                  deletedAt: undefined,
                  ...(pin ? { pin } : {}),
                }
              : c
          )
          : [
            ...prev.citizens,
            {
              mobile: cleaned,
              name: cleanName,
              ward: syncedCitizen.ward,
              ...(pin ? { pin } : {}),
              registeredAt: new Date().toISOString(),
            },
          ];
        return {
          ...prev,
          citizens: nextCitizens,
          citizen: {
            isAuthenticated: true,
            mobile: cleaned,
            name: cleanName,
            ward: syncedCitizen.ward,
          },
        };
      });
      pushNotification(
        'लॉगिन सफल',
        'Login verified',
        `मैहर नगर पालिका सेवा में स्वागत है, ${cleanName}।`,
        `Welcome back to Maihar Nagar Palika Seva, ${cleanName}.`,
        'SMS',
        undefined,
        cleaned
      );
      if (isLiveApiEnabled() && getTokens()) {
        void syncLiveCitizenData();
      }
      return { ok: true };
    }

    const found = state.citizens.find((c) => c.mobile === cleaned && !c.deletedAt);
    if (!found) {
      const deleted = state.citizens.find((c) => c.mobile === cleaned && Boolean(c.deletedAt));
      if (deleted) {
        return {
          ok: false,
          deletedAccount: true,
          error: TRANSLATIONS[state.language].accountDeletedNoticeTitle,
        };
      }
      return { ok: false, error: TRANSLATIONS[state.language].errCitizenNotFound };
    }
    if (found.pin && found.pin !== (pin || '').trim()) {
      return {
        ok: false,
        error:
          state.language === 'hi'
            ? 'गलत पिन। कृपया पुनः जांच कर प्रयास करें।'
            : 'Incorrect PIN. Please check and try again.',
      };
    }
    setState((prev) => ({
      ...prev,
      citizen: {
        isAuthenticated: true,
        mobile: found.mobile,
        name: found.name,
        ward: found.ward,
      },
    }));
    pushNotification(
      'लॉगिन सफल',
      'Login verified',
      `मैहर नगर पालिका सेवा में स्वागत है, ${found.name}।`,
      `Welcome back to Maihar Nagar Palika Seva, ${found.name}.`,
      'SMS',
      undefined,
      found.mobile
    );
    if (isLiveApiEnabled() && getTokens()) {
      void syncLiveCitizenData();
    }
    return { ok: true };
  };

  const registerCitizen = (mobile: string, name: string, ward: number, pin?: string) => {
    const cleaned = mobile.replace(/\D/g, '');
    const cleanName = name.trim() || DEFAULT_CITIZEN_NAME;
    setState((prev) => {
      const exists = prev.citizens.some((c) => c.mobile === cleaned);
      const nextCitizens = exists
        ? prev.citizens.map((c) =>
          c.mobile === cleaned
            ? {
                ...c,
                name: cleanName,
                ward,
                registeredAt: new Date().toISOString(),
                deletedAt: undefined,
                ...(pin ? { pin } : {}),
              }
            : c
        )
        : [
          ...prev.citizens,
          {
            mobile: cleaned,
            name: cleanName,
            ward,
            ...(pin ? { pin } : {}),
            registeredAt: new Date().toISOString(),
          },
        ];
      return {
        ...prev,
        citizens: nextCitizens,
        citizen: {
          isAuthenticated: true,
          mobile: cleaned,
          name: cleanName,
          ward,
        },
      };
    });
    pushNotification(
      'पंजीकरण सफल',
      'Registration Complete',
      `मैहर नगर पालिका सेवा में आपका स्वागत है, ${cleanName}।`,
      `Welcome to Maihar Nagar Palika Seva, ${cleanName}.`,
      'SMS',
      undefined,
      cleaned
    );
    if (isLiveApiEnabled() && getTokens()) {
      void syncLiveCitizenData();
    }
  };

  const recoverCitizen = (
    mobile: string,
    pin?: string,
    syncedCitizen?: { name: string; ward: number }
  ): { ok: boolean; error?: string } => {
    const cleaned = mobile.replace(/\D/g, '');
    const deleted = state.citizens.find((c) => c.mobile === cleaned && Boolean(c.deletedAt));
    const resolvedName = syncedCitizen?.name?.trim() || deleted?.name;
    const resolvedWard = syncedCitizen?.ward ?? deleted?.ward;
    if (!resolvedName || !resolvedWard) {
      return { ok: false, error: TRANSLATIONS[state.language].errCitizenNotFound };
    }
    const cleanPin = pin?.trim();
    setState((prev) => {
      const exists = prev.citizens.some((c) => c.mobile === cleaned);
      const nextCitizens = exists
        ? prev.citizens.map((c) =>
          c.mobile === cleaned
            ? {
                ...c,
                name: resolvedName,
                ward: resolvedWard,
                deletedAt: undefined,
                ...(cleanPin ? { pin: cleanPin } : {}),
              }
            : c
        )
        : [
          ...prev.citizens,
          {
            mobile: cleaned,
            name: resolvedName,
            ward: resolvedWard,
            ...(cleanPin ? { pin: cleanPin } : {}),
            registeredAt: new Date().toISOString(),
          },
        ];
      return {
        ...prev,
        citizens: nextCitizens,
        citizen: {
          isAuthenticated: true,
          mobile: cleaned,
          name: resolvedName,
          ward: resolvedWard,
        },
      };
    });
    pushNotification(
      'खाता पुनर्स्थापित',
      'Account Recovered',
      `आपका नागरिक खाता (${resolvedName}) पुनः सक्रिय कर दिया गया है।`,
      `Your citizen account (${resolvedName}) has been reactivated.`,
      'SMS',
      undefined,
      cleaned
    );
    showToast(
      TRANSLATIONS[state.language].accountRecoveredTitle,
      TRANSLATIONS[state.language].accountRecoveredBody,
      'Info'
    );
    if (isLiveApiEnabled() && getTokens()) {
      void syncLiveCitizenData();
    }
    return { ok: true };
  };

  const completeOnboarding = (mobile: string, name: string, ward: number, pin?: string) => {
    registerCitizen(mobile, name, ward, pin);
  };

  const signOutCitizen = () => {
    apiClient.logout();
    setToast(null);
    setState((prev) => ({
      ...prev,
      citizen: {
        ...prev.citizen,
        isAuthenticated: false,
        ...(isLiveApiEnabled() ? { mobile: '', name: '' } : {}),
      },
      ...(isLiveApiEnabled() ? { notifications: [] } : {}),
      loggedInEmployeeId: null,
      officerRole: null,
    }));
  };

  const deleteCitizenAccount = async () => {
    const targetMobile = state.citizen.mobile;
    if (isLiveApiEnabled() && getTokens()) {
      await apiClient.deleteMyCitizenAccount();
      apiClient.logout();
    }
    setState((prev) => ({
      ...prev,
      citizen: {
        isAuthenticated: false,
        mobile: isLiveApiEnabled() ? '' : DEFAULT_CITIZEN_MOBILE,
        name: isLiveApiEnabled() ? '' : DEFAULT_CITIZEN_NAME,
        ward: DEFAULT_CITIZEN_WARD,
      },
      citizens: prev.citizens.map((c) =>
        c.mobile === targetMobile ? { ...c, deletedAt: new Date().toISOString() } : c
      ),
      complaints: prev.complaints.filter((c) => c.mobile !== targetMobile),
      waterTankerBookings: prev.waterTankerBookings.filter((b) => b.citizenMobile !== targetMobile),
      jcbBookings: prev.jcbBookings.filter((b) => b.citizenMobile !== targetMobile),
      notifications: isLiveApiEnabled()
        ? []
        : prev.notifications.filter((n) => n.targetMobile !== targetMobile),
    }));
    showToast(
      state.language === 'hi' ? 'खाता स्थायी रूप से हटाया गया' : 'Account Deleted',
      state.language === 'hi'
        ? 'आपका प्रोफ़ाइल और संबंधित डेटा हटा दिया गया है।'
        : 'Your profile and personal records have been removed.',
      'Info'
    );
  };

  const updateCitizenWard = (ward: number) => {
    setState((prev) => ({
      ...prev,
      citizen: { ...prev.citizen, ward },
      citizens: prev.citizens.map((c) =>
        c.mobile === prev.citizen.mobile ? { ...c, ward } : c
      ),
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient.updateCitizenProfile({ wardId: ward }).catch(() => {
        showToast(
          state.language === 'hi' ? 'वार्ड अपडेट सहेजने में त्रुटि' : 'Failed to sync ward',
          undefined,
          'Info'
        );
      });
    }
  };

  const loginEmployee: AppContextValue['loginEmployee'] = (identifier, pin) => {
    const cleanId = identifier.trim().toUpperCase();
    const cleanMobile = identifier.replace(/\D/g, '');
    const cleanPin = pin.trim();
    const matched = state.employees.find(
      (e) =>
        (e.empCode.toUpperCase() === cleanId || (cleanMobile.length >= 10 && e.mobile === cleanMobile)) &&
        e.pin === cleanPin
    );
    if (!matched) {
      return { ok: false, error: TRANSLATIONS[state.language].errInvalidEmpCredentials };
    }
    if (!matched.active) {
      return { ok: false, error: TRANSLATIONS[state.language].errEmpInactive };
    }
    setState((prev) => ({
      ...prev,
      appMode: 'officer',
      loggedInEmployeeId: matched.id,
      officerRole: matched.role,
      activeStaffId: matched.role === 'field_staff' ? matched.id : prev.activeStaffId,
    }));
    showToast(
      state.language === 'hi' ? 'अधिकारी लॉगिन सफल' : 'Employee Login Successful',
      `${state.language === 'hi' ? matched.nameHi : matched.nameEn} (${matched.empCode})`,
      'Info'
    );
    return { ok: true, employee: matched };
  };

  const setAuthenticatedEmployee = (emp: Employee) => {
    setState((prev) => {
      const exists = prev.employees.some((e) => e.id === emp.id || e.empCode === emp.empCode);
      const nextEmployees = exists
        ? prev.employees.map((e) => (e.id === emp.id || e.empCode === emp.empCode ? { ...e, ...emp } : e))
        : [...prev.employees, emp];
      return {
        ...prev,
        appMode: 'officer',
        employees: nextEmployees,
        loggedInEmployeeId: emp.id,
        officerRole: emp.role,
        activeStaffId: emp.role === 'field_staff' ? emp.id : prev.activeStaffId,
      };
    });
    showToast(
      state.language === 'hi' ? 'अधिकारी लॉगिन सफल' : 'Employee Login Successful',
      `${state.language === 'hi' ? emp.nameHi : emp.nameEn} (${emp.empCode})`,
      'Info'
    );
    if (isLiveApiEnabled() && getTokens()) {
      void syncLiveOfficerData();
    }
  };

  const logoutEmployee = () => {
    apiClient.logout();
    setToast(null);
    setState((prev) => ({
      ...prev,
      appMode: 'officer',
      loggedInEmployeeId: null,
      officerRole: null,
      ...(isLiveApiEnabled() ? { notifications: [] } : {}),
      citizen: {
        ...prev.citizen,
        isAuthenticated: false,
      },
    }));
  };

  const createComplaint: AppContextValue['createComplaint'] = async (input) => {
    const isAppIssue = input.category === 'app_issue';

    if (isLiveApiEnabled() && getTokens()) {
      try {
        const tempPrefix = `MHR-${new Date().getFullYear()}-${Date.now()}`;
        const uploadedPhoto = input.beforePhoto
          ? await apiClient.uploadDataUrlToPostgres(
              input.beforePhoto,
              'complaints',
              `${tempPrefix}-before.jpg`
            )
          : undefined;
        const res = await apiClient.createComplaint({
          category: input.category,
          ward: input.ward,
          landmark: input.landmark.trim(),
          lat: input.lat ?? 24.2636,
          lng: input.lng ?? 80.7586,
          description: input.description?.trim() || undefined,
          beforePhoto: uploadedPhoto,
        });
        const created: Complaint = {
          ...res.complaint,
          beforePhoto: input.beforePhoto || res.complaint.beforePhoto,
        };
        setState((prev) => ({
          ...prev,
          complaints: [created, ...prev.complaints.filter((c) => c.id !== created.id)],
        }));
        showToast(
          state.language === 'hi'
            ? isAppIssue
              ? `ऐप समस्या ${created.id} दर्ज हुई`
              : `शिकायत ${created.id} दर्ज हुई`
            : isAppIssue
              ? `App Issue ${created.id} Reported`
              : `Complaint ${created.id} Registered`,
          state.language === 'hi'
            ? `वार्ड ${created.ward} हेतु शिकायत दर्ज की गई।`
            : `Your request for Ward ${created.ward} has been logged.`,
          'SMS'
        );
        return created;
      } catch (err) {
        showToast(
          state.language === 'hi' ? 'सर्वर पर शिकायत सिंक विफल' : 'Complaint Submission Failed',
          err instanceof Error ? err.message : undefined,
          'Info'
        );
        throw err;
      }
    }

    const nextNum =
      state.complaints.reduce((max, c) => {
        const match = c.id.match(/(\d+)$/);
        const n = match ? parseInt(match[1], 10) : 0;
        return Math.max(max, n);
      }, 0) + 1;
    const id = `MHR-${new Date().getFullYear()}-${String(nextNum).padStart(4, '0')}`;
    const now = new Date().toISOString();
    const assignedAdmin = isAppIssue ? 'emp-admin-1' : undefined;
    const initialStatus: ComplaintStatus = isAppIssue ? 'Assigned' : 'Registered';
    const newComplaint: Complaint = {
      id,
      mobile: state.citizen.mobile,
      name: state.citizen.name,
      ward: input.ward,
      category: input.category,
      landmark: input.landmark.trim(),
      lat: input.lat,
      lng: input.lng,
      description: input.description?.trim() || undefined,
      beforePhoto: input.beforePhoto,
      createdAt: now,
      status: initialStatus,
      assignedTo: assignedAdmin,
      history: [
        buildComplaintActivityEntry({
          time: now,
          status: initialStatus,
          note: isAppIssue
            ? state.language === 'hi'
              ? 'ऐप संबंधित समस्या सीधे नगर पालिका IT व्यवस्थापक (Admin: संजय कुमार दुबे) को सौंपी गई।'
              : 'App issue assigned directly to Municipal IT Administrator (Admin: Sanjay Kumar Dubey).'
            : state.language === 'hi'
              ? 'नागरिक द्वारा ऐप के माध्यम से शिकायत दर्ज की गई।'
              : 'Complaint registered via citizen portal.',
          action: isAppIssue ? 'Complaint Registered & Assigned' : 'Complaint Registered',
          actionHi: isAppIssue ? 'शिकायत दर्ज एवं असाइन' : 'शिकायत दर्ज',
          remark: input.description?.trim() || null,
          actorRole: 'citizen',
          actorName: state.citizen.name || state.citizen.mobile,
        }),
      ],
    };
    setState((prev) => ({
      ...prev,
      complaints: [newComplaint, ...prev.complaints],
    }));
    dispatchStakeholderNotifications({
      complaintId: id,
      citizenMobile: state.citizen.mobile,
      categoryId: input.category,
      assignedTo: assignedAdmin,
      actorType: 'citizen',
      actorMobile: state.citizen.mobile,
      titleHi: isAppIssue ? `नई ऐप समस्या ${id}` : `नई शिकायत ${id} दर्ज`,
      titleEn: isAppIssue ? `New App Issue ${id}` : `New Request ${id} Registered`,
      bodyHi: `${state.citizen.name} (वार्ड ${input.ward}) ने शिकायत दर्ज की: ${input.landmark.trim()}`,
      bodyEn: `${state.citizen.name} (Ward ${input.ward}) reported an issue at ${input.landmark.trim()}.`,
      channel: 'Push',
    });
    showToast(
      state.language === 'hi' ? `शिकायत ${id} दर्ज हुई` : `Complaint ${id} Registered`,
      state.language === 'hi'
        ? `वार्ड ${input.ward} हेतु आपकी शिकायत दर्ज की गई।`
        : `Your grievance for Ward ${input.ward} has been logged.`,
      'SMS'
    );
    return newComplaint;
  };

  const assignComplaint = (
    complaintId: string,
    staffId: string,
    note?: string,
    assignedBy?: string
  ) => {
    const targetComplaint = state.complaints.find((c) => c.id === complaintId);
    const staff = state.employees.find((s) => s.id === staffId && s.role === 'field_staff' && s.active);
    if (!targetComplaint || !staff) return;
    // Enforce strict department scoping: only field staff of the complaint's department can be assigned
    if (staff.department !== targetComplaint.category) {
      showToast(
        state.language === 'hi'
          ? 'केवल इसी विभाग के फील्ड स्टाफ को कार्य सौंपा जा सकता है।'
          : 'Only field staff from the matching department can be assigned.',
        undefined,
        'Info'
      );
      return;
    }
    const staffLabel = state.language === 'hi' ? staff.nameHi : staff.nameEn;
    const prevAssigned = targetComplaint.assignedTo;
    const actingEmployee = state.loggedInEmployeeId
      ? state.employees.find((e) => e.id === state.loggedInEmployeeId)
      : undefined;
    const actorName =
      (actingEmployee
        ? state.language === 'hi'
          ? actingEmployee.nameHi
          : actingEmployee.nameEn
        : assignedBy) || 'Officer';
    const actorNameHi = actingEmployee?.nameHi || actorName;
    const actorNameEn = actingEmployee?.nameEn || actorName;
    const actorRole: ActivityActorRole = actingEmployee?.role || state.officerRole || 'dept_officer';
    const now = new Date().toISOString();
    const cleanNote = note?.trim();
    setState((prev) => ({
      ...prev,
      complaints: prev.complaints.map((c) => {
        if (c.id !== complaintId) return c;
        const prevStaff = c.assignedTo
          ? prev.employees.find((e) => e.id === c.assignedTo)
          : undefined;
        const isReassign =
          Boolean(c.assignedTo) || c.history.some((h) => h.status === 'Assigned');
        const prevStaffEn = prevStaff?.nameEn || prevStaff?.nameHi || null;
        const prevStaffHi = prevStaff?.nameHi || prevStaff?.nameEn || null;
        const historyNote = isReassign
          ? prevStaff
            ? state.language === 'hi'
              ? `${prevStaff.nameHi} से ${staff.nameHi} को पुनः सौंपी गई।`
              : `Reassigned from ${prevStaff.nameEn} to ${staff.nameEn}.`
            : state.language === 'hi'
              ? `${staff.nameHi} को पुनः सौंपी गई।`
              : `Reassigned to ${staff.nameEn}.`
          : state.language === 'hi'
            ? `${staff.nameHi} को सौंपी गई।`
            : `Assigned to ${staff.nameEn}.`;
        return {
          ...c,
          assignedTo: staffId,
          status: c.status === 'Registered' || c.status === 'Reopened' ? 'Assigned' : c.status,
          history: [
            ...c.history,
            buildComplaintActivityEntry({
              time: now,
              status: 'Assigned',
              note: historyNote,
              action: isReassign ? 'Reassigned' : 'Assigned',
              actionHi: isReassign ? 'पुनः सौंपी गई (Reassigned)' : 'सौंपी गई (Assigned)',
              remark: cleanNote || null,
              actorRole,
              actorName,
              actorNameHi,
              actorNameEn,
              actorEmployeeId: actingEmployee?.id || state.loggedInEmployeeId || null,
              prevAssignee: isReassign ? prevStaffEn : null,
              prevAssigneeHi: isReassign ? prevStaffHi : null,
              newAssignee: staff.nameEn,
              newAssigneeHi: staff.nameHi,
            }),
          ],
        };
      }),
    }));
    if (!isLiveApiEnabled()) {
      dispatchStakeholderNotifications({
        complaintId,
        citizenMobile: targetComplaint.mobile,
        categoryId: targetComplaint.category,
        assignedTo: staffId,
        extraEmployeeId: prevAssigned,
        actorType: 'employee',
        actorEmployeeId: state.loggedInEmployeeId || undefined,
        titleHi: `शिकायत ${complaintId} सौंपी गई`,
        titleEn: `Request ${complaintId} Assigned`,
        bodyHi: `${actorNameHi} द्वारा ${staff.nameHi} को कार्य सौंपा गया${cleanNote ? `: ${cleanNote}` : '।'}`,
        bodyEn: `${actorNameEn} assigned the request to ${staff.nameEn}${cleanNote ? `: ${cleanNote}` : '.'}`,
        channel: 'Push',
      });
    }
    showToast(
      state.language === 'hi' ? `शिकायत ${complaintId} सौंपी गई` : `Complaint ${complaintId} Assigned`,
      state.language === 'hi' ? `स्टाफ: ${staffLabel}` : `Assigned to ${staff.nameEn}`,
      'Info'
    );
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .assignComplaint(complaintId, staffId, note)
        .then(() => refreshAppData({ silent: true }))
        .catch((err) => {
          showToast(
            state.language === 'hi' ? 'असाइनमेंट सिंक त्रुटि' : 'Assignment Sync Error',
            err instanceof Error ? err.message : undefined,
            'Info'
          );
        });
    }
  };

  const addOfficerDirective = (complaintId: string, note: string, byLabel: string) => {
    if (!note.trim()) return;
    const targetComplaint = state.complaints.find((c) => c.id === complaintId);
    const actingEmployee = state.loggedInEmployeeId
      ? state.employees.find((e) => e.id === state.loggedInEmployeeId)
      : undefined;
    const actorName =
      (actingEmployee
        ? state.language === 'hi'
          ? actingEmployee.nameHi
          : actingEmployee.nameEn
        : byLabel) || 'Officer';
    const actorNameHi = actingEmployee?.nameHi || actorName;
    const actorNameEn = actingEmployee?.nameEn || actorName;
    const actorRole: ActivityActorRole = actingEmployee?.role || state.officerRole || 'dept_officer';
    const now = new Date().toISOString();
    const cleanNote = note.trim();
    setState((prev) => ({
      ...prev,
      complaints: prev.complaints.map((c) => {
        if (c.id !== complaintId) return c;
        return {
          ...c,
          history: [
            ...c.history,
            buildComplaintActivityEntry({
              time: now,
              status: c.status,
              note: cleanNote,
              action: 'Official Remark / Directive Added',
              actionHi: 'अधिकारी टिप्पणी / निर्देश दर्ज',
              remark: cleanNote,
              actorRole,
              actorName,
              actorNameHi,
              actorNameEn,
              actorEmployeeId: actingEmployee?.id || state.loggedInEmployeeId || null,
            }),
          ],
        };
      }),
    }));
    if (targetComplaint && !isLiveApiEnabled()) {
      dispatchStakeholderNotifications({
        complaintId,
        citizenMobile: targetComplaint.mobile,
        categoryId: targetComplaint.category,
        assignedTo: targetComplaint.assignedTo,
        actorType: 'employee',
        actorEmployeeId: state.loggedInEmployeeId || undefined,
        titleHi: `शिकायत ${complaintId} पर अधिकारी टिप्पणी`,
        titleEn: `Officer Remark on ${complaintId}`,
        bodyHi: `${byLabel}: ${cleanNote}`,
        bodyEn: `${byLabel}: ${cleanNote}`,
        channel: 'Info',
      });
    }
    showToast(TRANSLATIONS[state.language].directiveSavedToast, complaintId, 'Info');
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .addOfficerDirective(complaintId, cleanNote)
        .then(() => refreshAppData({ silent: true }))
        .catch(() => {});
    }
  };

  const startComplaintWork = (complaintId: string, staffName: string) => {
    const targetComplaint = state.complaints.find((c) => c.id === complaintId);
    const actingEmployee = state.loggedInEmployeeId
      ? state.employees.find((e) => e.id === state.loggedInEmployeeId)
      : undefined;
    const actorName =
      (actingEmployee
        ? state.language === 'hi'
          ? actingEmployee.nameHi
          : actingEmployee.nameEn
        : staffName) || staffName;
    const actorNameHi = actingEmployee?.nameHi || actorName;
    const actorNameEn = actingEmployee?.nameEn || actorName;
    const actorRole: ActivityActorRole = actingEmployee?.role || state.officerRole || 'field_staff';
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      complaints: prev.complaints.map((c) => {
        if (c.id !== complaintId) return c;
        return {
          ...c,
          status: 'In progress',
          history: [
            ...c.history,
            buildComplaintActivityEntry({
              time: now,
              status: 'In progress',
              note:
                state.language === 'hi'
                  ? 'फील्ड टीम स्थल पर पहुँच गई है और कार्य प्रारंभ कर दिया गया है।'
                  : 'Field team reached the site and started work.',
              action: 'Work Started on Site',
              actionHi: 'स्थल पर कार्य प्रारंभ',
              actorRole,
              actorName,
              actorNameHi,
              actorNameEn,
              actorEmployeeId: actingEmployee?.id || state.loggedInEmployeeId || null,
            }),
          ],
        };
      }),
    }));
    if (targetComplaint && !isLiveApiEnabled()) {
      dispatchStakeholderNotifications({
        complaintId,
        citizenMobile: targetComplaint.mobile,
        categoryId: targetComplaint.category,
        assignedTo: targetComplaint.assignedTo,
        actorType: 'employee',
        actorEmployeeId: state.loggedInEmployeeId || undefined,
        titleHi: `कार्य प्रारंभ: ${complaintId}`,
        titleEn: `Work Started: ${complaintId}`,
        bodyHi: `${staffName} द्वारा मौके पर कार्य प्रारंभ किया गया (In progress)।`,
        bodyEn: `On-site work started by ${staffName} (Status: In progress).`,
        channel: 'Push',
      });
    }
    showToast(
      state.language === 'hi' ? `कार्य प्रारंभ: ${complaintId}` : `Work Started: ${complaintId}`,
      undefined,
      'Info'
    );
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .startComplaintWork(complaintId)
        .then(() => refreshAppData({ silent: true }))
        .catch(() => {});
    }
  };

  const resolveComplaint = (
    complaintId: string,
    afterPhoto: string,
    remark: string,
    staffName: string
  ) => {
    const targetComplaint = state.complaints.find((c) => c.id === complaintId);
    const actingEmployee = state.loggedInEmployeeId
      ? state.employees.find((e) => e.id === state.loggedInEmployeeId)
      : undefined;
    const actorName =
      (actingEmployee
        ? state.language === 'hi'
          ? actingEmployee.nameHi
          : actingEmployee.nameEn
        : staffName) || staffName;
    const actorNameHi = actingEmployee?.nameHi || actorName;
    const actorNameEn = actingEmployee?.nameEn || actorName;
    const actorRole: ActivityActorRole = actingEmployee?.role || state.officerRole || 'field_staff';
    const now = new Date().toISOString();
    const cleanRemark = remark.trim();
    setState((prev) => ({
      ...prev,
      complaints: prev.complaints.map((c) => {
        if (c.id !== complaintId) return c;
        return {
          ...c,
          status: 'Resolved',
          afterPhoto,
          history: [
            ...c.history,
            buildComplaintActivityEntry({
              time: now,
              status: 'Resolved',
              note: cleanRemark,
              action: 'Complaint Resolved with Photo Evidence',
              actionHi: 'फोटो साक्ष्य सहित शिकायत निराकृत',
              remark: cleanRemark,
              actorRole,
              actorName,
              actorNameHi,
              actorNameEn,
              actorEmployeeId: actingEmployee?.id || state.loggedInEmployeeId || null,
            }),
          ],
        };
      }),
    }));
    if (targetComplaint && !isLiveApiEnabled()) {
      dispatchStakeholderNotifications({
        complaintId,
        citizenMobile: targetComplaint.mobile,
        categoryId: targetComplaint.category,
        assignedTo: targetComplaint.assignedTo,
        actorType: 'employee',
        actorEmployeeId: state.loggedInEmployeeId || undefined,
        titleHi: `शिकायत ${complaintId} निराकृत हुई`,
        titleEn: `Request ${complaintId} Resolved`,
        bodyHi: `${staffName} द्वारा निराकरण पूर्ण: ${cleanRemark}`,
        bodyEn: `Resolved by ${staffName}: ${cleanRemark}`,
        channel: 'SMS',
      });
    }
    showToast(
      state.language === 'hi' ? `शिकायत ${complaintId} निराकृत` : `Complaint ${complaintId} Resolved`,
      undefined,
      'Info'
    );
    if (isLiveApiEnabled() && getTokens()) {
      void (async () => {
        try {
          const uploadedAfter = await apiClient.uploadDataUrlToPostgres(
            afterPhoto,
            'complaints',
            `${complaintId}-after.jpg`
          );
          await apiClient.resolveComplaint(complaintId, uploadedAfter, cleanRemark);
          setState((prev) => ({
            ...prev,
            complaints: prev.complaints.map((c) =>
              c.id === complaintId ? { ...c, afterPhoto: uploadedAfter } : c
            ),
          }));
          void refreshAppData({ silent: true });
        } catch (err) {
          showToast(
            state.language === 'hi' ? 'निराकरण फोटो अपलोड विफल' : 'Resolution Upload Failed',
            err instanceof Error ? err.message : undefined,
            'Info'
          );
        }
      })();
    }
  };

  const rateComplaint = (complaintId: string, rating: number, comment?: string) => {
    const targetComplaint = state.complaints.find((c) => c.id === complaintId);
    const now = new Date().toISOString();
    const cleanComment = comment?.trim();
    setState((prev) => ({
      ...prev,
      complaints: prev.complaints.map((c) => {
        if (c.id !== complaintId || c.mobile !== prev.citizen.mobile) return c;
        return {
          ...c,
          status: 'Closed',
          rating,
          ratingComment: cleanComment || undefined,
          history: [
            ...c.history,
            buildComplaintActivityEntry({
              time: now,
              status: 'Closed',
              note: cleanComment
                ? state.language === 'hi'
                  ? `नागरिक ने ${rating} स्टार रेटिंग देकर शिकायत बंद की।`
                  : `Citizen rated ${rating}/5 stars and closed the complaint.`
                : state.language === 'hi'
                  ? `नागरिक ने ${rating} स्टार रेटिंग देकर शिकायत बंद की।`
                  : `Citizen rated ${rating}/5 stars and closed the complaint.`,
              action: `Rated (${rating}/5★) & Closed`,
              actionHi: `रेटिंग (${rating}/5★) व शिकायत बंद`,
              remark: cleanComment || null,
              actorRole: 'citizen',
              actorName: prev.citizen.name || prev.citizen.mobile,
            }),
          ],
        };
      }),
    }));
    if (targetComplaint && !isLiveApiEnabled()) {
      dispatchStakeholderNotifications({
        complaintId,
        citizenMobile: targetComplaint.mobile,
        categoryId: targetComplaint.category,
        assignedTo: targetComplaint.assignedTo,
        actorType: 'citizen',
        actorMobile: state.citizen.mobile,
        titleHi: `शिकायत ${complaintId} बंद (${rating}★)`,
        titleEn: `Request ${complaintId} Rated & Closed (${rating}★)`,
        bodyHi: cleanComment
          ? `नागरिक ने ${rating}★ रेटिंग देकर शिकायत बंद की: ${cleanComment}`
          : `नागरिक ने ${rating}★ रेटिंग देकर शिकायत बंद की।`,
        bodyEn: cleanComment
          ? `Citizen closed the complaint with ${rating}★ rating: ${cleanComment}`
          : `Citizen closed the complaint with ${rating}★ rating.`,
        channel: 'Push',
      });
    }
    showToast(
      state.language === 'hi' ? `प्रतिक्रिया सहेजी गई (${complaintId})` : `Feedback Recorded (${complaintId})`,
      state.language === 'hi'
        ? `आपकी ${rating}★ रेटिंग सहेजी गई और शिकायत बंद हो गई।`
        : `Your ${rating}★ rating was saved and complaint closed.`,
      'Info'
    );
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .rateComplaint(complaintId, rating, cleanComment)
        .then(() => refreshAppData({ silent: true }))
        .catch(() => {});
    }
  };

  const reopenComplaint = (complaintId: string, reason: string) => {
    const targetComplaint = state.complaints.find((c) => c.id === complaintId);
    const now = new Date().toISOString();
    const cleanReason = reason.trim();
    setState((prev) => ({
      ...prev,
      complaints: prev.complaints.map((c) => {
        if (c.id !== complaintId || c.mobile !== prev.citizen.mobile) return c;
        return {
          ...c,
          status: 'Reopened',
          rating: undefined,
          history: [
            ...c.history,
            buildComplaintActivityEntry({
              time: now,
              status: 'Reopened',
              note:
                state.language === 'hi'
                  ? 'नागरिक द्वारा शिकायत पुनः खोली गई।'
                  : 'Complaint reopened by citizen.',
              action: 'Complaint Reopened',
              actionHi: 'शिकायत पुनः खोली गई',
              remark: cleanReason,
              actorRole: 'citizen',
              actorName: prev.citizen.name || prev.citizen.mobile,
            }),
          ],
        };
      }),
    }));
    if (targetComplaint && !isLiveApiEnabled()) {
      dispatchStakeholderNotifications({
        complaintId,
        citizenMobile: targetComplaint.mobile,
        categoryId: targetComplaint.category,
        assignedTo: targetComplaint.assignedTo,
        actorType: 'citizen',
        actorMobile: state.citizen.mobile,
        titleHi: `शिकायत ${complaintId} पुनः खोली गई`,
        titleEn: `Request ${complaintId} Reopened`,
        bodyHi: `नागरिक ने शिकायत पुनः खोली: ${cleanReason}`,
        bodyEn: `Citizen reopened the request: ${cleanReason}`,
        channel: 'SMS',
      });
    }
    showToast(
      state.language === 'hi' ? `शिकायत ${complaintId} पुनः खोली गई` : `Complaint ${complaintId} Reopened`,
      undefined,
      'Info'
    );
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .reopenComplaint(complaintId, cleanReason)
        .then(() => refreshAppData({ silent: true }))
        .catch(() => {});
    }
  };

  const bookWaterTanker: AppContextValue['bookWaterTanker'] = (booking) => {
    const nextNum =
      state.waterTankerBookings.reduce((max, b) => {
        const m = b.id.match(/(\d+)$/);
        return Math.max(max, m ? parseInt(m[1], 10) : 0);
      }, 0) + 1;
    const id = `WT-2026-${String(nextNum).padStart(4, '0')}`;
    const newBooking: WaterTankerBooking = {
      ...booking,
      id,
      status: 'Approved',
      bookedAt: new Date().toISOString(),
      vehicleNo: 'MP-19-WT-0244',
      driverName: 'सुरेश कुमार कोल (चालक)',
      driverPhone: '9826022334',
    };
    setState((prev) => ({
      ...prev,
      waterTankerBookings: [newBooking, ...prev.waterTankerBookings],
    }));
    if (!isLiveApiEnabled()) {
      dispatchStakeholderNotifications({
        citizenMobile: booking.citizenMobile,
        categoryId: 'water',
        actorType: 'citizen',
        actorMobile: booking.citizenMobile,
        titleHi: `नया पानी टैंकर अनुरोध ${id}`,
        titleEn: `New Water Tanker Request ${id}`,
        bodyHi: `${booking.citizenName} (वार्ड ${booking.ward}) द्वारा ${booking.capacityLiters}L टैंकर अनुरोध।`,
        bodyEn: `${booking.citizenName} (Ward ${booking.ward}) requested a ${booking.capacityLiters}L water tanker.`,
        channel: 'Push',
      });
    }
    showToast(
      state.language === 'hi' ? 'पानी टैंकर बुकिंग सफल' : 'Water Tanker Booked',
      `बुकिंग संदर्भ: ${id}`,
      'Info'
    );
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .createTankerBooking({
          ward: booking.ward,
          address: booking.deliveryAddress,
          lat: booking.lat,
          lng: booking.lng,
          capacityLiters: booking.capacityLiters,
          purpose: booking.purpose,
          preferredDate: booking.deliveryDate,
          preferredSlot: booking.deliverySlot,
          notes: booking.remarks,
        })
        .then((res) => {
          if (res.booking) {
            setState((prev) => ({
              ...prev,
              waterTankerBookings: prev.waterTankerBookings.map((b) =>
                b.id === id ? res.booking : b
              ),
            }));
          }
        })
        .catch(() => {});
    }
    return newBooking;
  };

  const bookJcb: AppContextValue['bookJcb'] = (booking) => {
    const nextNum =
      state.jcbBookings.reduce((max, b) => {
        const m = b.id.match(/(\d+)$/);
        return Math.max(max, m ? parseInt(m[1], 10) : 0);
      }, 0) + 1;
    const id = `JCB-2026-${String(nextNum).padStart(4, '0')}`;
    const newBooking: JcbBooking = {
      ...booking,
      id,
      status: 'Approved',
      bookedAt: new Date().toISOString(),
      operatorName: 'राजेंद्र सिंह (JCB ऑपरेटर)',
      operatorPhone: '9826033445',
    };
    setState((prev) => ({
      ...prev,
      jcbBookings: [newBooking, ...prev.jcbBookings],
    }));
    if (!isLiveApiEnabled()) {
      dispatchStakeholderNotifications({
        citizenMobile: booking.citizenMobile,
        categoryId: 'roads',
        actorType: 'citizen',
        actorMobile: booking.citizenMobile,
        titleHi: `नया JCB मशीनरी अनुरोध ${id}`,
        titleEn: `New JCB Machinery Request ${id}`,
        bodyHi: `${booking.citizenName} (वार्ड ${booking.ward}) द्वारा JCB कार्य अनुरोध: ${booking.workType}।`,
        bodyEn: `${booking.citizenName} (Ward ${booking.ward}) requested JCB machinery for ${booking.workType}.`,
        channel: 'Push',
      });
    }
    showToast(
      state.language === 'hi' ? 'जेसीबी बुकिंग सफल' : 'JCB Booking Confirmed',
      `बुकिंग संदर्भ: ${id}`,
      'Info'
    );
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .createJcbBooking({
          ward: booking.ward,
          address: booking.worksiteAddress,
          lat: booking.lat,
          lng: booking.lng,
          workType: booking.workType,
          durationHours: booking.durationHours,
          preferredDate: booking.bookingDate,
          shift: booking.shift,
          machineryType: booking.machineryType,
          description: booking.remarks,
        })
        .then((res) => {
          if (res.booking) {
            setState((prev) => ({
              ...prev,
              jcbBookings: prev.jcbBookings.map((b) => (b.id === id ? res.booking : b)),
            }));
          }
        })
        .catch(() => {});
    }
    return newBooking;
  };

  const payTaxBill: AppContextValue['payTaxBill'] = (propertyId, taxType, method) => {
    const acct = state.taxAccounts.find(
      (a) => a.propertyId.toUpperCase() === propertyId.trim().toUpperCase()
    );
    if (!acct) return null;
    const amount = taxType === 'property' ? acct.propertyTaxDue : acct.waterTaxDue;
    if (amount <= 0) return null;
    const now = new Date().toISOString();
    const receiptNo = `MNP-REC-2026-${String(1000 + state.payments.length + 1)}`;
    const payment: Payment = {
      id: `pay-${Date.now()}`,
      receiptNo,
      propertyId: acct.propertyId,
      taxType,
      amount,
      method,
      paidAt: now,
      payerName: state.language === 'hi' ? acct.ownerNameHi : acct.ownerNameEn,
    };
    setState((prev) => ({
      ...prev,
      payments: [payment, ...prev.payments],
      taxAccounts: prev.taxAccounts.map((a) => {
        if (a.propertyId !== acct.propertyId) return a;
        return {
          ...a,
          propertyTaxDue: taxType === 'property' ? 0 : a.propertyTaxDue,
          waterTaxDue: taxType === 'water' ? 0 : a.waterTaxDue,
          lastPaidDate: now.slice(0, 10),
        };
      }),
    }));
    pushNotification(
      `भुगतान रसीद ${receiptNo}`,
      `Payment Receipt ${receiptNo}`,
      `₹${amount} का ${taxType === 'property' ? 'संपत्ति कर' : 'जल कर'} भुगतान (${method}) सफल।`,
      `₹${amount} ${taxType} tax payment via ${method} completed.`,
      'SMS'
    );
    return payment;
  };

  const addLostAndFound: AppContextValue['addLostAndFound'] = (report) => {
    const newItem: LostAndFoundReport = {
      ...report,
      id: `lf-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      lostAndFound: [newItem, ...prev.lostAndFound],
    }));
    pushNotification(
      'खोया-पाया रिपोर्ट दर्ज',
      'Lost & Found Report Logged',
      'माँ शारदा मंदिर सहायता केंद्र में आपकी सूचना दर्ज हो गई है।',
      'Your report has been logged with the Maa Sharda pilgrim helpdesk.',
      'Push'
    );
  };

  // --- Admin Management & Real-Time Feed Updaters ---
  const addEmployee: AppContextValue['addEmployee'] = (emp) => {
    const tempId = `emp-${Date.now()}`;
    const createdAt = emp.createdAt || new Date().toISOString();
    const newEmp: Employee = {
      ...emp,
      id: tempId,
      createdAt,
    };
    setState((prev) => ({
      ...prev,
      employees: [newEmp, ...prev.employees],
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .addEmployee(emp)
        .then((res) => {
          if (res.employee) {
            setState((prev) => ({
              ...prev,
              employees: sortByCreatedDesc(
                prev.employees.map((e) =>
                  e.id === tempId ? { createdAt, ...res.employee } : e
                )
              ),
            }));
          }
          showToast(
            state.language === 'hi' ? 'नया कर्मचारी जोड़ा गया' : 'Employee Added',
            `${emp.empCode} · ${state.language === 'hi' ? emp.nameHi : emp.nameEn}`,
            'Info'
          );
        })
        .catch((err) => {
          setState((prev) => ({
            ...prev,
            employees: prev.employees.filter((e) => e.id !== tempId),
          }));
          showToast(
            state.language === 'hi' ? 'कर्मचारी जोड़ने में त्रुटि' : 'Failed to Add Employee',
            err instanceof Error ? err.message : undefined,
            'Info'
          );
        });
      return;
    }
    showToast(
      state.language === 'hi' ? 'नया कर्मचारी जोड़ा गया' : 'Employee Added',
      `${emp.empCode} · ${state.language === 'hi' ? emp.nameHi : emp.nameEn}`,
      'Info'
    );
  };

  const updateEmployee: AppContextValue['updateEmployee'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .updateEmployee(id, patch)
        .then(() => {
          showToast(
            state.language === 'hi' ? 'कर्मचारी विवरण अपडेट हुआ' : 'Employee Updated',
            undefined,
            'Info'
          );
        })
        .catch((err) => {
          showToast(
            state.language === 'hi' ? 'कर्मचारी अपडेट विफल' : 'Employee Update Failed',
            err instanceof Error ? err.message : undefined,
            'Info'
          );
          void syncLiveOfficerData();
        });
      return;
    }
    showToast(
      state.language === 'hi' ? 'कर्मचारी विवरण अपडेट हुआ' : 'Employee Updated',
      undefined,
      'Info'
    );
  };

  const deleteEmployee = (id: string) => {
    setState((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.id !== id),
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .deleteEmployee(id)
        .then(() => {
          showToast(
            state.language === 'hi' ? 'कर्मचारी हटाया गया' : 'Employee Removed',
            undefined,
            'Info'
          );
        })
        .catch((err) => {
          showToast(
            state.language === 'hi' ? 'कर्मचारी हटाने में त्रुटि' : 'Failed to Remove Employee',
            err instanceof Error ? err.message : undefined,
            'Info'
          );
          void syncLiveOfficerData();
        });
      return;
    }
    showToast(
      state.language === 'hi' ? 'कर्मचारी हटाया गया' : 'Employee Removed',
      undefined,
      'Info'
    );
  };

  const addNotice: AppContextValue['addNotice'] = (notice, broadcastPush = true) => {
    const tempId = `nt-${Date.now()}`;
    const newNotice: Notice = {
      ...notice,
      id: tempId,
      createdAt: notice.createdAt || new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      notices: sortByCreatedDesc([newNotice, ...prev.notices]),
    }));
    if (broadcastPush) {
      pushNotification(
        notice.titleHi,
        notice.titleEn,
        notice.bodyHi,
        notice.bodyEn,
        'Push'
      );
    } else {
      showToast(
        state.language === 'hi' ? 'नई सूचना प्रकाशित हुई' : 'Notice Published',
        notice.refNo,
        'Info'
      );
    }
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .addNotice(notice)
        .then((res) => {
          if (res.id) {
            setState((prev) => ({
              ...prev,
              notices: prev.notices.map((n) => (n.id === tempId ? { ...n, id: res.id } : n)),
            }));
          }
        })
        .catch(() => {});
    }
  };

  const updateNotice: AppContextValue['updateNotice'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
    showToast(TRANSLATIONS[state.language].liveFeedUpdatedToast, undefined, 'Info');
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient.updateNotice(id, patch).catch(() => {});
    }
  };

  const deleteNotice = (id: string) => {
    setState((prev) => ({
      ...prev,
      notices: prev.notices.filter((n) => n.id !== id),
    }));
    showToast(
      state.language === 'hi' ? 'सूचना हटाई गई' : 'Notice Deleted',
      undefined,
      'Info'
    );
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient.deleteNotice(id).catch(() => {});
    }
  };

  const updateTempleFeed: AppContextValue['updateTempleFeed'] = (patch) => {
    setState((prev) => ({
      ...prev,
      templeFeed: {
        ...prev.templeFeed,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    }));
    showToast(TRANSLATIONS[state.language].liveFeedUpdatedToast, undefined, 'Info');
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient.updateTempleFeed(patch).catch(() => {});
    }
  };

  const updateGarbageRoute: AppContextValue['updateGarbageRoute'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      garbageRoutes: prev.garbageRoutes.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
    showToast(TRANSLATIONS[state.language].liveFeedUpdatedToast, undefined, 'Info');
  };

  const addContact: AppContextValue['addContact'] = (contact) => {
    const newContact: Contact = { ...contact, id: `ct-${Date.now()}` };
    setState((prev) => ({ ...prev, contacts: [newContact, ...prev.contacts] }));
    showToast(TRANSLATIONS[state.language].liveFeedUpdatedToast, undefined, 'Info');
  };

  const updateContact: AppContextValue['updateContact'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
    showToast(TRANSLATIONS[state.language].liveFeedUpdatedToast, undefined, 'Info');
  };

  const deleteContact = (id: string) => {
    setState((prev) => ({
      ...prev,
      contacts: prev.contacts.filter((c) => c.id !== id),
    }));
    showToast(TRANSLATIONS[state.language].liveFeedUpdatedToast, undefined, 'Info');
  };

  const updateWardDirectoryEntry: AppContextValue['updateWardDirectoryEntry'] = (ward, patch) => {
    setState((prev) => ({
      ...prev,
      wardDirectory: prev.wardDirectory.map((w) => (w.ward === ward ? { ...w, ...patch } : w)),
    }));
    showToast(TRANSLATIONS[state.language].liveFeedUpdatedToast, undefined, 'Info');
  };

  const updateHelpline: AppContextValue['updateHelpline'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      helplines: prev.helplines.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    }));
    showToast(TRANSLATIONS[state.language].liveFeedUpdatedToast, undefined, 'Info');
  };

  const markAllNotificationsRead = () => {
    const isOfficerActive = Boolean(
      stateRef.current.loggedInEmployeeId &&
        stateRef.current.officerRole &&
        (stateRef.current.appMode === 'officer' || !stateRef.current.citizen.isAuthenticated)
    );
    const activeEmployeeId = stateRef.current.loggedInEmployeeId;

    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => {
        if (isOfficerActive) {
          return n.targetEmployeeId === activeEmployeeId ? { ...n, read: true } : n;
        }
        return !n.targetEmployeeId ? { ...n, read: true } : n;
      }),
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void (isOfficerActive
        ? apiClient.markAllOfficerNotificationsRead()
        : apiClient.markAllNotificationsRead()
      ).catch(() => {});
    }
  };

  const markNotificationRead = (id: string) => {
    const isOfficerActive = Boolean(
      stateRef.current.loggedInEmployeeId &&
        stateRef.current.officerRole &&
        (stateRef.current.appMode === 'officer' || !stateRef.current.citizen.isAuthenticated)
    );
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void (isOfficerActive
        ? apiClient.markOfficerNotificationRead(id)
        : apiClient.markCitizenNotificationRead(id)
      ).catch(() => {});
    }
  };

  const uploadImageList = async (
    urls: string[] | undefined,
    folder: 'works' | 'news',
    prefix: string
  ): Promise<{ list: string[] | undefined; uploadedByDataUrl: Map<string, string> }> => {
    const uploadedByDataUrl = new Map<string, string>();
    if (!urls) return { list: undefined, uploadedByDataUrl };
    const list = await Promise.all(
      urls.map(async (img, idx) => {
        if (!img?.startsWith('data:')) return img;
        const existing = uploadedByDataUrl.get(img);
        if (existing) return existing;
        const uploaded = await apiClient.uploadDataUrlToPostgres(img, folder, `${prefix}-${idx + 1}.jpg`);
        uploadedByDataUrl.set(img, uploaded);
        return uploaded;
      })
    );
    return { list, uploadedByDataUrl };
  };

  const resolveSingleMedia = async (
    val: string | undefined,
    uploadedByDataUrl: Map<string, string>,
    folder: 'works' | 'news',
    fileName: string
  ): Promise<string | undefined> => {
    if (!val || !val.startsWith('data:')) return val;
    return uploadedByDataUrl.get(val) || apiClient.uploadDataUrlToPostgres(val, folder, fileName);
  };

  const addAchievement: AppContextValue['addAchievement'] = (item) => {
    const newId = `ACH-${Date.now()}`;
    const createdAt = item.createdAt || new Date().toISOString();
    const newWork: AchievementItem = { id: newId, createdAt, ...item };
    setState((prev) => ({
      ...prev,
      achievements: sortByCreatedDesc([newWork, ...prev.achievements]),
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void (async () => {
        try {
          const { list: uploadedPhotos, uploadedByDataUrl } = await uploadImageList(
            item.photos,
            'works',
            newId
          );
          const [uploadedMain, uploadedBefore, uploadedAfter] = await Promise.all([
            resolveSingleMedia(item.photo, uploadedByDataUrl, 'works', `${newId}-main.jpg`),
            resolveSingleMedia(item.photoBefore, uploadedByDataUrl, 'works', `${newId}-before.jpg`),
            resolveSingleMedia(item.photoAfter, uploadedByDataUrl, 'works', `${newId}-after.jpg`),
          ]);
          const photo = uploadedMain || uploadedPhotos?.[0];
          const photoBefore = uploadedBefore || (uploadedPhotos && uploadedPhotos.length > 1 ? uploadedPhotos[0] : undefined);
          const photoAfter = uploadedAfter || (uploadedPhotos && uploadedPhotos.length > 1 ? uploadedPhotos[1] : undefined);
          const payload = { ...item, photos: uploadedPhotos, photo, photoBefore, photoAfter };
          const res = await apiClient.addWork(payload);
          if (res.id) {
            setState((prev) => ({
              ...prev,
              achievements: sortByCreatedDesc(
                prev.achievements.map((a) =>
                  a.id === newId ? { id: res.id, createdAt, ...payload } : a
                )
              ),
            }));
          }
          try {
            const fresh = await apiClient.getMunicipalWorks();
            setState((prev) => ({
              ...prev,
              achievements: sortByCreatedDesc(fresh.works),
            }));
          } catch (refreshErr) {
            showToast(
              state.language === 'hi' ? 'कार्य सूची रीफ्रेश विफल' : 'Work Refresh Failed',
              refreshErr instanceof Error ? refreshErr.message : undefined,
              'Info'
            );
          }
          showToast(
            state.language === 'hi' ? 'कार्य जोड़ा गया' : 'Work Added',
            state.language === 'hi' ? 'नगरपालिका कार्य सफलतापूर्वक दर्ज हुआ' : 'Municipal work recorded successfully',
            'Info'
          );
        } catch (err) {
          setState((prev) => ({
            ...prev,
            achievements: prev.achievements.filter((a) => a.id !== newId),
          }));
          showToast(
            state.language === 'hi' ? 'कार्य सिंक करने में त्रुटि' : 'Work Sync Failed',
            err instanceof Error ? err.message : undefined,
            'Info'
          );
        }
      })();
      return;
    }
    showToast(
      state.language === 'hi' ? 'कार्य जोड़ा गया' : 'Work Added',
      state.language === 'hi' ? 'नगरपालिका कार्य सफलतापूर्वक दर्ज हुआ' : 'Municipal work recorded successfully',
      'Info'
    );
  };

  const updateAchievement: AppContextValue['updateAchievement'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      achievements: prev.achievements.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void (async () => {
        try {
          const { list: uploadedPhotos, uploadedByDataUrl } = await uploadImageList(
            patch.photos,
            'works',
            id
          );
          const [photo, photoBefore, photoAfter] = await Promise.all([
            resolveSingleMedia(patch.photo, uploadedByDataUrl, 'works', `${id}-main.jpg`),
            resolveSingleMedia(patch.photoBefore, uploadedByDataUrl, 'works', `${id}-before.jpg`),
            resolveSingleMedia(patch.photoAfter, uploadedByDataUrl, 'works', `${id}-after.jpg`),
          ]);
          const resolvedMain = photo ?? uploadedPhotos?.[0];
          const nextPatch: Partial<AchievementItem> = {
            ...patch,
            ...(uploadedPhotos !== undefined ? { photos: uploadedPhotos } : {}),
            ...(resolvedMain !== undefined || 'photo' in patch ? { photo: resolvedMain } : {}),
            ...(photoBefore !== undefined || 'photoBefore' in patch ? { photoBefore } : {}),
            ...(photoAfter !== undefined || 'photoAfter' in patch ? { photoAfter } : {}),
          };
          await apiClient.updateWork(id, nextPatch);
          setState((prev) => ({
            ...prev,
            achievements: prev.achievements.map((a) => (a.id === id ? { ...a, ...nextPatch } : a)),
          }));
          try {
            const fresh = await apiClient.getMunicipalWorks();
            setState((prev) => ({
              ...prev,
              achievements: sortByCreatedDesc(fresh.works),
            }));
          } catch (refreshErr) {
            showToast(
              state.language === 'hi' ? 'कार्य सूची रीफ्रेश विफल' : 'Work Refresh Failed',
              refreshErr instanceof Error ? refreshErr.message : undefined,
              'Info'
            );
          }
          showToast(
            state.language === 'hi' ? 'कार्य अपडेट हुआ' : 'Work Updated',
            state.language === 'hi' ? 'नगरपालिका कार्य विवरण अद्यतित किया गया' : 'Municipal work updated successfully',
            'Info'
          );
        } catch (err) {
          showToast(
            state.language === 'hi' ? 'कार्य अपडेट विफल' : 'Work Update Failed',
            err instanceof Error ? err.message : undefined,
            'Info'
          );
          const fresh = await apiClient.getMunicipalWorks().catch(() => null);
          if (fresh?.works) {
            setState((prev) => ({ ...prev, achievements: fresh.works }));
          }
        }
      })();
      return;
    }
    showToast(
      state.language === 'hi' ? 'कार्य अपडेट हुआ' : 'Work Updated',
      state.language === 'hi' ? 'नगरपालिका कार्य विवरण अद्यतित किया गया' : 'Municipal work updated successfully',
      'Info'
    );
  };

  const deleteAchievement: AppContextValue['deleteAchievement'] = (id) => {
    setState((prev) => ({
      ...prev,
      achievements: prev.achievements.filter((a) => a.id !== id),
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .deleteWork(id)
        .then(() => {
          showToast(
            state.language === 'hi' ? 'कार्य हटाया गया' : 'Work Removed',
            state.language === 'hi' ? 'रिकॉर्ड हटा दिया गया है' : 'Record removed successfully',
            'Info'
          );
        })
        .catch(async (err) => {
          showToast(
            state.language === 'hi' ? 'कार्य हटाने में त्रुटि' : 'Work Delete Failed',
            err instanceof Error ? err.message : undefined,
            'Info'
          );
          const fresh = await apiClient.getMunicipalWorks().catch(() => null);
          if (fresh?.works) {
            setState((prev) => ({ ...prev, achievements: fresh.works }));
          }
        });
      return;
    }
    showToast(
      state.language === 'hi' ? 'कार्य हटाया गया' : 'Work Removed',
      state.language === 'hi' ? 'रिकॉर्ड हटा दिया गया है' : 'Record removed successfully',
      'Info'
    );
  };

  const addNews: AppContextValue['addNews'] = (item) => {
    const newId = `NEWS-${Date.now()}`;
    const createdAt = item.createdAt || new Date().toISOString();
    const newNews: NewsItem = { id: newId, createdAt, ...item };
    setState((prev) => ({
      ...prev,
      news: sortByCreatedDesc([newNews, ...prev.news]),
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void (async () => {
        try {
          const { list: uploadedPhotos, uploadedByDataUrl } = await uploadImageList(
            item.photos,
            'news',
            newId
          );
          const uploadedMain = await resolveSingleMedia(
            item.photo,
            uploadedByDataUrl,
            'news',
            `${newId}.jpg`
          );
          const photo = uploadedMain || uploadedPhotos?.[0];
          const payload = { ...item, photos: uploadedPhotos, photo };
          const res = await apiClient.addNews(payload);
          if (res.id) {
            setState((prev) => ({
              ...prev,
              news: sortByCreatedDesc(
                prev.news.map((n) =>
                  n.id === newId ? { id: res.id, createdAt, ...payload } : n
                )
              ),
            }));
          }
          try {
            const fresh = await apiClient.getCityNews();
            setState((prev) => ({
              ...prev,
              news: sortByCreatedDesc(fresh.news),
            }));
          } catch (refreshErr) {
            showToast(
              state.language === 'hi' ? 'समाचार सूची रीफ्रेश विफल' : 'News Refresh Failed',
              refreshErr instanceof Error ? refreshErr.message : undefined,
              'Info'
            );
          }
          showToast(
            state.language === 'hi' ? 'समाचार प्रकाशित' : 'News Published',
            state.language === 'hi' ? 'नगर समाचार सफलतापूर्वक प्रकाशित हुआ' : 'News article published successfully',
            'Info'
          );
        } catch (err) {
          setState((prev) => ({
            ...prev,
            news: prev.news.filter((n) => n.id !== newId),
          }));
          showToast(
            state.language === 'hi' ? 'समाचार सिंक विफल' : 'News Sync Failed',
            err instanceof Error ? err.message : undefined,
            'Info'
          );
        }
      })();
      return;
    }
    showToast(
      state.language === 'hi' ? 'समाचार प्रकाशित' : 'News Published',
      state.language === 'hi' ? 'नगर समाचार सफलतापूर्वक प्रकाशित हुआ' : 'News article published successfully',
      'Info'
    );
  };

  const updateNews: AppContextValue['updateNews'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      news: prev.news.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void (async () => {
        try {
          const { list: uploadedPhotos, uploadedByDataUrl } = await uploadImageList(
            patch.photos,
            'news',
            id
          );
          const photo = await resolveSingleMedia(patch.photo, uploadedByDataUrl, 'news', `${id}.jpg`);
          const resolvedPhoto = photo ?? uploadedPhotos?.[0];
          const nextPatch: Partial<NewsItem> = {
            ...patch,
            ...(uploadedPhotos !== undefined ? { photos: uploadedPhotos } : {}),
            ...(resolvedPhoto !== undefined || 'photo' in patch ? { photo: resolvedPhoto } : {}),
          };
          await apiClient.updateNews(id, nextPatch);
          setState((prev) => ({
            ...prev,
            news: prev.news.map((n) => (n.id === id ? { ...n, ...nextPatch } : n)),
          }));
          try {
            const fresh = await apiClient.getCityNews();
            setState((prev) => ({
              ...prev,
              news: sortByCreatedDesc(fresh.news),
            }));
          } catch (refreshErr) {
            showToast(
              state.language === 'hi' ? 'समाचार सूची रीफ्रेश विफल' : 'News Refresh Failed',
              refreshErr instanceof Error ? refreshErr.message : undefined,
              'Info'
            );
          }
          showToast(
            state.language === 'hi' ? 'समाचार अपडेट हुआ' : 'News Updated',
            state.language === 'hi' ? 'समाचार विवरण अद्यतित किया गया' : 'News article updated successfully',
            'Info'
          );
        } catch (err) {
          showToast(
            state.language === 'hi' ? 'समाचार अपडेट विफल' : 'News Update Failed',
            err instanceof Error ? err.message : undefined,
            'Info'
          );
          const fresh = await apiClient.getCityNews().catch(() => null);
          if (fresh?.news) {
            setState((prev) => ({ ...prev, news: sortByCreatedDesc(fresh.news) }));
          }
        }
      })();
      return;
    }
    showToast(
      state.language === 'hi' ? 'समाचार अपडेट हुआ' : 'News Updated',
      state.language === 'hi' ? 'समाचार विवरण अद्यतित किया गया' : 'News article updated successfully',
      'Info'
    );
  };

  const deleteNews: AppContextValue['deleteNews'] = (id) => {
    setState((prev) => ({
      ...prev,
      news: prev.news.filter((n) => n.id !== id),
    }));
    if (isLiveApiEnabled() && getTokens()) {
      void apiClient
        .deleteNews(id)
        .then(() => {
          showToast(
            state.language === 'hi' ? 'समाचार हटाया गया' : 'News Removed',
            state.language === 'hi' ? 'समाचार हटा दिया गया है' : 'News article removed successfully',
            'Info'
          );
        })
        .catch(async (err) => {
          showToast(
            state.language === 'hi' ? 'समाचार हटाने में त्रुटि' : 'Failed to Remove News',
            err instanceof Error ? err.message : undefined,
            'Info'
          );
          const fresh = await apiClient.getCityNews().catch(() => null);
          if (fresh?.news) {
            setState((prev) => ({ ...prev, news: sortByCreatedDesc(fresh.news) }));
          }
        });
      return;
    }
    showToast(
      state.language === 'hi' ? 'समाचार हटाया गया' : 'News Removed',
      state.language === 'hi' ? 'समाचार हटा दिया गया है' : 'News article removed successfully',
      'Info'
    );
  };

  const resetDemoData = () => {
    const fresh = buildInitialState();
    fresh.language = state.language;
    fresh.darkMode = state.darkMode;
    fresh.citizen.isAuthenticated = true;
    setState(fresh);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    showToast(TRANSLATIONS[state.language].resetDoneToast, undefined, 'Info');
  };

  const loggedInEmployee = useMemo(
    () => state.employees.find((e) => e.id === state.loggedInEmployeeId) || null,
    [state.employees, state.loggedInEmployeeId]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      ...state,
      t: TRANSLATIONS[state.language],
      toast,
      loggedInEmployee,
      isRefreshing,
      refreshAppData,
      dismissToast: () => setToast(null),
      showToast,
      setLanguage,
      toggleDarkMode,
      setAppMode,
      setOfficerRole,
      setActiveStaffId,
      findCitizenByMobile,
      findDeletedCitizenByMobile,
      loginCitizen,
      registerCitizen,
      recoverCitizen,
      completeOnboarding,
      signOutCitizen,
      deleteCitizenAccount,
      updateCitizenWard,
      loginEmployee,
      setAuthenticatedEmployee,
      logoutEmployee,
      createComplaint,
      assignComplaint,
      addOfficerDirective,
      startComplaintWork,
      resolveComplaint,
      rateComplaint,
      reopenComplaint,
      bookWaterTanker,
      bookJcb,
      payTaxBill,
      addLostAndFound,
      addEmployee,
      updateEmployee,
      deleteEmployee,
      addNotice,
      updateNotice,
      deleteNotice,
      updateTempleFeed,
      updateGarbageRoute,
      addContact,
      updateContact,
      deleteContact,
      updateWardDirectoryEntry,
      updateHelpline,
      addAchievement,
      updateAchievement,
      deleteAchievement,
      addNews,
      updateNews,
      deleteNews,
      markAllNotificationsRead,
      markNotificationRead,
      resetDemoData,
    }),
    [state, toast, loggedInEmployee, isRefreshing]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
