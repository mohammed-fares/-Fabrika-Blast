import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  DEFAULT_ADMIN_SETTINGS,
  DEFAULT_BEFORE_AFTER_PAIRS,
  DEFAULT_GALLERY,
  DEFAULT_SERVICES,
  DEFAULT_SITE_CONFIG,
  DEFAULT_SOCIAL_INTEGRATIONS,
} from '../data/defaults';
import { getApiUrl } from '../lib/apiBase';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  signOutAdmin,
  testConnection,
} from '../lib/firebase';
import {
  AdminSettings,
  AiCampaignRecord,
  BeforeAfterPair,
  BookingRecord,
  GalleryItem,
  Language,
  ServicePackage,
  SiteConfig,
  SocialIntegrationConfig,
  SocialPostRecord,
} from '../types/platform';

interface AuthStatusInfo {
  hasPasswordConfigured: boolean;
  usingEnvPasscode: boolean;
}

interface PlatformContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  authReady: boolean;
  authStatus: AuthStatusInfo;
  user: User | null;
  isFirebaseAdmin: boolean;
  isAdmin: boolean;
  firestoreConnected: boolean;
  isLoadingPublic: boolean;
  isLoadingAdmin: boolean;
  isSeededInDb: boolean;
  siteConfig: SiteConfig;
  services: ServicePackage[];
  gallery: GalleryItem[];
  beforeAfterPairs: BeforeAfterPair[];
  bookings: BookingRecord[];
  adminSettings: AdminSettings;
  aiCampaigns: AiCampaignRecord[];
  socialIntegrations: SocialIntegrationConfig;
  socialPosts: SocialPostRecord[];
  refreshPublicData: () => Promise<void>;
  refreshAdminData: (overrideToken?: string | null) => Promise<void>;
  bootstrapAdminPassword: (password: string) => Promise<void>;
  loginWithPassword: (password: string) => Promise<void>;
  changeAdminPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logoutAdmin: () => Promise<void>;
  getAuthToken: () => Promise<string | null>;
  seedDefaultData: () => Promise<void>;
  saveSiteConfig: (next: SiteConfig) => Promise<void>;
  saveService: (service: ServicePackage) => Promise<void>;
  removeService: (serviceId: string) => Promise<void>;
  saveGalleryItem: (item: GalleryItem) => Promise<void>;
  removeGalleryItem: (itemId: string) => Promise<void>;
  saveBeforeAfterPair: (pair: BeforeAfterPair) => Promise<void>;
  removeBeforeAfterPair: (pairId: string) => Promise<void>;
  createBooking: (booking: Omit<BookingRecord, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateBooking: (
    bookingId: string,
    patch: Partial<
      Pick<
        BookingRecord,
        | 'status'
        | 'paymentStatus'
        | 'paymentMethod'
        | 'paymentReference'
        | 'depositAmountEgp'
        | 'quotedPriceEgp'
        | 'loyaltyStampCount'
        | 'preferredWindow'
        | 'notes'
      >
    >
  ) => Promise<void>;
  removeBooking: (bookingId: string) => Promise<void>;
  saveAdminSettings: (settings: AdminSettings) => Promise<void>;
  saveSocialIntegrations: (integrations: SocialIntegrationConfig) => Promise<void>;
  addSocialPostRecord: (post: SocialPostRecord) => Promise<void>;
  saveAiCampaign: (campaign: Omit<AiCampaignRecord, 'id' | 'createdBy' | 'createdAt'>) => Promise<void>;
  removeAiCampaign: (campaignId: string) => Promise<void>;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `id-${Date.now()}`;
}

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('fb_lang');
      if (saved === 'en' || saved === 'ar') return saved;
    }
    return 'ar';
  });

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('fb_lang', lang);
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    }
  }, [language]);

  const [authReady, setAuthReady] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatusInfo>({
    hasPasswordConfigured: false,
    usingEnvPasscode: false,
  });
  const [user, setUser] = useState<User | null>(null);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  // Bearer token held strictly in React state memory (never localStorage/sessionStorage)
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(null);

  const [firestoreConnected, setFirestoreConnected] = useState(true);
  const [isLoadingPublic, setIsLoadingPublic] = useState(true);
  const [isLoadingAdmin, setIsLoadingAdmin] = useState(false);
  const [isSeededInDb, setIsSeededInDb] = useState(false);

  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [services, setServices] = useState<ServicePackage[]>(DEFAULT_SERVICES);
  const [gallery, setGallery] = useState<GalleryItem[]>(DEFAULT_GALLERY);
  const [beforeAfterPairs, setBeforeAfterPairs] = useState<BeforeAfterPair[]>(DEFAULT_BEFORE_AFTER_PAIRS);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [adminSettings, setAdminSettings] = useState<AdminSettings>(DEFAULT_ADMIN_SETTINGS);
  const [aiCampaigns, setAiCampaigns] = useState<AiCampaignRecord[]>([]);
  const [socialIntegrations, setSocialIntegrations] = useState<SocialIntegrationConfig>(
    DEFAULT_SOCIAL_INTEGRATIONS
  );
  const [socialPosts, setSocialPosts] = useState<SocialPostRecord[]>([]);

  const isAdmin = Boolean(adminSessionToken) || isFirebaseAdmin;

  const checkAdminRole = useCallback(async (currentUser: User | null): Promise<boolean> => {
    if (!currentUser || !currentUser.emailVerified) return false;
    if (currentUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      return true;
    }
    try {
      const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
      return adminDoc.exists();
    } catch {
      return false;
    }
  }, []);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const resp = await fetch(getApiUrl('/api/admin/auth-status'));
      if (resp.ok) {
        const data = (await resp.json()) as AuthStatusInfo;
        setAuthStatus(data);
      }
    } catch {
      // ignore offline
    }
  }, []);

  const getAuthToken = useCallback(async (): Promise<string | null> => {
    if (adminSessionToken) return adminSessionToken;
    if (auth.currentUser) {
      return auth.currentUser.getIdToken();
    }
    return null;
  }, [adminSessionToken]);

  const syncServerAdminState = useCallback(
    async (
      partial: Partial<{
        seeded: boolean;
        siteConfig: SiteConfig;
        services: ServicePackage[];
        gallery: GalleryItem[];
        beforeAfterPairs: BeforeAfterPair[];
        adminSettings: AdminSettings;
        aiCampaigns: AiCampaignRecord[];
        socialIntegrations: SocialIntegrationConfig;
        socialPosts: SocialPostRecord[];
        bookings: BookingRecord[];
      }>,
      overrideToken?: string | null
    ) => {
      const token = overrideToken || (await getAuthToken());
      if (!token) return;
      try {
        await fetch(getApiUrl('/api/admin/state'), {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(partial),
        });
      } catch {
        // non-blocking fallback
      }
    },
    [getAuthToken]
  );

  const refreshPublicData = useCallback(async () => {
    setIsLoadingPublic(true);
    try {
      // 1. Check server-side store first
      let serverHasData = false;
      try {
        const resp = await fetch(getApiUrl('/api/public/state'));
        if (resp.ok) {
          const data = (await resp.json()) as {
            seeded?: boolean;
            siteConfig?: Partial<SiteConfig> | null;
            services?: ServicePackage[] | null;
            gallery?: GalleryItem[] | null;
            beforeAfterPairs?: BeforeAfterPair[] | null;
          };
          if (data.seeded) {
            serverHasData = true;
            setIsSeededInDb(true);
          }
          if (data.siteConfig) {
            setSiteConfig({ ...DEFAULT_SITE_CONFIG, ...data.siteConfig });
          }
          if (Array.isArray(data.services) && data.services.length > 0) {
            setServices(data.services);
          }
          if (Array.isArray(data.gallery) && data.gallery.length > 0) {
            setGallery(data.gallery);
          }
          if (Array.isArray(data.beforeAfterPairs) && data.beforeAfterPairs.length > 0) {
            setBeforeAfterPairs(data.beforeAfterPairs);
          }
        }
      } catch {
        // fallback to embedded static export state / Firestore / defaults
      }

      if (!serverHasData && typeof window !== 'undefined') {
        const staticState = (window as unknown as {
          __FABRIKA_STATIC_STATE__?: {
            seeded?: boolean;
            siteConfig?: Partial<SiteConfig> | null;
            services?: ServicePackage[] | null;
            gallery?: GalleryItem[] | null;
            beforeAfterPairs?: BeforeAfterPair[] | null;
          };
        }).__FABRIKA_STATIC_STATE__;
        if (staticState) {
          serverHasData = true;
          setIsSeededInDb(Boolean(staticState.seeded ?? true));
          if (staticState.siteConfig) {
            setSiteConfig({ ...DEFAULT_SITE_CONFIG, ...staticState.siteConfig });
          }
          if (Array.isArray(staticState.services) && staticState.services.length > 0) {
            setServices(staticState.services);
          }
          if (Array.isArray(staticState.gallery) && staticState.gallery.length > 0) {
            setGallery(staticState.gallery);
          }
          if (Array.isArray(staticState.beforeAfterPairs) && staticState.beforeAfterPairs.length > 0) {
            setBeforeAfterPairs(staticState.beforeAfterPairs);
          }
        }
      }

      // 2. Also inspect Firestore public collections if configured
      if (!serverHasData) {
        const configSnap = await getDoc(doc(db, 'site_config', 'main'));
        if (configSnap.exists()) {
          setIsSeededInDb(true);
          const data = configSnap.data() as Partial<SiteConfig>;
          setSiteConfig({ ...DEFAULT_SITE_CONFIG, ...data });
        }

        const servicesSnap = await getDocs(query(collection(db, 'services'), orderBy('sortOrder', 'asc'), limit(25)));
        if (!servicesSnap.empty) {
          const list = servicesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServicePackage, 'id'>) }));
          setServices(list);
        }

        const gallerySnap = await getDocs(query(collection(db, 'gallery'), orderBy('sortOrder', 'asc'), limit(30)));
        if (!gallerySnap.empty) {
          const list = gallerySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryItem, 'id'>) }));
          setGallery(list);
        }
      }
    } catch (err) {
      console.error('Public data fetch notice:', err);
    } finally {
      setIsLoadingPublic(false);
    }
  }, []);

  const refreshAdminData = useCallback(
    async (overrideToken?: string | null) => {
      const token = overrideToken || adminSessionToken || (auth.currentUser ? await auth.currentUser.getIdToken() : null);
      if (!token) return;

      setIsLoadingAdmin(true);
      try {
        // 1. Load server-side admin store (bookings, integrations, social posts, AI campaigns, settings)
        let serverBookings: BookingRecord[] = [];
        let serverCampaigns: AiCampaignRecord[] = [];
        try {
          const resp = await fetch(getApiUrl('/api/admin/state'), {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (resp.ok) {
            const store = (await resp.json()) as {
              siteConfig?: Partial<SiteConfig>;
              services?: ServicePackage[];
              gallery?: GalleryItem[];
              beforeAfterPairs?: BeforeAfterPair[];
              adminSettings?: Partial<AdminSettings>;
              socialIntegrations?: Partial<SocialIntegrationConfig>;
              socialPosts?: SocialPostRecord[];
              aiCampaigns?: AiCampaignRecord[];
              bookings?: BookingRecord[];
            };
            if (store.siteConfig) setSiteConfig({ ...DEFAULT_SITE_CONFIG, ...store.siteConfig });
            if (Array.isArray(store.services) && store.services.length > 0) setServices(store.services);
            if (Array.isArray(store.gallery) && store.gallery.length > 0) setGallery(store.gallery);
            if (Array.isArray(store.beforeAfterPairs) && store.beforeAfterPairs.length > 0) {
              setBeforeAfterPairs(store.beforeAfterPairs);
            }
            if (store.adminSettings) {
              setAdminSettings({ ...DEFAULT_ADMIN_SETTINGS, ...store.adminSettings });
            }
            if (store.socialIntegrations) {
              setSocialIntegrations({ ...DEFAULT_SOCIAL_INTEGRATIONS, ...store.socialIntegrations });
            }
            if (Array.isArray(store.socialPosts)) {
              setSocialPosts(store.socialPosts);
            }
            if (Array.isArray(store.aiCampaigns)) {
              serverCampaigns = store.aiCampaigns;
            }
            if (Array.isArray(store.bookings)) {
              serverBookings = store.bookings;
            }
          }
        } catch {
          // ignore
        }

        // 2. If signed into Firebase Google Admin, also read Firestore collections and merge uniquely
        if (auth.currentUser && isFirebaseAdmin) {
          try {
            const bookingsSnap = await getDocs(
              query(collection(db, 'bookings'), orderBy('createdAt', 'desc'), limit(100))
            );
            const fbBookings = bookingsSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<BookingRecord, 'id'>),
            }));
            const mergedMap = new Map<string, BookingRecord>();
            for (const b of serverBookings) mergedMap.set(b.id, b);
            for (const b of fbBookings) mergedMap.set(b.id, b);
            serverBookings = Array.from(mergedMap.values());

            const settingsSnap = await getDoc(doc(db, 'admin_settings', 'operations'));
            if (settingsSnap.exists()) {
              const data = settingsSnap.data() as Partial<AdminSettings>;
              setAdminSettings((prev) => ({ ...prev, ...data }));
            }

            const campaignsSnap = await getDocs(
              query(collection(db, 'ai_campaigns'), orderBy('createdAt', 'desc'), limit(40))
            );
            const fbCampaigns = campaignsSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<AiCampaignRecord, 'id'>),
            }));
            const campMap = new Map<string, AiCampaignRecord>();
            for (const c of serverCampaigns) campMap.set(c.id, c);
            for (const c of fbCampaigns) campMap.set(c.id, c);
            serverCampaigns = Array.from(campMap.values());
          } catch {
            // Firestore read optional if password-admin only
          }
        }

        setBookings(serverBookings);
        setAiCampaigns(serverCampaigns);
      } finally {
        setIsLoadingAdmin(false);
      }
    },
    [adminSessionToken, isFirebaseAdmin]
  );

  useEffect(() => {
    testConnection().then((ok) => setFirestoreConnected(ok));
    fetchAuthStatus();
    refreshPublicData();

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      const adminStatus = await checkAdminRole(nextUser);
      setIsFirebaseAdmin(adminStatus);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [checkAdminRole, fetchAuthStatus, refreshPublicData]);

  useEffect(() => {
    if (authReady && isAdmin) {
      refreshAdminData();
    } else if (authReady && !isAdmin) {
      setBookings([]);
      setAiCampaigns([]);
    }
  }, [authReady, isAdmin, refreshAdminData]);

  const bootstrapAdminPassword = useCallback(
    async (password: string) => {
      const resp = await fetch(getApiUrl('/api/admin/bootstrap-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await resp.json()) as { token?: string; error?: string };
      if (!resp.ok || !data.token) {
        throw new Error(data.error || 'تعذر إنشاء كلمة سر الإدارة.');
      }
      setAdminSessionToken(data.token);
      setAuthStatus({ hasPasswordConfigured: true, usingEnvPasscode: false });
      await refreshAdminData(data.token);
    },
    [refreshAdminData]
  );

  const loginWithPassword = useCallback(
    async (password: string) => {
      const resp = await fetch(getApiUrl('/api/admin/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await resp.json()) as { token?: string; error?: string };
      if (!resp.ok || !data.token) {
        throw new Error(data.error || 'كلمة السر غير صحيحة.');
      }
      setAdminSessionToken(data.token);
      await refreshAdminData(data.token);
    },
    [refreshAdminData]
  );

  const changeAdminPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const token = await getAuthToken();
      if (!token) throw new Error('يرجى تسجيل الدخول أولاً.');
      const resp = await fetch(getApiUrl('/api/admin/change-password'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await resp.json()) as { ok?: boolean; token?: string; error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'تعذر تغيير كلمة السر.');
      }
      if (data.token) {
        setAdminSessionToken(data.token);
      }
      setAuthStatus({ hasPasswordConfigured: true, usingEnvPasscode: false });
    },
    [getAuthToken]
  );

  const logoutAdmin = useCallback(async () => {
    setAdminSessionToken(null);
    if (auth.currentUser) {
      await signOutAdmin();
    }
  }, []);

  const saveSiteConfig = useCallback(
    async (next: SiteConfig) => {
      setSiteConfig(next);
      setIsSeededInDb(true);
      await syncServerAdminState({ seeded: true, siteConfig: next });

      if (auth.currentUser && isFirebaseAdmin) {
        try {
          await setDoc(doc(db, 'site_config', 'main'), {
            ...next,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // ignore if password-only admin
        }
      }
    },
    [isFirebaseAdmin, syncServerAdminState]
  );

  const saveService = useCallback(
    async (service: ServicePackage) => {
      const id = sanitizeId(service.id);
      const updated = { ...service, id };
      let nextList: ServicePackage[] = [];
      setServices((prev) => {
        const exists = prev.some((s) => s.id === id);
        const raw = exists ? prev.map((s) => (s.id === id ? updated : s)) : [...prev, updated];
        nextList = raw.sort((a, b) => a.sortOrder - b.sortOrder);
        return nextList;
      });
      await syncServerAdminState({ seeded: true, services: nextList.length ? nextList : [...services, updated] });

      if (auth.currentUser && isFirebaseAdmin) {
        try {
          await setDoc(doc(db, 'services', id), { ...updated, updatedAt: serverTimestamp() });
        } catch {
          // ignore
        }
      }
    },
    [isFirebaseAdmin, services, syncServerAdminState]
  );

  const removeService = useCallback(
    async (serviceId: string) => {
      const id = sanitizeId(serviceId);
      const nextList = services.filter((s) => s.id !== id);
      setServices(nextList);
      await syncServerAdminState({ services: nextList });

      if (auth.currentUser && isFirebaseAdmin) {
        try {
          await deleteDoc(doc(db, 'services', id));
        } catch {
          // ignore
        }
      }
    },
    [isFirebaseAdmin, services, syncServerAdminState]
  );

  const saveGalleryItem = useCallback(
    async (item: GalleryItem) => {
      const id = sanitizeId(item.id);
      const updated = { ...item, id };
      const exists = gallery.some((g) => g.id === id);
      const nextList = (exists ? gallery.map((g) => (g.id === id ? updated : g)) : [...gallery, updated]).sort(
        (a, b) => a.sortOrder - b.sortOrder
      );
      setGallery(nextList);
      await syncServerAdminState({ seeded: true, gallery: nextList });

      if (auth.currentUser && isFirebaseAdmin) {
        try {
          await setDoc(doc(db, 'gallery', id), { ...updated, updatedAt: serverTimestamp() });
        } catch {
          // ignore
        }
      }
    },
    [gallery, isFirebaseAdmin, syncServerAdminState]
  );

  const removeGalleryItem = useCallback(
    async (itemId: string) => {
      const id = sanitizeId(itemId);
      const nextList = gallery.filter((g) => g.id !== id);
      setGallery(nextList);
      await syncServerAdminState({ gallery: nextList });

      if (auth.currentUser && isFirebaseAdmin) {
        try {
          await deleteDoc(doc(db, 'gallery', id));
        } catch {
          // ignore
        }
      }
    },
    [gallery, isFirebaseAdmin, syncServerAdminState]
  );

  const saveBeforeAfterPair = useCallback(
    async (pair: BeforeAfterPair) => {
      const id = sanitizeId(pair.id);
      const updated = { ...pair, id };
      const exists = beforeAfterPairs.some((p) => p.id === id);
      const nextList = (
        exists ? beforeAfterPairs.map((p) => (p.id === id ? updated : p)) : [...beforeAfterPairs, updated]
      ).sort((a, b) => a.sortOrder - b.sortOrder);
      setBeforeAfterPairs(nextList);
      await syncServerAdminState({ seeded: true, beforeAfterPairs: nextList });
    },
    [beforeAfterPairs, syncServerAdminState]
  );

  const removeBeforeAfterPair = useCallback(
    async (pairId: string) => {
      const id = sanitizeId(pairId);
      const nextList = beforeAfterPairs.filter((p) => p.id !== id);
      setBeforeAfterPairs(nextList);
      await syncServerAdminState({ beforeAfterPairs: nextList });
    },
    [beforeAfterPairs, syncServerAdminState]
  );

  const createBooking = useCallback(
    async (booking: Omit<BookingRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
      const id = sanitizeId(`bk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
      const localRecord: BookingRecord = {
        ...booking,
        id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // 1. Always save via server store so Password Admin sees every booking immediately
      try {
        await fetch(getApiUrl('/api/public/bookings'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(localRecord),
        });
      } catch {
        // non-blocking
      }

      // 2. Also save to Firestore (public create rule)
      try {
        await setDoc(doc(db, 'bookings', id), {
          referenceCode: booking.referenceCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 30),
          customerName: booking.customerName.trim().slice(0, 100),
          phone: booking.phone.trim().slice(0, 24),
          clientType: booking.clientType,
          vehicleModel: booking.vehicleModel.trim().slice(0, 120),
          area: booking.area.trim().slice(0, 100),
          serviceId: booking.serviceId.trim().slice(0, 100),
          serviceTitle: booking.serviceTitle.trim().slice(0, 120),
          preferredWindow: booking.preferredWindow.trim().slice(0, 80),
          notes: (booking.notes || '').trim().slice(0, 500),
          status: 'waitlist',
          paymentMethod: booking.paymentMethod,
          paymentStatus: booking.paymentMethod === 'cash_on_site' ? 'unpaid' : 'pending_verification',
          paymentReference: (booking.paymentReference || '').trim().slice(0, 120),
          depositAmountEgp: Math.max(0, Math.min(50000, Number(booking.depositAmountEgp) || 0)),
          quotedPriceEgp: Math.max(0, Math.min(500000, Number(booking.quotedPriceEgp) || 0)),
          loyaltyStampCount: Number(booking.loyaltyStampCount) || 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore if Firestore offline
      }

      if (isAdmin) {
        setBookings((prev) => [localRecord, ...prev]);
      }
      return id;
    },
    [isAdmin]
  );

  const updateBooking = useCallback(
    async (
      bookingId: string,
      patch: Partial<
        Pick<
          BookingRecord,
          | 'status'
          | 'paymentStatus'
          | 'paymentMethod'
          | 'paymentReference'
          | 'depositAmountEgp'
          | 'quotedPriceEgp'
          | 'loyaltyStampCount'
          | 'preferredWindow'
          | 'notes'
        >
      >
    ) => {
      const id = sanitizeId(bookingId);
      const nextBookings = bookings.map((b) =>
        b.id === id ? { ...b, ...patch, updatedAt: new Date().toISOString() } : b
      );
      setBookings(nextBookings);
      await syncServerAdminState({ bookings: nextBookings });

      if (auth.currentUser && isFirebaseAdmin) {
        try {
          await updateDoc(doc(db, 'bookings', id), { ...patch, updatedAt: serverTimestamp() });
        } catch {
          // ignore
        }
      }
    },
    [bookings, isFirebaseAdmin, syncServerAdminState]
  );

  const removeBooking = useCallback(
    async (bookingId: string) => {
      const id = sanitizeId(bookingId);
      const nextBookings = bookings.filter((b) => b.id !== id);
      setBookings(nextBookings);
      await syncServerAdminState({ bookings: nextBookings });

      if (auth.currentUser && isFirebaseAdmin) {
        try {
          await deleteDoc(doc(db, 'bookings', id));
        } catch {
          // ignore
        }
      }
    },
    [bookings, isFirebaseAdmin, syncServerAdminState]
  );

  const saveAdminSettings = useCallback(
    async (settings: AdminSettings) => {
      setAdminSettings(settings);
      await syncServerAdminState({ adminSettings: settings });

      if (auth.currentUser && isFirebaseAdmin) {
        try {
          await setDoc(doc(db, 'admin_settings', 'operations'), {
            ...settings,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // ignore
        }
      }
    },
    [isFirebaseAdmin, syncServerAdminState]
  );

  const saveSocialIntegrations = useCallback(
    async (integrations: SocialIntegrationConfig) => {
      setSocialIntegrations(integrations);
      await syncServerAdminState({ socialIntegrations: integrations });
    },
    [syncServerAdminState]
  );

  const addSocialPostRecord = useCallback(
    async (post: SocialPostRecord) => {
      const next = [post, ...socialPosts].slice(0, 100);
      setSocialPosts(next);
      await syncServerAdminState({ socialPosts: next });
    },
    [socialPosts, syncServerAdminState]
  );

  const saveAiCampaign = useCallback(
    async (campaign: Omit<AiCampaignRecord, 'id' | 'createdBy' | 'createdAt'>) => {
      const id = sanitizeId(`ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
      const record: AiCampaignRecord = {
        ...campaign,
        id,
        createdBy: auth.currentUser?.uid || 'password-admin',
        createdAt: new Date().toISOString(),
      };
      const nextList = [record, ...aiCampaigns].slice(0, 60);
      setAiCampaigns(nextList);
      await syncServerAdminState({ aiCampaigns: nextList });

      if (auth.currentUser && isFirebaseAdmin) {
        try {
          await setDoc(doc(db, 'ai_campaigns', id), {
            ...record,
            createdAt: serverTimestamp(),
          });
        } catch {
          // ignore
        }
      }
    },
    [aiCampaigns, isFirebaseAdmin, syncServerAdminState]
  );

  const removeAiCampaign = useCallback(
    async (campaignId: string) => {
      const id = sanitizeId(campaignId);
      const nextList = aiCampaigns.filter((c) => c.id !== id);
      setAiCampaigns(nextList);
      await syncServerAdminState({ aiCampaigns: nextList });

      if (auth.currentUser && isFirebaseAdmin) {
        try {
          await deleteDoc(doc(db, 'ai_campaigns', id));
        } catch {
          // ignore
        }
      }
    },
    [aiCampaigns, isFirebaseAdmin, syncServerAdminState]
  );

  const seedDefaultData = useCallback(async () => {
    setIsSeededInDb(true);
    await syncServerAdminState({
      seeded: true,
      siteConfig: DEFAULT_SITE_CONFIG,
      services: DEFAULT_SERVICES,
      gallery: DEFAULT_GALLERY,
      beforeAfterPairs: DEFAULT_BEFORE_AFTER_PAIRS,
      adminSettings: DEFAULT_ADMIN_SETTINGS,
      socialIntegrations: DEFAULT_SOCIAL_INTEGRATIONS,
    });
    if (auth.currentUser && isFirebaseAdmin) {
      await saveSiteConfig(DEFAULT_SITE_CONFIG);
      for (const s of DEFAULT_SERVICES) await saveService(s);
      for (const g of DEFAULT_GALLERY) await saveGalleryItem(g);
      await saveAdminSettings(DEFAULT_ADMIN_SETTINGS);
    }
    await refreshPublicData();
  }, [
    isFirebaseAdmin,
    refreshPublicData,
    saveAdminSettings,
    saveGalleryItem,
    saveService,
    saveSiteConfig,
    syncServerAdminState,
  ]);

  return (
    <PlatformContext.Provider
      value={{
        language,
        setLanguage,
        authReady,
        authStatus,
        user,
        isFirebaseAdmin,
        isAdmin,
        firestoreConnected,
        isLoadingPublic,
        isLoadingAdmin,
        isSeededInDb,
        siteConfig,
        services,
        gallery,
        beforeAfterPairs,
        bookings,
        adminSettings,
        aiCampaigns,
        socialIntegrations,
        socialPosts,
        refreshPublicData,
        refreshAdminData,
        bootstrapAdminPassword,
        loginWithPassword,
        changeAdminPassword,
        logoutAdmin,
        getAuthToken,
        seedDefaultData,
        saveSiteConfig,
        saveService,
        removeService,
        saveGalleryItem,
        removeGalleryItem,
        saveBeforeAfterPair,
        removeBeforeAfterPair,
        createBooking,
        updateBooking,
        removeBooking,
        saveAdminSettings,
        saveSocialIntegrations,
        addSocialPostRecord,
        saveAiCampaign,
        removeAiCampaign,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
