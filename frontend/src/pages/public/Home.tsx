import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { useVisibleFeatures } from '../../features';

interface PublicSession {
  id: number;
  title: string;
  session_date: string;
  end_date?: string | null;
  start_time: string | null;
  end_time: string | null;
  status: string;
  session_type_name: string | null;
  session_type_label: string | null;
}

const UPCOMING_COUNT = 4;

function localDateStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatTime(t: string | null) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  if (Number.isNaN(h)) return t;
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${suffix}`;
}

function upcoming(sessions: PublicSession[]) {
  const today = localDateStr(new Date());
  return sessions
    .filter(s => s.status !== 'cancelled' && (s.end_date || s.session_date) >= today)
    .sort((a, b) => a.session_date.localeCompare(b.session_date) || (a.start_time || '').localeCompare(b.start_time || ''))
    .slice(0, UPCOMING_COUNT);
}

function SessionCard({ session, next }: { session: PublicSession; next: boolean }) {
  const date = new Date(`${session.session_date}T12:00:00`);
  const month = date.toLocaleString('en-US', { month: 'short' });
  const weekday = date.toLocaleString('en-US', { weekday: 'long' });
  const isBreak = session.session_type_name === 'holiday';
  const time = !isBreak && session.start_time
    ? ` · ${formatTime(session.start_time)}${session.end_time ? `–${formatTime(session.end_time)}` : ''}`
    : '';
  const label = session.session_type_label || 'Session';

  const frame = isBreak
    ? 'rounded-2xl border border-dashed border-ink/20'
    : `panel-quiet ${next ? 'border-2 border-[var(--cobalt)]' : ''}`;

  return (
    <div className={`${frame} p-4 sm:p-5 grid grid-cols-[3.5rem_1fr] gap-x-4 gap-y-1 sm:flex sm:flex-col sm:gap-2.5`}>
      <div className="row-span-3 flex flex-col items-center sm:flex-row sm:items-baseline gap-0.5 sm:gap-2 text-cobalt">
        <span className="font-[Fraunces,serif] text-3xl font-semibold leading-none">{date.getDate()}</span>
        <span className="text-xs font-semibold uppercase tracking-[0.2em]">{month}</span>
      </div>
      <h3 className="text-lg font-semibold leading-snug">{session.title.trim()}</h3>
      <div className="text-sm text-ink/60">{weekday}{time}</div>
      <span
        className={`justify-self-start self-start col-start-2 text-[0.7rem] font-semibold uppercase tracking-[0.08em] px-2.5 py-1 rounded-full ${
          isBreak ? 'bg-amber-100 text-amber-800' : 'bg-[rgba(31,75,122,0.08)] text-cobalt'
        }`}
      >
        {next && !isBreak ? `Next up · ${label}` : label}
      </span>
    </div>
  );
}

function ComingUp() {
  const [sessions, setSessions] = useState<PublicSession[] | null>(null);

  useEffect(() => {
    api.get<PublicSession[]>('/api/sessions/public')
      .then(data => setSessions(upcoming(data)))
      .catch(() => setSessions([]));
  }, []);

  const firstClass = sessions?.find(s => s.session_type_name !== 'holiday');

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-ink/60 mb-2">Coming up</p>
          <h2 className="text-2xl md:text-3xl font-semibold">This season at the co-op</h2>
        </div>
        <Link to="/schedule" className="text-sm font-semibold text-cobalt no-underline border-b border-cobalt/20 hover:border-[var(--cobalt)]">
          See the full schedule →
        </Link>
      </div>

      {sessions === null ? (
        <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
          {Array.from({ length: UPCOMING_COUNT }, (_, i) => (
            <div key={i} className="panel-quiet h-24 sm:h-36 animate-pulse" />
          ))}
        </div>
      ) : sessions.length > 0 ? (
        <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {sessions.map(s => (
            <SessionCard key={s.id} session={s} next={s === firstClass} />
          ))}
        </div>
      ) : (
        <div className="panel-quiet p-6 text-sm text-ink/70">
          The next season's schedule is on its way.{' '}
          <Link to="/contact" className="text-cobalt font-semibold no-underline">Reach out</Link> to hear what's coming.
        </div>
      )}
    </section>
  );
}

const STEPS = [
  { title: 'Reach out', body: 'Email the co-op and come meet the families.' },
  { title: 'Join', body: 'Create your family account and add your children.' },
  { title: 'Host and attend', body: 'Families take turns hosting a weekly theme, and everyone learns together.' },
];

export default function Home() {
  const features = useVisibleFeatures();

  const extras = [
    features.lesson_plans && {
      key: 'lessons',
      title: 'Shared Curriculum',
      body: 'Lesson plans stay editable and collaborative so the co-op grows with the children.',
      to: '/lesson-plans',
      link: 'Browse lesson plans',
    },
    features.blog && {
      key: 'blog',
      title: 'Community Notes',
      body: 'The blog captures recaps, updates, and the everyday wins of our co-op.',
      to: '/blog',
      link: 'Read the journal',
    },
  ].filter(Boolean) as { key: string; title: string; body: string; to: string; link: string }[];

  return (
    <div className="space-y-16">
      <section className="-mx-4 -mt-6 px-4 py-12 md:py-20 china-pattern">
        <div className="grid gap-8 md:grid-cols-[1.1fr_0.9fr] md:items-center">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-ink/60 mb-4">Western Loudoun, Virginia</p>
            <h1 className="text-4xl md:text-5xl font-semibold leading-tight mb-6">
              <span className="block">Western Loudoun</span>
              <span className="block">Preschool Co-op</span>
            </h1>
            <div className="accent-rule mb-5" />
            <p className="text-base md:text-lg text-ink/70 max-w-xl">
              A parent-led cooperative for early learners. Families host, teach, and build a shared rhythm of discovery and care.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/schedule"
                className="no-underline btn-primary"
              >
                View Schedule
              </Link>
              <Link
                to="/about"
                className="no-underline btn-ghost"
              >
                About WLPC
              </Link>
            </div>
          </div>
          <div
            className="h-72 md:h-96 rounded-2xl overflow-hidden border border-ink/10 panel"
            style={{
              backgroundImage: "url('/catoctin-creek.jpg')",
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          />
        </div>
        <div className="mt-10 flex items-center gap-3 text-xs text-ink/60">
          <div className="china-crest" />
          <div>Small co-op, deep roots across Western Loudoun.</div>
        </div>
      </section>

      <ComingUp />

      {extras.length > 0 && (
        <section className={`grid gap-6 ${extras.length > 1 ? 'md:grid-cols-2' : ''}`}>
          {extras.map(card => (
            <div key={card.key} className="panel-quiet p-6">
              <h2 className="text-lg font-semibold mb-3">{card.title}</h2>
              <p className="text-sm text-ink/70">{card.body}</p>
              <Link to={card.to} className="inline-block mt-4 text-sm text-ink hover:text-ink/70 no-underline">
                {card.link}
              </Link>
            </div>
          ))}
        </section>
      )}

      <section className="panel-quiet p-6 md:p-8">
        <h2 className="text-2xl md:text-3xl font-semibold">How it works</h2>
        <ol className="mt-6 grid gap-5 md:grid-cols-3 md:gap-8 list-none p-0">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-4">
              <span className="flex-none w-8 h-8 rounded-full bg-cobalt text-white grid place-items-center text-sm font-bold">
                {i + 1}
              </span>
              <div>
                <h3 className="font-semibold text-ink">{step.title}</h3>
                <p className="text-sm text-ink/70 leading-relaxed mt-1">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="panel p-8 md:p-12 text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-ink/60 mb-3">New families welcome</p>
        <h2 className="text-2xl md:text-3xl font-semibold">Interested in joining?</h2>
        <p className="text-sm md:text-base text-ink/70 max-w-lg mx-auto mt-3 leading-relaxed">
          We're a small, parent-run group across Western Loudoun. Drop us a line and we'll tell you more.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/contact" className="no-underline btn-primary">Contact the co-op</Link>
          <Link to="/about" className="no-underline btn-ghost">About WLPC</Link>
        </div>
      </section>
    </div>
  );
}
