import { useState } from 'react';
import { Github, Heart, Instagram, Mail } from 'lucide-react';
import { CactusMascot } from './CactusMascot';
import { SupportModal } from './SupportModal';

const GITHUB_URL = 'https://github.com/Lautar3';
const INSTAGRAM_URL = 'https://www.instagram.com/lautar3/';
const CONTACT_EMAIL = 'lautarojuarezz1122003@gmail.com';

export function Footer() {
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  return (
    <footer className="app-footer" aria-label="Información de pie de página">
      <div className="app-footer-inner">
        {/* Main 3-Column Row (desktop) / Centered Stack (mobile) */}
        <div className="app-footer-grid">
          {/* Left: Brand + Tagline */}
          <div className="app-footer-brand">
            <div className="app-footer-brand-row">
              <span className="app-footer-brand-icon" aria-hidden="true">
                <CactusMascot size={24} animated={false} />
              </span>
              <span className="app-footer-brand-name">Brotea</span>
            </div>
            <p className="app-footer-tagline">
              Organizá tus parciales, horarios y apuntes con calma
            </p>
          </div>

          {/* Center: Developer Attribution */}
          <div className="app-footer-author">
            <span className="app-footer-author-label">DESARROLLADO POR</span>
            <span className="app-footer-author-name">Lautaro Olea Juárez</span>
          </div>

          {/* Right: Social & Contact Icon Links */}
          <div className="app-footer-socials" aria-label="Redes y contacto">
            <button
              type="button"
              className="app-footer-support-btn"
              onClick={() => setIsSupportOpen(true)}
            >
              <Heart size={14} strokeWidth={2} />
              <span>Apoyar</span>
            </button>

            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="app-footer-social-btn"
              aria-label="GitHub"
              title="GitHub"
            >
              <Github size={17} strokeWidth={1.85} />
            </a>

            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="app-footer-social-btn"
              aria-label="Instagram"
              title="Instagram"
            >
              <Instagram size={17} strokeWidth={1.85} />
            </a>

            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="app-footer-social-btn"
              aria-label="Enviar correo a Lautaro Olea Juárez"
              title="Enviar correo a Lautaro Olea Juárez"
            >
              <Mail size={17} strokeWidth={1.85} />
            </a>
          </div>
        </div>

        {/* Bottom Legal Row */}
        <div className="app-footer-bottom">
          <p className="app-footer-copy">
            © 2026 Lautaro Olea Juárez. Todos los derechos reservados.
          </p>
        </div>
      </div>

      {isSupportOpen && (
        <SupportModal onClose={() => setIsSupportOpen(false)} />
      )}
    </footer>
  );
}
