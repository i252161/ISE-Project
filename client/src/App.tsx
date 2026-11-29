import { useEffect } from 'react';
import { AssignmentsRoute, useHash } from './features/assignments/AssignmentsRoute';
import { AvailabilityPage } from './features/availability/AvailabilityPage';
import { StartByPage } from './features/start-by/StartByPage';
import { RemainingHoursPage } from './features/remaining-hours/RemainingHoursPage';
import { AllocationPage } from './features/allocation/AllocationPage';

import { CourseRatingsPage } from './features/ratings/CourseRatingsPage'; // [S-02] Course ratings

import { WarningsPage } from './features/balance-warnings/WarningsPage';

// Marks the navigation link of the current page (first match only) with aria-current="page".
function useCurrentNavLink(hash: string) {
  useEffect(() => {
    const page = hash.split('/').slice(0, 2).join('/');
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
  const hash = useHash();
  useCurrentNavLink(hash);
  return (
    <main>
      <div className="app-bar">
      <header className="app-header">
        <h1>AI Academic Deadline Planner</h1>
        <p className="sample-notice">Sample data</p>
      </header>
      <nav aria-label="Primary navigation">
        <ul>
          <li><a href="#/assignments">Assignments</a></li>{/* [E-05] Assignment list */}
          {/* --- Slice navigation links (one line per slice, DL-55) --- */}
          <li><a href="#/availability">Availability</a></li>{/* [S-01] Daily availability */}
          {/* [S-02] Course confidence ratings */}
          <li><a href="#/courses">Course ratings</a></li>
          <li><a href="#/start-by">Start-by dates</a></li>{/* [S-03] Start-by dates & effort */}
          <li><a href="#/assignments">Daily allocation & shortages</a></li>{/* [S-04] Allocation & shortage suggestions */}
          <li><a href="#/remaining-hours">Remaining hours</a></li>{/* [S-07] Remaining hours report */}
          {/* [S-08] Assignment status */}
          {/* [S-09] Course-balance & start-by warnings */}
          <li><a href="#/warnings">Warnings</a></li>
          {/* [S-10] Manual deadline for undated assignments */}
          {/* [S-14] Subtasks */}
          {/* [S-15] Study timer */}
          {/* [S-16] Search, filter & sort */}
          {/* [S-19] Recurring weekly availability baseline */}
        </ul>
      </nav>
      </div>
      {/* --- Pages (one line per page). Each page shows itself only for its own #/<page> hash (DL-59). --- */}
      <AssignmentsRoute />{/* [E-05] #/assignments and #/assignments/<id> */}
      {hash === '#/availability' ? <AvailabilityPage /> : null}{/* [S-01] Availability page (#/availability) */}
      {/* [S-02] Course ratings page (#/courses) */}
      {hash === '#/courses' ? <CourseRatingsPage /> : null}
      {hash === '#/start-by' ? <StartByPage /> : null}{/* [S-03] Start-by page (#/start-by) */}
      {hash.startsWith('#/allocation/') ? <AllocationPage assignmentId={decodeURIComponent(hash.slice('#/allocation/'.length))} /> : null}{/* [S-04] Allocation page (#/allocation/<id>) */}
      {hash === '#/remaining-hours' ? <RemainingHoursPage /> : null}{/* [S-07] Remaining hours page (#/remaining-hours) */}
      {hash === '#/warnings' ? <WarningsPage /> : null}{/* [S-09] Course-balance & start-by warnings page (#/warnings) */}
    </main>
  );
}
