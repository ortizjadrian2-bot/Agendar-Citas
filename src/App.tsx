import { AnimatePresence, motion } from 'motion/react';
import { DemoFloatingBar } from './components/DemoFloatingBar';
import { AppProvider, useApp } from './context/AppContext';
import { AdminPanelScreen } from './screens/AdminPanelScreen';
import { BookingLandingScreen } from './screens/BookingLandingScreen';
import { CreateBusinessScreen } from './screens/CreateBusinessScreen';
import { MagicPassScreen } from './screens/MagicPassScreen';

function AppShell() {
  const { route } = useApp();

  const screenKey =
    route.screen === 'booking'
      ? `booking-${route.slug}-${route.rescheduleToken ?? 'new'}`
      : route.screen === 'magic'
        ? `magic-${route.token}`
        : route.screen;

  return (
    <div className="min-h-dvh text-[#F5F5F7] relative">
      <AnimatePresence mode="wait">
        <motion.div
          key={screenKey}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        >
          {route.screen === 'crear' && <CreateBusinessScreen />}
          {route.screen === 'admin' && <AdminPanelScreen />}
          {route.screen === 'booking' && (
            <BookingLandingScreen rescheduleToken={route.rescheduleToken} />
          )}
          {route.screen === 'magic' && <MagicPassScreen token={route.token} />}
        </motion.div>
      </AnimatePresence>

      <DemoFloatingBar />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
