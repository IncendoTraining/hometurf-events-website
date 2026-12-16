// HomeTurf Events — holiday activities booking page logic (plain JS).
// Loads live slot availability from Supabase, lets a parent pick one or
// more slots (even across different activities/dates), set how many kids
// for each, fill in their details, accept the waiver, and pay via Yoco in
// a single combined checkout. The booking itself is only ever confirmed by
// the yoco-webhook Edge Function once Yoco confirms payment — this page
// just starts that process and hands off to Yoco's hosted checkout page.

const SUPABASE_URL = 'https://ykgsgdluushttqtmvvji.supabase.co';
const SUPABASE_KEY = 'sb_publishable_VrJWlNWU-ZIGcdwVLtNCxQ_allWKR1a';

let availability = []; // flat list of { activity_type_id, activity_name, price_per_child_cents, max_adults_per_child, recommended_age, slot_id, slot_date, start_time, end_time, max_kids, kids_held, kids_available }
let selections = new Map(); // slot_id -> kidsCount, insertion order preserved (used for display order)

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function fmtRands(cents) {
  return 'R' + (cents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function fmtDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map((x) => parseInt(x, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${weekdays[dt.getUTCDay()]}, ${d} ${months[m - 1]}`;
}

function fmtTime(t) {
  return String(t).slice(0, 5);
}

async function loadAvailability() {
  const statusEl = document.getElementById('activities-status');
  const listEl = document.getElementById('activities-slot-list');
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_activity_availability`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_KEY },
      body: JSON.stringify({}),
    });
    if (!res.ok) throw new Error('Failed to load availability: ' + res.status);
    availability = await res.json();
  } catch (err) {
    console.error(err);
    statusEl.textContent = 'Could not load activity availability right now. Please refresh or contact us directly.';
    statusEl.style.display = 'block';
    return;
  }

  if (!availability.length) {
    statusEl.textContent = 'No activity slots are open for booking right now — check back soon, or contact us to be notified.';
    statusEl.style.display = 'block';
    listEl.innerHTML = '';
    return;
  }
  statusEl.style.display = 'none';
  renderSlotList();
}

function renderSlotList() {
  const listEl = document.getElementById('activities-slot-list');
  // Group by activity, so each activity (e.g. "Holiday Splash") is a clear
  // header with all its date/time slots listed underneath, in date order.
  const byActivity = {};
  const activityOrder = [];
  availability.forEach((s) => {
    if (!byActivity[s.activity_type_id]) {
      byActivity[s.activity_type_id] = { name: s.activity_name, slots: [] };
      activityOrder.push(s.activity_type_id);
    }
    byActivity[s.activity_type_id].slots.push(s);
  });

  listEl.innerHTML = activityOrder.map((activityTypeId) => {
    const group = byActivity[activityTypeId];

    // Group this activity's slots by day, so each day is its own dropdown
    // containing that day's time slot(s) — usually just one (e.g. a single
    // 09:00-15:00 window), but still supports multiple slots per day for
    // any activity that wants them.
    const byDate = {};
    const dateOrder = [];
    group.slots.forEach((s) => {
      if (!byDate[s.slot_date]) {
        byDate[s.slot_date] = [];
        dateOrder.push(s.slot_date);
      }
      byDate[s.slot_date].push(s);
    });
    dateOrder.sort();

    // "Holiday Splash" is one open window, not separate fixed sessions —
    // a parent can arrive any time within it — while every other activity
    // (e.g. "Make a Squishy!") runs as a fixed-time workshop slot. Either
    // way, a small note right before the time slot buttons render makes
    // that clear. The recommended age (an activity-type-level attribute,
    // uniform across all slots in the group) is folded into the same
    // note, worded as guidance rather than a hard limit.
    const isHolidaySplash = group.name.trim().toLowerCase() === 'holiday splash';
    const recommendedAge = group.slots[0] && group.slots[0].recommended_age;
    const ageNote = recommendedAge ? ` Recommended for ages ${escapeHtml(recommendedAge)} — all ages are welcome.` : '';
    const groupNote = isHolidaySplash
      ? `Drop in any time between 09:00 and 15:00.${ageNote}`
      : (recommendedAge ? `Fixed workshop session — please arrive on time.${ageNote}` : '');

    return `
      <div style="margin-bottom:18px;">
        <div style="font-weight:700;font-size:15px;margin-bottom:10px;">${escapeHtml(group.name)}</div>
        ${groupNote ? `<div style="font-size:12.5px;color:var(--ink-soft);margin:-4px 0 10px;">${groupNote}</div>` : ''}
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${dateOrder.map((date) => {
            const daySlots = byDate[date].slice().sort((a, b) => (a.start_time < b.start_time ? -1 : a.start_time > b.start_time ? 1 : 0));
            const dayHasSelection = daySlots.some((s) => selections.has(s.slot_id));
            return `
            <details class="day-dropdown" ${dayHasSelection ? 'open' : ''} style="border:1.5px solid var(--line);border-radius:14px;overflow:hidden;background:#fff;">
              <summary style="padding:14px 18px;font-weight:700;font-size:14.5px;cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <span>${escapeHtml(fmtDate(date))}</span>
                <span class="day-dropdown-arrow" style="font-size:12px;color:var(--ink-soft);transition:transform .15s;">▾</span>
              </summary>
              <div style="display:flex;flex-wrap:wrap;gap:10px;padding:0 18px 16px;">
                ${daySlots.map((s) => {
                  const full = s.kids_available <= 0;
                  const selected = selections.has(s.slot_id);
                  return `
                  <button type="button" class="slot-btn" data-slot-id="${s.slot_id}" ${full ? 'disabled' : ''}
                    style="padding:14px 18px;border-radius:14px;border:1.5px solid ${selected ? 'var(--sage-dark)' : 'var(--line)'};background:${selected ? 'var(--sage)' : 'var(--cream)'};color:${selected ? '#fff' : 'var(--ink)'};cursor:${full ? 'not-allowed' : 'pointer'};opacity:${full ? '.5' : '1'};text-align:left;min-width:150px;font-family:inherit;position:relative;">
                    ${selected ? '<div style="position:absolute;top:10px;right:12px;font-size:15px;">✓</div>' : ''}
                    <div style="font-weight:700;font-size:14.5px;${selected ? 'padding-right:16px;' : ''}">${escapeHtml(fmtTime(s.start_time))} – ${escapeHtml(fmtTime(s.end_time))}</div>
                    <div style="font-size:12.5px;margin-top:6px;">${full ? 'Fully booked' : `${fmtRands(s.price_per_child_cents)}/child`}</div>
                  </button>`;
                }).join('')}
              </div>
            </details>`;
          }).join('')}
        </div>
      </div>`;
  }).join('');

  listEl.querySelectorAll('.day-dropdown').forEach((details) => {
    const arrow = details.querySelector('.day-dropdown-arrow');
    if (!arrow) return;
    const sync = () => { arrow.style.transform = details.open ? 'rotate(180deg)' : 'rotate(0deg)'; };
    sync();
    details.addEventListener('toggle', sync);
  });

  listEl.querySelectorAll('.slot-btn:not([disabled])').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slotId = btn.dataset.slotId;
      if (selections.has(slotId)) {
        selections.delete(slotId);
      } else {
        selections.set(slotId, 1);
      }
      renderSlotList();
      renderForm();
    });
  });
}

function renderForm() {
  const formWrap = document.getElementById('activities-form-wrap');
  if (selections.size === 0) {
    formWrap.style.display = 'none';
    return;
  }
  formWrap.style.display = '';

  const summaryEl = document.getElementById('selected-slot-summary');
  summaryEl.innerHTML = Array.from(selections.keys()).map((slotId) => {
    const slot = availability.find((s) => s.slot_id === slotId);
    if (!slot) return '';
    const kids = selections.get(slotId);
    // kids_available reflects spots left on this slot right now (excludes
    // this very selection, since kids_held already counts anyone else's
    // confirmed/pending bookings, not what the parent is currently typing
    // here) — the input must never let them pick more than that.
    const maxKids = Math.max(1, slot.kids_available);
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 0;border-bottom:1px solid var(--line);">
        <div style="min-width:0;">
          <div style="font-weight:700;font-size:14.5px;">${escapeHtml(slot.activity_name)}</div>
          <div style="font-size:12.5px;color:var(--ink-soft);margin-top:2px;">${escapeHtml(fmtDate(slot.slot_date))}, ${escapeHtml(fmtTime(slot.start_time))}–${escapeHtml(fmtTime(slot.end_time))}</div>
          <div style="font-size:12px;color:var(--ink-soft);margin-top:2px;">Up to ${slot.max_adults_per_child} adults per child, at no extra charge.</div>
          ${slot.kids_available <= 5 ? `<div style="font-size:12px;color:#9c3b3b;margin-top:2px;">Only ${slot.kids_available} spot${slot.kids_available === 1 ? '' : 's'} left</div>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex:none;">
          <span style="font-size:12.5px;color:var(--ink-soft);">Kids</span>
          <div class="kids-stepper" data-slot-id="${slotId}" data-max="${maxKids}" style="display:flex;align-items:center;gap:2px;border:1.5px solid var(--line);border-radius:8px;background:var(--cream);">
            <button type="button" class="kids-step-btn kids-step-minus" aria-label="Fewer kids" ${kids <= 1 ? 'disabled' : ''}
              style="width:30px;height:34px;border:none;background:none;font-size:17px;line-height:1;cursor:${kids <= 1 ? 'not-allowed' : 'pointer'};color:${kids <= 1 ? 'var(--line)' : 'var(--ink)'};">−</button>
            <span class="kids-count" style="min-width:22px;text-align:center;font-size:15px;font-variant-numeric:tabular-nums;">${kids}</span>
            <button type="button" class="kids-step-btn kids-step-plus" aria-label="More kids" ${kids >= maxKids ? 'disabled' : ''}
              style="width:30px;height:34px;border:none;background:none;font-size:17px;line-height:1;cursor:${kids >= maxKids ? 'not-allowed' : 'pointer'};color:${kids >= maxKids ? 'var(--line)' : 'var(--ink)'};">+</button>
          </div>
          <button type="button" class="remove-slot-btn" data-slot-id="${slotId}" title="Remove"
            style="background:none;border:none;color:var(--ink-soft);font-size:18px;line-height:1;cursor:pointer;padding:4px;">×</button>
        </div>
      </div>`;
  }).join('');

  summaryEl.querySelectorAll('.kids-stepper').forEach((stepper) => {
    const slotId = stepper.dataset.slotId;
    const maxForSlot = parseInt(stepper.dataset.max, 10) || 1;
    stepper.querySelector('.kids-step-minus').addEventListener('click', () => {
      const kids = Math.max(1, (selections.get(slotId) || 1) - 1);
      selections.set(slotId, kids);
      renderForm();
    });
    stepper.querySelector('.kids-step-plus').addEventListener('click', () => {
      const kids = Math.min(maxForSlot, (selections.get(slotId) || 1) + 1);
      selections.set(slotId, kids);
      renderForm();
    });
  });
  summaryEl.querySelectorAll('.remove-slot-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selections.delete(btn.dataset.slotId);
      renderSlotList();
      renderForm();
    });
  });

  updatePriceSummary();
}

function updatePriceSummary() {
  const priceEl = document.getElementById('price-summary');
  if (selections.size === 0) {
    priceEl.textContent = '';
    return;
  }
  const lines = [];
  let total = 0;
  selections.forEach((kids, slotId) => {
    const slot = availability.find((s) => s.slot_id === slotId);
    if (!slot) return;
    const lineTotal = slot.price_per_child_cents * kids;
    total += lineTotal;
    lines.push(`${escapeHtml(slot.activity_name)}: ${kids} × ${fmtRands(slot.price_per_child_cents)} = ${fmtRands(lineTotal)}`);
  });
  priceEl.innerHTML = lines.join('<br>') + (lines.length > 1 ? `<br><span style="margin-top:4px;display:inline-block;">Total: ${fmtRands(total)}</span>` : '');
}

async function submitBooking(e) {
  e.preventDefault();
  const errEl = document.getElementById('activities-error');
  errEl.textContent = '';
  errEl.style.display = 'none';

  if (selections.size === 0) {
    errEl.textContent = 'Please select at least one activity.';
    errEl.style.display = 'block';
    return;
  }

  const parentName = document.getElementById('parent-name').value.trim();
  const email = document.getElementById('parent-email').value.trim();
  const phone = document.getElementById('parent-phone').value.trim();
  const notes = document.getElementById('parent-notes').value.trim();
  const waiverAccepted = document.getElementById('waiver-checkbox').checked;

  if (!parentName || !email || !phone) {
    errEl.textContent = 'Please fill in your name, email and phone number.';
    errEl.style.display = 'block';
    return;
  }
  if (!waiverAccepted) {
    errEl.textContent = 'Please accept the waiver and house rules to continue.';
    errEl.style.display = 'block';
    return;
  }

  const items = Array.from(selections.entries()).map(([slotId, kidsCount]) => ({ slotId, kidsCount }));

  const btn = document.getElementById('pay-btn');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Redirecting to secure payment…';

  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/create-activity-checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY },
      body: JSON.stringify({
        items,
        parentName,
        email,
        phone,
        notes,
        waiverAccepted,
      }),
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok || !result.ok || !result.redirectUrl) {
      throw new Error(result.error || 'Could not start payment. Please try again.');
    }
    window.location.href = result.redirectUrl;
  } catch (err) {
    errEl.textContent = err.message || 'Something went wrong. Please try again.';
    errEl.style.display = 'block';
    btn.disabled = false;
    btn.textContent = originalText;
  }
}

function initActivities() {
  loadAvailability();
  document.getElementById('activities-booking-form').addEventListener('submit', submitBooking);
}

document.addEventListener('DOMContentLoaded', initActivities);
