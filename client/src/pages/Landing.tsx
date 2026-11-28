import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Logo, LogoMark } from '../components/Logo';
import {
  ArrowRightIcon,
  BookIcon,
  CodeIcon,
  GlobeIcon,
  GraduationIcon,
  SearchIcon,
  ShieldIcon,
  SparkleIcon,
  ChatIcon,
  CheckIcon,
} from '../components/Icons';
import { InstallButton } from '../components/InstallButton';

const features = [
  {
    icon: BookIcon,
    title: 'Islamic knowledge, carefully sourced',
    body: "Qur'an and authentic Sunnah with surah names, verse numbers and hadith collection references — never invented, and always distinguishing clear evidence from scholarly interpretation.",
  },
  {
    icon: GraduationIcon,
    title: 'Education and step-by-step learning',
    body: 'Mathematics, physics, chemistry, biology and computer science explained patiently, with worked solutions you can follow rather than bare answers.',
  },
  {
    icon: CodeIcon,
    title: 'Programming assistant',
    body: 'HTML, CSS, JavaScript, Python, Java, C++, web and app development and AI fundamentals, from your first line of code to advanced architecture.',
  },
  {
    icon: SearchIcon,
    title: 'Research and organisation',
    body: 'Explore a topic, structure your findings and see where each claim comes from. Abumusa AI never fabricates sources or citations.',
  },
  {
    icon: GlobeIcon,
    title: 'Built for every language',
    body: 'English today, with Hausa and Arabic interface support and an architecture prepared for more languages and voice conversations.',
  },
  {
    icon: ShieldIcon,
    title: 'Private by design',
    body: 'Your conversations belong to you. Accounts are protected, history is scoped to your profile, and you can delete any conversation or your entire account.',
  },
];

const values = [
  { title: 'Truthfulness', body: 'It says what it knows, and says plainly when it does not know.' },
  { title: 'Beneficial knowledge', body: 'Answers aim to help, teach and build understanding that lasts.' },
  { title: 'Good character', body: 'Respectful, patient and kind to every user, of every faith and background.' },
  { title: 'Fairness', body: 'No bias, no hostility, no pressure — just honest help.' },
];

export default function LandingPage() {
  const { user, t, config } = useApp();
  const aiReady = config?.ai.configured ?? false;

  return (
    <div className="landing">
      <header className="landing__nav">
        <Link to="/" className="landing__brand" aria-label="Abumusa AI home">
          <Logo size={38} />
        </Link>
        <nav className="landing__links" aria-label="Primary">
          <a href="#features">Features</a>
          <a href="#values">Values</a>
          <a href="#how">How it works</a>
          <a href="#app">Get the app</a>
        </nav>
        <div className="landing__actions">
          {user ? (
            <Link to="/chat" className="btn btn--primary btn--small">
              Open chat
              <ArrowRightIcon size={16} />
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn btn--ghost btn--small">
                {t('nav.signIn')}
              </Link>
              <Link to="/register" className="btn btn--primary btn--small">
                {t('nav.getStarted')}
              </Link>
            </>
          )}
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero__glow hero__glow--one" aria-hidden="true" />
          <div className="hero__glow hero__glow--two" aria-hidden="true" />
          <div className="hero__content">
            <span className="pill">
              <SparkleIcon size={15} />
              Islamic values · Beneficial AI
            </span>
            <h1>
              Welcome to <span className="text-gradient">Abumusa AI</span>
              <br />
              Knowledge, Intelligence and Beneficial Innovation.
            </h1>
            <p className="hero__lede">
              A general-purpose assistant for Muslims and non-Muslims worldwide. Ask about the
              Qur&apos;an and Sunnah, study for an exam, learn to program, research a topic or simply
              think something through — clearly, honestly and with good character.
            </p>
            <div className="hero__cta">
              <Link to={user ? '/chat' : '/register'} className="btn btn--primary btn--large">
                {user ? 'Continue to chat' : 'Start learning free'}
                <ArrowRightIcon size={18} />
              </Link>
              <Link to="/login" className="btn btn--outline btn--large">
                {t('nav.signIn')}
              </Link>
            </div>
            <ul className="hero__points">
              <li>
                <ChatIcon size={16} /> Real AI answers, never canned replies
              </li>
              <li>
                <BookIcon size={16} /> Qur&apos;an and Sunnah with references
              </li>
              <li>
                <ShieldIcon size={16} /> Private conversation history
              </li>
            </ul>
            <p className="hero__powered">
              <span className={`status-dot ${aiReady ? 'is-live' : ''}`} aria-hidden="true" />
              {aiReady
                ? `Connected to ${config?.ai.providerLabel ?? 'Google Gemini'} — answers are generated live`
                : 'AI model not connected yet — the app says so instead of inventing answers'}
            </p>
          </div>

          <div className="hero__panel" aria-hidden="true">
            <div className="preview">
              <div className="preview__head">
                <LogoMark size={26} />
                <span>Abumusa AI</span>
                <span className={`preview__dot ${aiReady ? 'is-ready' : ''}`} />
              </div>
              <div className="preview__bubble preview__bubble--user">
                Explain Surah Al-Fatihah verse by verse, with references.
              </div>
              <div className="preview__bubble preview__bubble--ai">
                <strong>Al-Fatihah (The Opening) — 7 verses</strong>
                <span>Surah 1, Makkan. Al-Fatihah 1:1 — &quot;All praise is due to Allah, Lord of the worlds.&quot;</span>
                <span className="preview__tag">Evidence · interpretation · uncertainty</span>
              </div>
              <div className="preview__composer">
                <span>Ask Abumusa AI anything…</span>
                <span className="preview__send">
                  <ArrowRightIcon size={15} />
                </span>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="section">
          <div className="section__head">
            <span className="eyebrow">What it does</span>
            <h2>One assistant for study, work and faith</h2>
            <p>
              Abumusa AI is not limited to religious questions. It helps with education, science,
              programming, research, writing, history, languages and everyday problem-solving.
            </p>
          </div>
          <div className="feature-grid">
            {features.map((feature) => (
              <article className="feature-card" key={feature.title}>
                <span className="feature-card__icon">
                  <feature.icon size={22} />
                </span>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="values" className="section section--tinted">
          <div className="values">
            <div className="values__intro">
              <span className="eyebrow">Our values</span>
              <h2>Guidance before generation</h2>
              <p>
                Every answer is shaped by a system prompt that requires honesty about sources,
                respect for all people, and humility about what is uncertain. When a matter is
                disputed among scholars, Abumusa AI says so instead of choosing for you.
              </p>
              <Link to="/register" className="btn btn--primary">
                Create your free account
                <ArrowRightIcon size={16} />
              </Link>
            </div>
            <div className="values__grid">
              {values.map((value, index) => (
                <div className="value-card" key={value.title}>
                  <span className="value-card__number">{String(index + 1).padStart(2, '0')}</span>
                  <h3>{value.title}</h3>
                  <p>{value.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="section">
          <div className="section__head">
            <span className="eyebrow">How it works</span>
            <h2>From question to understanding</h2>
          </div>
          <ol className="steps">
            <li>
              <span className="steps__number">1</span>
              <h3>Ask in your own words</h3>
              <p>Type a question in English today, with Hausa and Arabic on the way.</p>
            </li>
            <li>
              <span className="steps__number">2</span>
              <h3>Receive a clear answer</h3>
              <p>Structured explanations, worked examples and code you can run.</p>
            </li>
            <li>
              <span className="steps__number">3</span>
              <h3>Check the evidence</h3>
              <p>References for scripture, honest uncertainty where knowledge is limited.</p>
            </li>
            <li>
              <span className="steps__number">4</span>
              <h3>Keep learning</h3>
              <p>Your conversations are saved privately so you can continue any time.</p>
            </li>
          </ol>
        </section>

        <section id="app" className="section section--tinted">
          <div className="app-band">
            <div className="app-band__copy">
              <span className="eyebrow">Get the app</span>
              <h2>Abumusa AI on your home screen</h2>
              <p>
                Abumusa AI is an installable app. Add it once and it opens full screen like a native
                app, keeps you signed in, and shows a clear message instead of breaking when the
                network drops. The Google Play package is generated from this same installable app,
                so there is one codebase to trust.
              </p>
              <ul className="app-band__list">
                <li>
                  <CheckIcon size={16} /> One-tap install on Android, Chrome and Edge
                </li>
                <li>
                  <CheckIcon size={16} /> Full-screen layout with no browser bars
                </li>
                <li>
                  <CheckIcon size={16} /> Works offline for the app itself; answers need a connection
                </li>
                <li>
                  <CheckIcon size={16} /> Private, per-account conversation history
                </li>
              </ul>
              <div className="app-band__actions">
                <InstallButton />
                <Link to="/privacy" className="btn btn--outline btn--large">
                  Privacy policy
                </Link>
              </div>
            </div>
            <div className="app-band__device" aria-hidden="true">
              <div className="device">
                <span className="device__notch" />
                <div className="device__screen">
                  <div className="device__bar">
                    <LogoMark size={18} />
                    <span>Abumusa AI</span>
                  </div>
                  <div className="device__msg device__msg--user">Solve 2x + 5 = 17 step by step.</div>
                  <div className="device__msg device__msg--ai">
                    Subtract 5 from both sides: 2x = 12. Divide by 2: x = 6. Check: 2(6) + 5 = 17. ✓
                  </div>
                  <div className="device__tags">
                    <span>Mathematics</span>
                    <span>Step by step</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="cta-band">
          <div>
            <h2>Knowledge, intelligence and beneficial innovation.</h2>
            <p>Free to start. Built to serve humanity, not to exploit it.</p>
          </div>
          <Link to={user ? '/chat' : '/register'} className="btn btn--gold btn--large">
            {user ? 'Open Abumusa AI' : 'Get started free'}
            <ArrowRightIcon size={18} />
          </Link>
        </section>
      </main>

      <footer className="landing__footer">
        <div className="landing__footer-brand">
          <Logo size={30} tone="light" />
          <p>Truthfulness, beneficial knowledge and respect for humanity.</p>
        </div>
        <div className="landing__footer-links">
          <Link to="/register">Create account</Link>
          <Link to="/login">Sign in</Link>
          <a href="#features">Features</a>
          <a href="#values">Values</a>
          <Link to="/privacy">Privacy policy</Link>
        </div>
        <p className="landing__copyright">
          © {new Date().getFullYear()} Abumusa AI. Built with care for all people.
        </p>
      </footer>
    </div>
  );
}
