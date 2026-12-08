import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import ScrollToTop from './components/layout/ScrollToTop';

// Pages
import Home from './pages/Home/Home';
import Registration from './pages/Registration/Registration';
import Activities from './pages/Activities/Activities';
import About from './pages/About/About';
import Merch from './pages/Merch/Merch';
import TicketVerification from './pages/TicketVerification/TicketVerification';
import PreOrderMenu from './pages/PreOrderMenu/PreOrderMenu';
import ConfirmAttendance from './pages/ConfirmAttendance/ConfirmAttendance';

function AppContent() {
  const location = useLocation();
  const isTicketPage = location.pathname.startsWith('/ticket/');
  const isPreorderPage = location.pathname.startsWith('/menu-preorden');
  const isConfirmPage = location.pathname.startsWith('/confirmar-asistencia');
  const hideLayout = isTicketPage || isPreorderPage || isConfirmPage;

  // Dinamismo global: Scroll Reveal suave en secciones y tarjetas al entrar en pantalla
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const selectors = [
      'section',
      '.speaker-card',
      '.activity-card',
      '.faq-item',
      '.vm-card',
      '.team-card',
      '.pre-reg-card',
      '.ig-native-card'
    ].join(', ');

    const nodes = Array.from(document.querySelectorAll(selectors));
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('reveal-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );

    nodes.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.92) {
        el.classList.add('reveal-ready');
        observer.observe(el);
      }
    });

    return () => observer.disconnect();
  }, [location.pathname]);

  return (
    <div className="app-container w-full min-h-screen flex flex-col font-sans relative overflow-x-clip">

      {/* Background Lightning Bolt */}
      <svg className="bg-animal-stripes lightning-bolt" viewBox="0 0 1000 1000" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg">
        <path d="M 100,-20 L 250,180 L 150,250 L 500,550 L 380,620 L 750,880 L 650,920 L 950,1020" />
        <path d="M 120,-20 L 270,180 L 170,250 L 520,550 L 400,620 L 770,880 L 670,920 L 970,1020" opacity="0.4" strokeWidth="1" />
        <path d="M 500,550 L 650,620 L 600,700 L 720,780" opacity="0.3" strokeWidth="1.5" />
      </svg>

      {!hideLayout && <Navbar />}
      <main className={`main-content w-full flex-1 ${!hideLayout ? 'with-navbar' : ''}`}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/actividades" element={<Activities />} />
          <Route path="/actividades/concluidas" element={<Activities completedOnly />} />
          <Route path="/registro" element={<Registration />} />
          <Route path="/nosotros" element={<About />} />
          <Route path="/merch" element={<Merch />} />
          <Route path="/ticket/:code" element={<TicketVerification />} />
          <Route path="/menu-preorden" element={<PreOrderMenu />} />
          <Route path="/confirmar-asistencia" element={<ConfirmAttendance />} />
        </Routes>
      </main>

      {!hideLayout && <Footer />}
    </div>
  );
}

function App() {
  useEffect(() => {
    try {
      localStorage.removeItem('icc_preview_theme');
      document.body.classList.remove('yellow-theme', 'orange-theme');
      const root = document.documentElement;
      const body = document.body;
      const cssVars = [
        '--bg-primary', '--bg-secondary', '--bg-tertiary',
        '--text-primary', '--text-secondary', '--text-muted',
        '--accent-color', '--accent-light', '--accent-blue',
        '--accent-gradient', '--accent-glow', '--blue-glow',
        '--glass-border', '--glass-bg', '--border-color'
      ];
      cssVars.forEach(v => {
        root.style.removeProperty(v);
        body.style.removeProperty(v);
      });
      body.style.removeProperty('background-color');
      body.style.removeProperty('background-image');
    } catch (e) {
      console.error("Error resetting theme:", e);
    }
  }, []);

  return (
    <Router>
      <ScrollToTop />
      <AppContent />
    </Router>
  );
}

export default App;
