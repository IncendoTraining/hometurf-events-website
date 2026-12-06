// HomeTurf Events — holiday activities booking page logic (plain JS).
// Loads live slot availability from Supabase, lets a parent pick a slot,
// fill in their details, accept the waiver, and pay via Yoco. The booking
// itself is only ever confirmed by the yoco-webhook Edge Function once
// Yoco confirms payment — this page just starts that process and hands
// off to Yoco's hosted checkout page.

const SUPABASE_URL = 'https://ykgsgdluushttqtmvvji.supabase.co';
const SUPABASE_KEY = 'sb_publishable_VrJWlNWU-ZIGcdwVLtNCxQ_allWKR1a';

let availability = []; // flat list of { activity_type_id, activity_name, price_per_child_cents, max_adults_per_child, recommended_age, slot_id, slot_date, start_time, end_time, max_kids, kids_held, kids_available }
let selectedSlotId = null;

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
  // Group by date, so each date is a clear header with its slots underneath.
  const byDate = {};
  availability.forEach((s) => {
    (byDate[s.slot_date] = byDate[s.slot_date] || []).push(s);
  });

  listEl.innerHTML = Object.keys(byDate).sort().map((date) => {
    const slots = byDate[date];
    return `
      <div style="margin-bottom:18px;">
        <div style="font-weight:700;font-size:15px;margin-bottom:10px;">${escapeHtml(fmtDate(date))}</div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          ${slots.map((s) => {
            const full = s.kids_available <= 0;
            const selected = s.slot_id === selectedSlotId;
            return `
            <button type="button" class="slot-btn" data-slot-id="${s.slot_id}" ${full ? 'disabled' : ''}
              style="padding:14px 18px;border-radius:14px;border:1.5px solid ${selected ? 'var(--sage-dark)' : 'var(--line)'};background:${selected ? 'var(--sage)' : '#fff'};color:${selected ? '#fff' : 'var(--ink)'};cursor:${full ? 'not-allowed' : 'pointer'};opacity:${full ? '.5' : '1'};text-align:left;min-width:170px;font-family:inherit;">
              <div style="font-weight:700;font-size:14.5px;">${escapeHtml(s.activity_name)}</div>
              <div style="font-size:13px;opacity:.85;margin-top:2px;">${escapeHtml(fmtTime(s.start_time))} – ${escapeHtml(fmtTime(s.end_time))}</div>
              <div style="font-size:12.5px;margin-top:6px;">${full ? 'Fully booked' : `${s.kids_available} spot${s.kids_available === 1 ? '' : 's'} left · ${fmtRands(s.price_per_child_cents)}/child`}</div>
            </button>`;
          }).join('')}
        </div>
      </div>`;
  }).join('');

  listEl.querySelectorAll('.slot-btn:not([disabled])').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedSlotId = btn.dataset.slotId;
      renderSlotList();
      renderForm();
    });
  });
}

function renderForm() {
  const formWrap = document.getElementById('activities-form-wrap');
  if (!selectedSlotId) {
    formWrap.style.display = 'none';
    return;
  }
  const slot = availability.find((s) => s.slot_id === selectedSlotId);
  if (!slot) {
    formWrap.style.display = 'none';
    return;
  }
  formWrap.style.display = '';
  document.getElementById('selected-slot-summary').innerHTML =
    `<strong>${escapeHtml(slot.activity_name)}</strong> — ${escapeHtml(fmtDate(slot.slot_date))}, ${escapeHtml(fmtTime(slot.start_time))}–${escapeHtml(fmtTime(slot.end_time))}` +
    (slot.recommended_age ? ` · Recommended age ${escapeHtml(slot.recommended_age)}` : '');
  document.getElementById('max-adults-note').textContent = `Up to ${slot.max_adults_per_child} adults per child, at no extra charge.`;
  updatePriceSummary();
}

function updatePriceSummary() {
  const slot = availability.find((s) => s.slot_id === selectedSlotId);
  if (!slot) return;
  const kids = Math.max(1, parseInt(document.getElementById('kids-count').value, 10) || 0);
  const maxAdults = slot.max_adults_per_child * kids;
  const adultsInput = document.getElementById('adults-count');
  adultsInput.max = String(maxAdults);
  let adults = parseInt(adultsInput.value, 10) || 0;
  if (adults > maxAdults) {
    adults = maxAdults;
    adultsInput.value = String(adults);
  }
  document.getElementById('max-adults-note').textContent = `Up to ${slot.max_adults_per_child} adults per child — max ${maxAdults} for ${kids} kid${kids === 1 ? '' : 's'}.`;
  const total = slot.price_per_child_cents * kids;
  document.getElementById('price-summary').textContent = `${kids} child${kids === 1 ? '' : 'ren'} × ${fmtRands(slot.price_per_child_cents)} = ${fmtRands(total)}`;
}

async function submitBooking(e) {
  e.preventDefault();
  const errEl = document.getElementById('activities-error');
  errEl.textContent = '';
  errEl.style.display = 'none';

  const slot = availability.find((s) => s.slot_id === selectedSlotId);
  if (!slot) {
    errEl.textContent = 'Please select a slot first.';
    errEl.style.display = 'block';
    return;
  }

  const parentName = document.getElementById('parent-name').value.trim();
  const email = document.getElementById('parent-email').value.trim();
  const phone = document.getElementById('parent-phone').value.trim();
  const kidsCount = parseInt(document.getElementById('kids-count').value, 10) || 0;
  const adultsCount = parseInt(document.getElementById('adults-count').value, 10) || 0;
  const notes = document.getElementById('parent-notes').value.trim();
  const waiverAccepted = document.getElementById('waiver-checkbox').checked;

  if (!parentName || !email || !phone) {
    errEl.textContent = 'Please fill in your name, email and phone number.';
    errEl.style.display = 'block';
    return;
  }
  if (kidsCount < 1) {
    errEl.textContent = 'Please enter at least 1 child.';
    errEl.style.display = 'block';
    return;
  }
  if (!waiverAccepted) {
    errEl.textContent = 'Please accept the waiver and house rules to continue.';
    errEl.style.display = 'block';
    return;
  }

  const btn = document.getElementById('pay-btn');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Redirecting to secure payment…';

  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/create-activity-checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY },
      body: JSON.stringify({
        slotId: selectedSlotId,
        parentName,
        email,
        phone,
        kidsCount,
        adultsCount,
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
  document.getElementById('kids-count').addEventListener('input', updatePriceSummary);
  document.getElementById('adults-count').addEventListener('input', updatePriceSummary);
  document.getElementById('activities-booking-form').addEventListener('submit', submitBooking);
}

document.addEventListener('DOMContentLoaded', initActivities);
