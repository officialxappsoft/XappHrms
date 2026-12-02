'use client';
import { useCallback, useState } from 'react';
import SplashScreen from './SplashScreen';
import PwaManager from './PwaManager';

export default function AppShell({ children }) {
  const [splashDone, setSplashDone] = useState(false);
  const handleFinish = useCallback(() => setSplashDone(true), []);

  return (
    <PwaManager showBanner={splashDone}>
      <SplashScreen onFinish={handleFinish} />
      {children}
    </PwaManager>
  );
}
