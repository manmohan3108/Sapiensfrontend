import type { Change, WeeklyReview } from './register';

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function WeeklyReviewSettings({ review, busy, save }: {
  review?: WeeklyReview | null; busy: boolean; save: (change: Change) => void;
}) {
  const version = review?.version ?? null;
  return <form className="weekly-review" onSubmit={event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    save({ action: 'weekly_review', mode: 'schedule', version,
      weekday: Number(fields.get('weekday')), time: String(fields.get('time')) });
  }}>
    <h3>Weekly document check</h3>
    <p>List outstanding requests across all clients and periods in General. Skip empty weeks. No clients are contacted.</p>
    <p role="status">{review?.next_at ? 'Next check · ' + new Date(review.next_at).toLocaleString('en-IN', {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
    }) + ' IST' : review ? 'Paused' : 'Off'}</p>
    <fieldset key={version ?? 'off'} className="ca-toolbar" disabled={busy}>
      <label>Day<select name="weekday" defaultValue={review?.weekday ?? 0}>
        {days.map((day, index) => <option key={day} value={index}>{day}</option>)}
      </select></label>
      <label>Time (IST)<input type="time" name="time" required defaultValue={review?.time ?? '09:00'}/></label>
      <button className="ca-primary">{review?.next_at ? 'Save changes' : review ? 'Resume' : 'Enable weekly check'}</button>
      {review?.next_at && <button type="button" onClick={() => save({ action: 'weekly_review', mode: 'pause', version })}>Pause</button>}
      {review && <button type="button" onClick={() => save({ action: 'weekly_review', mode: 'cancel', version })}>Remove schedule</button>}
    </fieldset>
  </form>;
}
