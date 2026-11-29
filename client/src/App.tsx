import { useEffect, useState } from 'react';
import { AuthPage } from './features/auth/AuthPage';
import { AssignmentsRoute } from './features/assignments/AssignmentsRoute';
import { AvailabilityPage } from './features/availability/AvailabilityPage';
import { StartByPage } from './features/start-by/StartByPage';
import { RemainingHoursPage } from './features/remaining-hours/RemainingHoursPage';
import { AllocationPage } from './features/allocation/AllocationPage';
import { CourseRatingsPage } from './features/ratings/CourseRatingsPage'; // [S-02] Course ratings
import { WarningsPage } from './features/balance-warnings/WarningsPage';
import { currentStudent, logout, type AuthStudent } from './session';

type SessionState = 'loading' | 'error' | 'signed-out' | 'signed-in';

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'S';
}

function decodeRoutePart(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// Marks the navigation link of the current page (first match only) with aria-current="page".
function useCurrentNavLink(hash: string) {
  useEffect(() => {
    const page = hash === '' || hash === '#' || hash === '#/' || hash.startsWith('#/allocation/')
      ? '#/assignments'
      : hash.split('/').slice(0, 2).join('/');
    let marked = false;
    document.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Primary navigation"] a').forEach((link) => {
      const isCurrent = !marked && link.getAttribute('href') === page;
      if (isCurrent) {
        link.setAttribute('aria-current', 'page');
        // On phones the tab bar scrolls sideways: keep the current tab in view.
        link.parentElement?.parentElement?.scrollTo?.({ left: link.offsetLeft - 16 });
        marked = true;
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }, [hash]);
}

export function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useCurrentNavLink(hash);
  const [student, setStudent] = useState<AuthStudent | null>(null);
  const [sessionState, setSessionState] = useState<SessionState>('loading');
  const [sessionError, setSessionError] = useState('');
  const [logoutBusy, setLogoutBusy] = useState(false);

  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  async function loadSession() {
    setSessionState('loading');
    setSessionError('');
    try {
      const active = await currentStudent();
      setStudent(active);
      setSessionState(active ? 'signed-in' : 'signed-out');
    } catch (cause) {
      setSessionError(cause instanceof Error ? cause.message : 'The session could not be checked.');
      setSessionState('error');
    }
  }

  useEffect(() => {
    void loadSession();
  }, []);

  async function signOut() {
    setLogoutBusy(true);
    setSessionError('');
    try {
      await logout();
      setStudent(null);
      setSessionState('signed-out');
    } catch (cause) {
      setSessionError(cause instanceof Error ? cause.message : 'Could not end this session.');
    } finally {
      setLogoutBusy(false);
    }
  }

  if (sessionState === 'loading') {
    return <main className="session-screen"><div className="loading-card" role="status"><span className="loading-indicator" />Checking your session…</div></main>;
  }
  if (sessionState === 'error') {
    return <main className="session-screen"><section className="loading-card"><p role="alert">{sessionError}</p><button type="button" onClick={() => void loadSession()}>Try again</button></section></main>;
  }
  if (sessionState === 'signed-out' || !student) {
    return <AuthPage initialMode={hash === '#/signup' ? 'signup' : 'login'} onAuthenticated={(active) => { setStudent(active); setSessionState('signed-in'); }} />;
  }

  const isCurrentPage = (href: string) => href === '#/assignments'
    ? hash === '' || hash === '#' || hash === '#/' || hash.startsWith('#/assignments') || hash.startsWith('#/allocation/')
    : hash === href;
  const knownPage = hash === '' || hash === '#' || hash === '#/' || hash === '#/assignments' ||
    /^#\/assignments\/[^/]+$/.test(hash) || hash === '#/availability' || hash === '#/courses' ||
    hash === '#/start-by' || hash === '#/remaining-hours' || hash === '#/warnings' || hash.startsWith('#/allocation/');

  return (
    <main className="app-shell">
      <header className="app-hero">
        <div className="app-hero-copy">
          <p className="app-eyebrow">YOUR WEEK, IN FOCUS</p>
          <h1>AI Academic Deadline Planner</h1>
          <p className="app-hero-description">A calmer way to plan assignments, study time, and what needs your attention next.</p>
        </div>
        <div className="app-hero-art" aria-hidden="true">
          <span className="hero-orbit hero-orbit-one" />
          <span className="hero-orbit hero-orbit-two" />
          <span className="hero-spark hero-spark-one">✦</span>
          <span className="hero-spark hero-spark-two">✦</span>
          <span className="hero-card hero-card-back" />
          <span className="hero-card hero-card-front"><span /><span /><span /></span>
        </div>
        <details className="account-menu">
          <summary aria-label={`Account menu for ${student.displayName}`}>
            <span className="account-avatar" aria-hidden="true">{initials(student.displayName)}</span>
            <span className="account-name">{student.displayName}</span>
            <span className="account-chevron" aria-hidden="true">⌄</span>
          </summary>
          <div className="account-popover">
            <strong>{student.displayName}</strong>
            <span>{student.email ?? 'Demo Student session'}</span>
            <button type="button" disabled={logoutBusy} onClick={() => void signOut()}>{logoutBusy ? 'Signing out…' : 'Sign out'}</button>
          </div>
        </details>
      </header>
      {sessionError && <p className="session-notice" role="alert">{sessionError}</p>}
      {student.isSample && <p className="sample-data-banner"><strong>Sample data</strong><span>Example courses and assignments, not imported from Google Classroom.</span></p>}
      <nav className="primary-nav" aria-label="Primary navigation">
        <ul>
          <li><a aria-current={isCurrentPage('#/assignments') ? 'page' : undefined} href="#/assignments">Assignments</a></li>{/* [E-05] Assignment list */}
          {/* --- Slice navigation links (one line per slice, DL-55) --- */}
          <li><a aria-current={isCurrentPage('#/availability') ? 'page' : undefined} href="#/availability">Availability</a></li>{/* [S-01] Daily availability */}
          {/* [S-02] Course confidence ratings */}
          <li><a aria-current={isCurrentPage('#/courses') ? 'page' : undefined} href="#/courses">Course ratings</a></li>
          <li><a aria-current={isCurrentPage('#/start-by') ? 'page' : undefined} href="#/start-by">Start-by dates</a></li>{/* [S-03] Start-by dates & effort */}
          <li><a aria-current={isCurrentPage('#/remaining-hours') ? 'page' : undefined} href="#/remaining-hours">Remaining hours</a></li>{/* [S-07] Remaining hours report */}
          {/* [S-08] Assignment status */}
          {/* [S-09] Course-balance & start-by warnings */}
          <li><a aria-current={isCurrentPage('#/warnings') ? 'page' : undefined} href="#/warnings">Warnings</a></li>
          {/* [S-10] Manual deadline for undated assignments */}
          {/* [S-14] Subtasks */}
          {/* [S-15] Study timer */}
          {/* [S-16] Search, filter & sort */}
          {/* [S-19] Recurring weekly availability baseline */}
        </ul>
      </nav>
      <div className="app-stage">
        <AssignmentsRoute />{/* [E-05] #/assignments and #/assignments/<id> */}
        {hash === '#/availability' ? <AvailabilityPage /> : null}{/* [S-01] Availability page (#/availability) */}
        {/* [S-02] Course ratings page (#/courses) */}
        {hash === '#/courses' ? <CourseRatingsPage /> : null}
        {hash === '#/start-by' ? <StartByPage /> : null}{/* [S-03] Start-by page (#/start-by) */}
        {hash.startsWith('#/allocation/') ? <AllocationPage assignmentId={decodeRoutePart(hash.slice('#/allocation/'.length))} /> : null}{/* [S-04] Allocation page (#/allocation/<id>) */}
        {hash === '#/remaining-hours' ? <RemainingHoursPage /> : null}{/* [S-07] Remaining hours page (#/remaining-hours) */}
        {hash === '#/warnings' ? <WarningsPage /> : null}{/* [S-09] Course-balance & start-by warnings page (#/warnings) */}
        {!knownPage && <section className="route-not-found"><h2>Page not found</h2><p>This link does not match a page in the planner.</p><a href="#/assignments">Return to assignments</a></section>}
      </div>
    </main>
  );
}
