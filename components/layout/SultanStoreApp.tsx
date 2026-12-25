'use client';

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AuthProvider, useAuth } from '@/lib/auth/context';
import { StoreProvider, useStore } from '@/lib/store/context';
import {
  getNotificationPermissionState,
  getSavedLocalFcmToken,
  isFcmConfigured,
  registerDeviceForFcm,
  subscribeForegroundFcm,
} from '@/lib/firebase/client';
import { DesktopTopBar, MobileBottomNav } from './NavigationShell';
import { HomeView } from '../storefront/HomeView';
import { ProductsView } from '../storefront/ProductsView';
import { ProductDetailView } from '../storefront/ProductDetailView';
import { CheckoutView } from '../checkout/CheckoutView';
import { UploadProofView } from '../checkout/UploadProofView';
import { OrdersListView } from '../orders/OrdersListView';
import { OrderDetailView } from '../orders/OrderDetailView';
import { TrackOrderView } from '../orders/TrackOrderView';
import { AccountView } from '../auth/AccountView';
import { AdminPanelView } from '../admin/AdminPanelView';
import { AuthView } from '../auth/AuthView';
import { GlobalModals } from './GlobalModals';
import { PwaInstallPrompt } from './PwaInstallPrompt';
import { StoreFooter } from './StoreFooter';
import type { ActiveScreen, AuthMode, RobuxProduct } from '@/lib/types';

function SultanStoreShell() {
  const { user, isAuthenticated, isAdmin, loading: authLoading } = useAuth();
  const { screen, profile, showToast, refreshStore, goAdmin } = useStore();

  const showToastRef = useRef(showToast);
  const refreshStoreRef = useRef(refreshStore);
  const syncedUserRef = useRef<string | null>(null);

  useEffect(() => {
    showToastRef.current = showToast;
    refreshStoreRef.current = refreshStore;
  }, [showToast, refreshStore]);

  // Listen to foreground FCM notifications while tab is open
  useEffect(() => {
    if (!isAuthenticated || !isFcmConfigured()) return;
    let disposed = false;
    let unsubscribe: (() => void) | null = null;

    void subscribeForegroundFcm((msg) => {
      const toastText = msg.body ? `${msg.title}: ${msg.body}` : msg.title;
      showToastRef.current(toastText, 'info');
      if (
        msg.eventType === 'new_order' ||
        msg.eventType === 'proof_uploaded' ||
        msg.eventType === 'order_status'
      ) {
        void refreshStoreRef.current();
      }
    }).then((unsub) => {
      if (disposed) {
        unsub();
      } else {
        unsubscribe = unsub;
      }
    });

    return () => {
      disposed = true;
      unsubscribe?.();
    };
  }, [isAuthenticated]);

  // Silently re-associate this device's FCM token when user logs in / switches role
  useEffect(() => {
    if (!isAuthenticated || !user?.id || !isFcmConfigured()) {
      syncedUserRef.current = null;
      return;
    }
    if (syncedUserRef.current === user.id) return;
    if (
      getNotificationPermissionState() === 'granted' &&
      getSavedLocalFcmToken()
    ) {
      syncedUserRef.current = user.id;
      void registerDeviceForFcm({
        orderAlerts: profile.notificationsEnabled,
        promoAlerts: profile.promoAlertsEnabled,
      });
    }
  }, [
    isAuthenticated,
    user?.id,
    profile.notificationsEnabled,
    profile.promoAlertsEnabled,
  ]);

  // Dedicated Admin Workspace: Admin accounts stay strictly in Panel Admin (or inspecting an order)
  useEffect(() => {
    if (authLoading || !isAdmin) return;
    if (screen !== 'admin' && screen !== 'order-detail') {
      goAdmin();
    }
  }, [authLoading, goAdmin, isAdmin, screen]);

  const isAdminScreen = screen === 'admin' || (isAdmin && screen === 'order-detail');

  return (
    <div className="min-h-dvh flex flex-col">
      <DesktopTopBar />

      <main
        className={`flex-1 w-full mx-auto px-4 sm:px-6 ${
          isAdminScreen
            ? 'max-w-7xl pt-4 md:pt-6'
            : 'max-w-6xl pt-3 md:pt-7'
        }`}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={screen}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {screen === 'home' && <HomeView />}
            {screen === 'products' && <ProductsView />}
            {screen === 'product-detail' && <ProductDetailView />}
            {screen === 'checkout' && <CheckoutView />}
            {screen === 'upload-proof' && <UploadProofView />}
            {screen === 'orders' && <OrdersListView />}
            {screen === 'order-detail' && <OrderDetailView />}
            {screen === 'track' && <TrackOrderView />}
            {screen === 'account' && <AccountView />}
            {screen === 'admin' && <AdminPanelView />}
            {screen === 'auth' && <AuthView />}
          </motion.div>
        </AnimatePresence>
      </main>

      {!isAdminScreen && screen !== 'auth' && <StoreFooter />}

      <MobileBottomNav />
      <GlobalModals />
      <PwaInstallPrompt />
    </div>
  );
}

export function SultanStoreApp({
  initialScreen = 'home',
  initialTrackQuery = '',
  initialAuthMode = 'login',
  initialProducts = [],
  initialSelectedProductId,
}: {
  initialScreen?: ActiveScreen;
  initialTrackQuery?: string;
  initialAuthMode?: AuthMode;
  initialProducts?: RobuxProduct[];
  initialSelectedProductId?: string;
} = {}) {
  return (
    <AuthProvider>
      <StoreProvider
        initialScreen={initialScreen}
        initialTrackQuery={initialTrackQuery}
        initialAuthMode={initialAuthMode}
        initialProducts={initialProducts}
        initialSelectedProductId={initialSelectedProductId}
      >
        <SultanStoreShell />
      </StoreProvider>
    </AuthProvider>
  );
}
