import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { ArrowRightIcon, ShieldIcon } from '../components/Icons';

const sections = [
  {
    title: 'What Abumusa AI stores',
    body: [
      'Account details you provide: your email address and display name. Passwords are never stored in readable form — they are held by the authentication provider as salted hashes.',
      'Conversations you create: the titles, the messages you send and the replies you receive. This is what lets you return to a conversation later.',
      'Interface preferences: your chosen theme and interface language, kept in your browser.',
    ],
  },
  {
    title: 'How your questions are processed',
    body: [
      'To produce an answer, the text of your conversation is sent from our server to the AI model provider configured for this deployment — currently Google Gemini, through the official Gemini API.',
      'Your API key, and ours, never reach your browser. Requests are made server-to-server, so the model provider receives the conversation content but not your login credentials.',
      'The model provider processes the request under its own terms and data-use policy. We do not control that processing; review Google’s Gemini API terms if this matters to you.',
    ],
  },
  {
    title: 'What we never do',
    body: [
      'We do not sell your data, and there is no advertising or behavioural tracking in this application.',
      'We do not use your conversations to train a model of our own.',
      'We do not fabricate religious citations, sources or references; where knowledge is uncertain the assistant is instructed to say so.',
    ],
  },
  {
    title: 'Privacy of your conversations',
    body: [
      'Each conversation belongs to the account that created it. When a database is configured, row level security restricts every conversation and message to its owner.',
      'Without a configured database the application falls back to server-local storage for development purposes, which is not intended for sensitive personal information.',
    ],
  },
  {
    title: 'Keeping and deleting your data',
    body: [
      'Conversations are kept until you delete them. You can delete a single conversation from the sidebar, or delete your entire account from Settings → Privacy.',
      'Deleting your account removes your conversations and messages along with the account itself. Deletion is immediate and cannot be undone.',
    ],
  },
  {
    title: 'Security',
    body: [
      'Authentication sessions use signed, http-only cookies. Chat endpoints require a signed-in session and are rate limited.',
      'All traffic is served over HTTPS. Secrets such as the AI provider key are held only in server environment variables.',
    ],
  },
  {
    title: 'Children',
    body: [
      'Abumusa AI is intended for users aged 13 and above. It is not directed at younger children, and accounts should not be created for them.',
    ],
  },
  {
    title: 'Your choices',
    body: [
      'You can change your display name, theme and language at any time in Settings, export nothing you did not create, and remove your data by deleting conversations or your account.',
      'For any privacy request, contact the address published on the Abumusa AI store listing.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="legal">
      <header className="legal__nav">
        <Link to="/" className="landing__brand" aria-label="Abumusa AI home">
          <Logo size={34} />
        </Link>
        <Link to="/" className="btn btn--ghost btn--small">
          Back to home
          <ArrowRightIcon size={15} />
        </Link>
      </header>

      <main className="legal__main">
        <span className="pill">
          <ShieldIcon size={15} />
          Privacy policy
        </span>
        <h1>Your conversations are yours</h1>
        <p className="legal__lede">
          Abumusa AI is built on truthfulness and respect for people, and that includes respect for
          your privacy. This page explains plainly what is stored, what is sent to the AI model, and
          how to remove it.
        </p>
        <p className="legal__updated">Last updated: 28 November 2026</p>

        <div className="legal__grid">
          {sections.map((section, index) => (
            <section className="legal__card" key={section.title}>
              <span className="legal__number">{String(index + 1).padStart(2, '0')}</span>
              <h2>{section.title}</h2>
              {section.body.map((paragraph) => (
                <p key={paragraph.slice(0, 40)}>{paragraph}</p>
              ))}
            </section>
          ))}
        </div>

        <section className="legal__cta">
          <h2>Questions about your data?</h2>
          <p>
            You can delete any conversation from the chat sidebar, or delete your whole account from
            Settings → Privacy. Both take effect immediately.
          </p>
          <div className="legal__actions">
            <Link to="/settings" className="btn btn--primary">
              Open settings
            </Link>
            <Link to="/" className="btn btn--outline">
              Return home
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
