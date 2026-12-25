import type { Profile } from '../personal-store';
import type { Actions } from '../widgets/types';
import { NumberField } from './number-field';

/** The GPA and credit hours from before this semester. In Settings and at the bottom of the overall Grades page. */
export function EarlierSemesters({ profile: saved, actions }: { profile: Profile | undefined; actions: Actions }) {
  const profile: Profile = saved ?? { id: 'me', priorGpa: null, priorCredits: null };
  const save = (change: Partial<Profile>) => actions.put('profile', { ...profile, ...change });
  return (
    <section className="group">
      <h2>Earlier semesters</h2>
      <p className="detail">Used for your cumulative GPA. Fill in both, from your transcript.</p>
      <div className="field">
        GPA so far
        <NumberField label="GPA so far" max={10} value={profile.priorGpa} onChange={(priorGpa) => save({ priorGpa })} />
      </div>
      <div className="field">
        Credit hours so far
        <NumberField label="Credit hours so far" max={1000} value={profile.priorCredits} onChange={(priorCredits) => save({ priorCredits })} />
      </div>
    </section>
  );
}
