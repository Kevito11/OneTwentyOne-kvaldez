import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, Sun, Moon } from 'lucide-react';
import { getImageUrl } from '../../config/images';
import { lockBodyScroll, unlockBodyScroll } from '../../utils/scrollLock';
import './Navbar.css';

const getSystemTheme = () => {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
};

const Navbar = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [hasManualTheme, setHasManualTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('icc_theme');
      return saved === 'light' || saved === 'dark';
    } catch {
      return false;
    }
  });
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('icc_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return getSystemTheme();
  });
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Sincronización automática con el tema del dispositivo cuando no hay selección manual
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: light)');
    const handleSystemChange = (e) => {
      if (!hasManualTheme) {
        setTheme(e.matches ? 'light' : 'dark');
      }
    };
    mediaQuery.addEventListener('change', handleSystemChange);
    return () => mediaQuery.removeEventListener('change', handleSystemChange);
  }, [hasManualTheme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#0F1722' : '#F2F6FA');
    }
  }, [theme]);

  // Bloquear scroll de fondo mientras el menú móvil esté abierto
  useEffect(() => {
    if (!mobileMenuOpen) return;
    lockBodyScroll();
    return () => unlockBodyScroll();
  }, [mobileMenuOpen]);

  // Cerrar menú móvil si cambia la ruta
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    setHasManualTheme(true);
    try {
      localStorage.setItem('icc_theme', next);
    } catch {
      // ignore storage errors
    }
  };

  const navLinks = [
    { name: 'Inicio', path: '/' },
    { name: 'Actividades', path: '/actividades' },
    { name: 'Actividades Concluidas', path: '/actividades/concluidas' },
    { name: 'Nosotros', path: '/nosotros' },
    { name: 'Merch', path: '/merch' },
  ];

  const isDark = theme === 'dark';

  return (
    <nav className={`navbar ${isScrolled ? 'scrolled' : ''}`}>
      <div className="container navbar-container">
        <Link to="/" className="navbar-logo" aria-label="OneTwentyOne - Ministerio de Jóvenes ICC">
          <span className="brand-logo-badge">
            <img
              src={getImageUrl('/logo-121.png')}
              alt="Logo 1:21"
              className="brand-logo-img"
            />
          </span>
          <span className="brand-logo-text">
            <span className="logo-text">OneTwentyOne</span>
            <span className="logo-subtext">Jóvenes · I C C</span>
          </span>
        </Link>

        {/* Desktop Navigation */}
        <div className="navbar-links desktop-only">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`nav-link ${location.pathname === link.path ? 'active' : ''}`}
            >
              {link.name}
            </Link>
          ))}

          <button
            type="button"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={isDark ? 'Cambiar a modo día' : 'Cambiar a modo noche'}
            title={isDark ? 'Cambiar a modo día' : 'Cambiar a modo noche'}
          >
            {isDark ? <Sun size={19} /> : <Moon size={19} />}
          </button>

          <Link to="/registro" className="nav-btn">
            Registro
          </Link>
        </div>

        {/* Mobile Actions (Solo Ícono Sol/Luna + Menú) */}
        <div className="mobile-actions mobile-only">
          <button
            type="button"
            className="theme-toggle-btn mobile-theme-btn"
            onClick={toggleTheme}
            aria-label={isDark ? 'Cambiar a modo día' : 'Cambiar a modo noche'}
            title={isDark ? 'Cambiar a modo día' : 'Cambiar a modo noche'}
          >
            {isDark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          {!mobileMenuOpen && (
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
            >
              <Menu size={26} />
            </button>
          )}
        </div>
      </div>

      {/* Mobile Navigation Dropdown */}
      <div className={`mobile-menu ${mobileMenuOpen ? 'open' : ''}`}>
        <button
          type="button"
          className="mobile-menu-close-btn mobile-only"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Cerrar menú"
        >
          <X size={30} />
        </button>
        <div className="mobile-menu-content modal-scroll-region">
          <div className="mobile-menu-brand">
            <span className="brand-logo-badge brand-logo-badge-lg">
              <img
                src={getImageUrl('/logo-121.png')}
                alt="Logo 1:21"
                className="brand-logo-img"
              />
            </span>
          </div>

          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              onClick={() => setMobileMenuOpen(false)}
              className={`mobile-nav-link ${location.pathname === link.path ? 'active' : ''}`}
            >
              {link.name}
            </Link>
          ))}

          <Link to="/registro" onClick={() => setMobileMenuOpen(false)} className="mobile-nav-btn">
            Registro
          </Link>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
