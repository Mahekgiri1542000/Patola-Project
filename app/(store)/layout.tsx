import { CartProvider } from "@/components/cart/CartProvider";
import { Header } from "@/components/store/Header";
import { Footer } from "@/components/store/Footer";
import { MotionRoot } from "@/components/motion/MotionRoot";
import { ScrollProgress } from "@/components/motion/ScrollProgress";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { PrefsProvider } from "@/components/prefs/PrefsProvider";
import { LocaleSwitcher } from "@/components/prefs/LocaleSwitcher";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { getDict, getLanguages, getPrefs } from "@/lib/prefs";
import { getCurrentUser } from "@/lib/auth";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const prefs = await getPrefs();
  const [dict, languages, user] = await Promise.all([getDict(prefs.lang), getLanguages(), getCurrentUser()]);
  return (
    <PrefsProvider initial={prefs} dict={dict} languages={languages}>
      <CartProvider>
        <MotionRoot />
        <ScrollProgress />
        <Header />
        <main>{children}</main>
        <Footer />
        <CartDrawer />
        <LocaleSwitcher />
        <ChatWidget signedIn={!!user} />
      </CartProvider>
    </PrefsProvider>
  );
}
