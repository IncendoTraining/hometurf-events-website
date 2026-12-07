// HomeTurf Events — bookings admin page.
// Gated by real Supabase Auth (email/password), not a hidden client-side check:
// the data itself is only reachable by a signed-in ("authenticated") session,
// enforced server-side by admin_list_bookings()/admin_set_booking_status().

const SUPABASE_URL = 'https://ykgsgdluushttqtmvvji.supabase.co';
const SUPABASE_KEY = 'sb_publishable_VrJWlNWU-ZIGcdwVLtNCxQ_allWKR1a';

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let allBookings = [];
let allActivityBookings = [];
let activeFilter = 'all';
let activeSort = 'created_desc';
let activeActivityFilter = 'all';
let activeActivityDateFilter = 'all';
let activeActivitySort = 'created_desc';
let editingId = null;
let activityEditingId = null;
let activeSection = 'party';

// Package names offered in the edit dropdown. Kept as a flat list of names
// here (not the full booking.js package data with pricing/includes, which
// the booking page owns) since the admin form only needs to relabel which
// package a booking is recorded under — the venue-side price adjustment, if
// any, is handled directly with the client rather than recomputed here.
const editPackageOptions = [
  'Sprout', 'Splash', 'Bud', 'Bloom', 'Blossom', 'Wildflower',
  'Bridal', 'Bridal 2.0', 'Baby', 'Baby 2.0',
  'Off-Site Decor — Bud', 'Off-Site Decor — Bloom', 'Off-Site Decor — Blossom', 'Off-Site Decor — Wildflower',
];
const editTimeSlotOptions = [
  '09:00 – 12:00', '10:00 – 13:00', '11:00 – 14:00',
  '12:00 – 15:00', '13:00 – 16:00', '14:00 – 17:00',
];

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function fmtDate(d) {
  if (!d) return '-';
  const [y, m, day] = d.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[parseInt(m, 10) - 1]} ${parseInt(day, 10)}, ${y}`;
}

function showLogin(message) {
  document.getElementById('login-view').style.display = '';
  document.getElementById('admin-view').style.display = 'none';
  document.getElementById('login-error').textContent = message || '';
}
function showAdmin() {
  document.getElementById('login-view').style.display = 'none';
  document.getElementById('admin-view').style.display = '';
}

async function handleLogin() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const btn = document.getElementById('login-btn');
  const errEl = document.getElementById('login-error');
  errEl.textContent = '';
  btn.disabled = true;
  btn.textContent = 'Signing in…';
  const { error } = await sb.auth.signInWithPassword({ email, password });
  btn.disabled = false;
  btn.textContent = 'Sign In';
  if (error) {
    errEl.textContent = error.message || 'Sign-in failed.';
    return;
  }
  showAdmin();
  loadBookings();
  loadActivityBookings();
  loadAvailability();
  loadDecorInvoices();
}

async function handleLogout() {
  await sb.auth.signOut();
  showLogin();
}

async function loadBookings() {
  const errEl = document.getElementById('admin-error');
  const loadingEl = document.getElementById('loading-msg');
  errEl.textContent = '';
  loadingEl.style.display = '';
  document.getElementById('bookings-table').classList.remove('has-rows');
  document.getElementById('bookings-cards').innerHTML = '';
  document.getElementById('empty-msg').style.display = 'none';

  const { data, error } = await sb.rpc('admin_list_bookings');
  loadingEl.style.display = 'none';
  if (error) {
    errEl.textContent = 'Could not load bookings: ' + error.message;
    return;
  }
  allBookings = data || [];
  renderTable();
}

async function setStatus(id, status) {
  const errEl = document.getElementById('admin-error');
  errEl.textContent = '';
  const { error } = await sb.rpc('admin_set_booking_status', { p_id: id, p_status: status });
  if (error) {
    errEl.textContent = 'Could not update booking: ' + error.message;
    return;
  }
  await loadBookings();
}

async function deleteBooking(id) {
  const errEl = document.getElementById('admin-error');
  errEl.textContent = '';
  const { error } = await sb.rpc('admin_delete_booking', { p_id: id });
  if (error) {
    errEl.textContent = 'Could not delete booking: ' + error.message;
    return;
  }
  await loadBookings();
}

// Splits on commas that are NOT inside parentheses, so an add-on label that
// itself contains a comma — e.g. "Photography (2hrs, HomeTurf Media)" —
// survives as one item instead of being torn in two at the inner comma.
function splitTopLevelCommas(s) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}

// The booking form saves add-ons as one string, e.g.:
//   "Included with package: A, B, C | Extra add-ons requested: D, E"
// Split it back into its two groups so the admin view can show "Included"
// and "Extra" separately instead of one undifferentiated blob of text.
function parseAddonsLabel(label) {
  const result = { included: [], extra: [] };
  if (!label) return result;
  label.split('|').forEach((part) => {
    const trimmed = part.trim();
    const includedMatch = trimmed.match(/^Included with package:\s*(.*)$/i);
    const extraMatch = trimmed.match(/^Extra add-ons requested:\s*(.*)$/i);
    if (includedMatch && includedMatch[1]) {
      result.included = splitTopLevelCommas(includedMatch[1]);
    } else if (extraMatch && extraMatch[1]) {
      result.extra = splitTopLevelCommas(extraMatch[1]);
    }
  });
  return result;
}

function buildActionButtons(b) {
  const wrap = document.createElement('div');
  wrap.className = 'bc-actions';
  const editBtn = document.createElement('button');
  editBtn.className = 'pill-btn';
  editBtn.type = 'button';
  editBtn.textContent = 'Edit';
  editBtn.addEventListener('click', () => openEditModal(b));
  wrap.appendChild(editBtn);
  if (b.status !== 'confirmed') {
    const confirmBtn = document.createElement('button');
    confirmBtn.className = 'pill-btn';
    confirmBtn.type = 'button';
    confirmBtn.textContent = 'Confirm';
    confirmBtn.addEventListener('click', () => setStatus(b.id, 'confirmed'));
    wrap.appendChild(confirmBtn);
  }
  if (b.status !== 'cancelled') {
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'pill-btn';
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => {
      if (confirm(`Mark the booking for ${b.full_name} (${fmtDate(b.booking_date)}, ${b.time_slot}) as cancelled?`)) {
        setStatus(b.id, 'cancelled');
      }
    });
    wrap.appendChild(cancelBtn);
  }
  if (b.status !== 'pending') {
    const pendingBtn = document.createElement('button');
    pendingBtn.className = 'pill-btn';
    pendingBtn.type = 'button';
    pendingBtn.textContent = 'Reset to Pending';
    pendingBtn.addEventListener('click', () => setStatus(b.id, 'pending'));
    wrap.appendChild(pendingBtn);
  }
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'pill-btn pill-btn-danger';
  deleteBtn.type = 'button';
  deleteBtn.textContent = 'Delete';
  deleteBtn.addEventListener('click', () => {
    if (confirm(`Permanently delete the booking for ${b.full_name} (${fmtDate(b.booking_date)}, ${b.time_slot})? This cannot be undone.`)) {
      deleteBooking(b.id);
    }
  });
  wrap.appendChild(deleteBtn);
  // Invoice type dropdown + (for a payment plan) a months selector, plus
  // the Generate button itself. Kept as one small inline control group
  // rather than a separate button per type, since most bookings will only
  // ever need one or two of these.
  const invoiceWrap = document.createElement('span');
  invoiceWrap.style.display = 'inline-flex';
  invoiceWrap.style.gap = '6px';
  invoiceWrap.style.alignItems = 'center';
  invoiceWrap.style.marginRight = '6px';
  invoiceWrap.style.marginBottom = '6px';

  const typeSel = document.createElement('select');
  typeSel.className = 'pill-btn';
  typeSel.style.cssText = 'font:inherit;padding:6px 10px;cursor:pointer;margin:0;';
  typeSel.innerHTML = `
    <option value="deposit">Deposit (50%)</option>
    <option value="final">Final Balance</option>
    <option value="installment">Payment Plan</option>
  `;

  const monthsSel = document.createElement('select');
  monthsSel.className = 'pill-btn';
  monthsSel.style.cssText = 'font:inherit;padding:6px 10px;cursor:pointer;margin:0;display:none;';
  for (let m = 3; m <= 12; m++) {
    const opt = document.createElement('option');
    opt.value = String(m);
    opt.textContent = `${m} months`;
    monthsSel.appendChild(opt);
  }
  typeSel.addEventListener('change', () => {
    monthsSel.style.display = typeSel.value === 'installment' ? '' : 'none';
  });

  const invoiceBtn = document.createElement('button');
  invoiceBtn.className = 'pill-btn';
  invoiceBtn.type = 'button';
  invoiceBtn.textContent = b.invoice_number ? `Re-send Invoice (${b.invoice_number})` : 'Generate Invoice';
  invoiceBtn.addEventListener('click', () => generateInvoice(b, invoiceBtn, typeSel.value, parseInt(monthsSel.value, 10)));

  invoiceWrap.appendChild(typeSel);
  invoiceWrap.appendChild(monthsSel);
  invoiceWrap.appendChild(invoiceBtn);
  wrap.appendChild(invoiceWrap);
  return wrap;
}

// Builds a draft invoice for this booking (via the generate-invoice edge
// function) and emails it to the venue owner only. On success, records an
// invoice number against the booking (admin_mark_invoice_generated) so the
// button can show "Re-send Invoice (INV-000X)" afterwards. Can be called
// again for the same booking — each call issues a fresh invoice number and
// overwrites the previously stored invoice, since figures (chairs, tables,
// etc.) or the invoice type itself may have changed since the last one.
async function generateInvoice(b, btn, invoiceType, installmentMonths) {
  const errEl = document.getElementById('admin-error');
  errEl.textContent = '';
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Generating…';

  try {
    const { data: marked, error: markErr } = await sb.rpc('admin_mark_invoice_generated', { p_id: b.id });
    if (markErr) throw new Error(markErr.message);

    const resp = await fetch(`${SUPABASE_URL}/functions/v1/generate-invoice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SUPABASE_KEY}`, 'apikey': SUPABASE_KEY },
      body: JSON.stringify({
        bookingId: b.id,
        invoiceNumber: marked.invoice_number,
        name: b.full_name,
        email: b.email,
        phone: b.phone,
        date: b.booking_date,
        time: b.time_slot,
        type: b.event_type,
        theme: b.theme,
        birthdayAge: b.birthday_age,
        guestsKids: b.guests_kids,
        guestsAdults: b.guests_adults,
        packageLabel: b.package_label,
        addonsLabel: b.addons_label,
        notes: b.notes,
        invoiceType: invoiceType || 'deposit',
        installmentMonths: installmentMonths || 3,
      }),
    });
    const result = await resp.json().catch(() => ({}));
    if (!resp.ok || result.ok === false) {
      throw new Error(result.error || `Request failed (${resp.status})`);
    }
    btn.textContent = `Re-send Invoice (${marked.invoice_number})`;
    await loadBookings();
  } catch (err) {
    errEl.textContent = 'Could not generate invoice: ' + err.message;
    btn.textContent = originalText;
  } finally {
    btn.disabled = false;
  }
}

// Returns a comparator for Array#sort matching the chosen sort option.
// "booking_date" = the event's own date (when the party happens);
// "created" = when the booking request itself was submitted.
function sortComparator(sort) {
  switch (sort) {
    case 'booking_date_desc':
      return (a, b) => (b.booking_date || '').localeCompare(a.booking_date || '') || (b.time_slot || '').localeCompare(a.time_slot || '');
    case 'created_desc':
      return (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0);
    case 'created_asc':
      return (a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0);
    case 'booking_date_asc':
    default:
      return (a, b) => (a.booking_date || '').localeCompare(b.booking_date || '') || (a.time_slot || '').localeCompare(b.time_slot || '');
  }
}

function renderTable() {
  const tbody = document.getElementById('bookings-tbody');
  const table = document.getElementById('bookings-table');
  const cardsWrap = document.getElementById('bookings-cards');
  const emptyMsg = document.getElementById('empty-msg');
  tbody.innerHTML = '';
  cardsWrap.innerHTML = '';

  const rows = (activeFilter === 'all' ? allBookings.slice() : allBookings.filter((b) => b.status === activeFilter)).sort(sortComparator(activeSort));

  if (!rows.length) {
    table.classList.remove('has-rows');
    emptyMsg.style.display = '';
    emptyMsg.textContent = allBookings.length ? `No ${activeFilter} bookings.` : 'No bookings yet.';
    return;
  }
  table.classList.add('has-rows');
  emptyMsg.style.display = 'none';

  rows.forEach((b) => {
    const addons = parseAddonsLabel(b.addons_label);

    // --- Wide-screen table row (unchanged shape, just no bare mailto link
    // taking over the whole cell on a touch tap) ---
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(fmtDate(b.booking_date))}</strong><br><span style="color:var(--ink-soft);">${escapeHtml(b.time_slot)}</span></td>
      <td><strong>${escapeHtml(b.full_name)}</strong><br><span style="color:var(--ink-soft);">${escapeHtml(b.email)}</span><br><span style="color:var(--ink-soft);">${escapeHtml(b.phone)}</span></td>
      <td>${escapeHtml(b.event_type || '-')}${b.theme || b.birthday_age ? `<br><span style="color:var(--ink-soft);">${[b.theme ? 'Theme: ' + escapeHtml(b.theme) : '', b.birthday_age ? 'Age: ' + escapeHtml(b.birthday_age) : ''].filter(Boolean).join(' · ')}</span>` : ''}<br><span style="color:var(--ink-soft);">${b.guests_kids || 0} kids / ${b.guests_adults || 0} adults</span></td>
      <td>${escapeHtml(b.guests_kids ?? '-')} / ${escapeHtml(b.guests_adults ?? '-')}</td>
      <td>${escapeHtml(b.package_label || '-')}${b.addons_label ? '<br><span style="color:var(--ink-soft);font-size:12.5px;">' + escapeHtml(b.addons_label) + '</span>' : ''}</td>
      <td style="max-width:220px;white-space:pre-wrap;">${escapeHtml(b.notes || '-')}</td>
      <td><span class="status-pill status-${escapeHtml(b.status)}">${escapeHtml(b.status)}</span></td>
      <td style="white-space:nowrap;"></td>
    `;
    tr.lastElementChild.appendChild(buildActionButtons(b));
    tbody.appendChild(tr);

    // --- Mobile/narrow card: package & add-ons grouped into clearly
    // labelled blocks instead of a dense table cell ---
    const card = document.createElement('div');
    card.className = 'booking-card';
    card.innerHTML = `
      <div class="bc-top">
        <div class="bc-datetime">${escapeHtml(fmtDate(b.booking_date))}<span>${escapeHtml(b.time_slot)}</span></div>
        <span class="status-pill status-${escapeHtml(b.status)}">${escapeHtml(b.status)}</span>
      </div>

      <div class="bc-guest">
        ${escapeHtml(b.full_name)}
        <span class="bc-contact-line"><a href="tel:${escapeHtml(b.phone)}">${escapeHtml(b.phone)}</a></span>
        <span class="bc-contact-line"><a href="mailto:${escapeHtml(b.email)}">${escapeHtml(b.email)}</a></span>
      </div>

      <div class="bc-meta-row">
        <span><strong>${escapeHtml(b.event_type || '-')}</strong></span>
        <span>${b.guests_kids || 0} kids / ${b.guests_adults || 0} adults</span>
      </div>
      ${b.theme || b.birthday_age ? `
      <div class="bc-meta-row">
        ${b.theme ? `<span>Theme: ${escapeHtml(b.theme)}</span>` : '<span></span>'}
        ${b.birthday_age ? `<span>Age: ${escapeHtml(b.birthday_age)}</span>` : ''}
      </div>` : ''}

      <div>
        <span class="bc-section-label">Package &amp; Add-Ons</span>
        <div class="bc-group">
          <div class="bc-pkg-name">${escapeHtml(b.package_label || 'No package selected')}</div>
          ${addons.included.length ? `
            <div class="bc-chip-row">
              ${addons.included.map((label) => `<span class="bc-chip included">${escapeHtml(label)}</span>`).join('')}
            </div>` : ''}
          ${addons.extra.length ? `
            <div class="bc-chip-row">
              ${addons.extra.map((label) => `<span class="bc-chip">+ ${escapeHtml(label)}</span>`).join('')}
            </div>` : ''}
          ${(!addons.included.length && !addons.extra.length) ? '<div style="font-size:12.5px;color:var(--ink-soft);margin-top:6px;">No add-ons</div>' : ''}
        </div>
      </div>

      ${b.notes ? `
        <div>
          <span class="bc-section-label">Notes</span>
          <div class="bc-notes">${escapeHtml(b.notes)}</div>
        </div>` : ''}
    `;
    card.appendChild(buildActionButtons(b));
    cardsWrap.appendChild(card);
  });
}

// --- Edit modal --------------------------------------------------------

function populateEditSelects() {
  const pkgSel = document.getElementById('edit-package');
  if (!pkgSel.childElementCount) {
    pkgSel.innerHTML = '<option value="">— No package —</option>' +
      editPackageOptions.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
  }
  const timeSel = document.getElementById('edit-time');
  if (!timeSel.childElementCount) {
    timeSel.innerHTML = editTimeSlotOptions.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
  }
}

function openEditModal(b) {
  populateEditSelects();
  editingId = b.id;
  document.getElementById('edit-error').textContent = '';
  document.getElementById('edit-conflict').classList.remove('show');

  document.getElementById('edit-name').value = b.full_name || '';
  document.getElementById('edit-email').value = b.email || '';
  document.getElementById('edit-phone').value = b.phone || '';
  document.getElementById('edit-status').value = b.status || 'pending';
  document.getElementById('edit-date').value = b.booking_date || '';
  const timeSel = document.getElementById('edit-time');
  // The booking may have been made with a time slot that isn't in the
  // current fixed list (e.g. legacy data) — add it as a one-off option
  // rather than silently dropping it when the modal opens.
  if (b.time_slot && !editTimeSlotOptions.includes(b.time_slot)) {
    const opt = document.createElement('option');
    opt.value = b.time_slot;
    opt.textContent = b.time_slot;
    timeSel.insertBefore(opt, timeSel.firstChild);
  }
  timeSel.value = b.time_slot || editTimeSlotOptions[0];
  document.getElementById('edit-type').value = b.event_type || '';
  document.getElementById('edit-theme').value = b.theme || '';
  document.getElementById('edit-age').value = b.birthday_age || '';
  document.getElementById('edit-guests-kids').value = b.guests_kids ?? '';
  document.getElementById('edit-guests-adults').value = b.guests_adults ?? '';
  const pkgSel = document.getElementById('edit-package');
  if (b.package_label && !editPackageOptions.includes(b.package_label)) {
    const opt = document.createElement('option');
    opt.value = b.package_label;
    opt.textContent = b.package_label;
    pkgSel.insertBefore(opt, pkgSel.firstChild);
  }
  pkgSel.value = b.package_label || '';
  document.getElementById('edit-addons').value = b.addons_label || '';
  document.getElementById('edit-notes').value = b.notes || '';

  document.getElementById('edit-overlay').classList.add('open');
}

function closeEditModal() {
  document.getElementById('edit-overlay').classList.remove('open');
  editingId = null;
}

async function saveEditModal() {
  if (!editingId) return;
  const errEl = document.getElementById('edit-error');
  const conflictEl = document.getElementById('edit-conflict');
  errEl.textContent = '';
  conflictEl.classList.remove('show');

  const saveBtn = document.getElementById('edit-save-btn');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving…';

  const val = (id) => document.getElementById(id).value.trim();
  const guestsKids = val('edit-guests-kids');
  const guestsAdults = val('edit-guests-adults');

  const { error } = await sb.rpc('admin_update_booking', {
    p_id: editingId,
    p_booking_date: val('edit-date') || null,
    p_time_slot: val('edit-time') || null,
    p_status: val('edit-status'),
    p_full_name: val('edit-name'),
    p_email: val('edit-email'),
    p_phone: val('edit-phone'),
    p_event_type: val('edit-type') || null,
    p_theme: val('edit-theme') || null,
    p_birthday_age: val('edit-age') || null,
    p_guests_kids: guestsKids ? parseInt(guestsKids, 10) : null,
    p_guests_adults: guestsAdults ? parseInt(guestsAdults, 10) : null,
    p_package_label: val('edit-package') || null,
    p_addons_label: val('edit-addons') || null,
    p_notes: val('edit-notes') || null,
  });

  saveBtn.disabled = false;
  saveBtn.textContent = 'Save Changes';

  if (error) {
    if (/date_conflict/i.test(error.message || '')) {
      conflictEl.classList.add('show');
    } else {
      errEl.textContent = 'Could not save: ' + error.message;
    }
    return;
  }

  closeEditModal();
  await loadBookings();
}

// ---- Holiday activity bookings (read-only for now) ----

function fmtRands(cents) {
  return 'R' + (cents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtTime(t) {
  return String(t).slice(0, 5);
}

async function loadActivityBookings() {
  const errEl = document.getElementById('activity-error');
  const loadingEl = document.getElementById('activity-loading-msg');
  const tableEl = document.getElementById('activity-table');
  errEl.textContent = '';
  loadingEl.style.display = '';
  // Visibility of the table itself (vs. the mobile cards) is owned by CSS
  // via the .has-rows class + the 860px media query — never set an inline
  // display here, or it would override that breakpoint on every screen size.
  tableEl.classList.remove('has-rows');
  document.getElementById('activity-empty-msg').style.display = 'none';

  const { data, error } = await sb.rpc('admin_list_activity_bookings');
  loadingEl.style.display = 'none';
  if (error) {
    errEl.textContent = 'Could not load activity bookings: ' + error.message;
    return;
  }
  allActivityBookings = data || [];
  buildActivityFilterBar();
  renderActivityTable();
}

// Read-only slot availability (spots left per bookable date/time), shown
// under the activity bookings list. Uses the same get_activity_availability
// RPC the public booking page itself reads from — it's already safe for
// any signed-in/anon caller (no customer PII, just slot capacity numbers).
async function loadAvailability() {
  const errEl = document.getElementById('availability-error');
  const loadingEl = document.getElementById('availability-loading-msg');
  const tableEl = document.getElementById('availability-table');
  const tbody = document.getElementById('availability-tbody');
  const emptyEl = document.getElementById('availability-empty-msg');
  errEl.textContent = '';
  loadingEl.style.display = '';
  tableEl.style.display = 'none';
  emptyEl.style.display = 'none';

  const { data, error } = await sb.rpc('get_activity_availability');
  loadingEl.style.display = 'none';
  if (error) {
    errEl.textContent = 'Could not load availability: ' + error.message;
    return;
  }
  const rows = (data || []).slice().sort((a, b) =>
    (a.slot_date || '').localeCompare(b.slot_date || '') || (a.start_time || '').localeCompare(b.start_time || '')
  );
  if (!rows.length) {
    emptyEl.style.display = '';
    return;
  }

  tbody.innerHTML = rows.map((s) => {
    const booked = s.max_kids - s.kids_available;
    const full = s.kids_available <= 0;
    return `
    <tr>
      <td>${escapeHtml(s.activity_name)}</td>
      <td>${escapeHtml(fmtDate(s.slot_date))}</td>
      <td>${fmtTime(s.start_time)}–${fmtTime(s.end_time)}</td>
      <td>${s.max_kids}</td>
      <td>${booked}</td>
      <td><strong style="${full ? 'color:#9c3b3b;' : ''}">${full ? 'Full' : s.kids_available}</strong></td>
    </tr>`;
  }).join('');
  tableEl.style.display = 'table';
}

// Rebuilds the filter tabs from whichever activities actually have
// bookings (e.g. "Holiday Splash"), so a new activity type just shows up
// here automatically rather than needing a hardcoded list kept in sync.
function buildActivityFilterBar() {
  const bar = document.getElementById('activity-filter-bar');
  const names = Array.from(new Set(allActivityBookings.map((b) => b.activity_name))).sort();

  // If the currently active filter no longer exists among the loaded
  // bookings (e.g. it was the only booking for that activity and it just
  // got deleted/changed), fall back to "All" rather than showing an empty
  // table with no obvious way back.
  if (activeActivityFilter !== 'all' && !names.includes(activeActivityFilter)) {
    activeActivityFilter = 'all';
    activeActivityDateFilter = 'all';
  }

  bar.innerHTML = '<button class="pill-btn activity-filter-btn" data-activity-filter="all" type="button">All</button>' +
    names.map((name) => `<button class="pill-btn activity-filter-btn" data-activity-filter="${escapeHtml(name)}" type="button">${escapeHtml(name)}</button>`).join('');

  bar.querySelectorAll('.activity-filter-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.activityFilter === activeActivityFilter);
    btn.addEventListener('click', () => {
      activeActivityFilter = btn.dataset.activityFilter;
      activeActivityDateFilter = 'all'; // switching activity resets which date sub-tab is selected
      bar.querySelectorAll('.activity-filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
      buildActivityDateFilterBar();
      renderActivityTable();
    });
  });

  buildActivityDateFilterBar();
}

// Second-row sub-tabs, e.g. under "Holiday Splash": one per date that
// activity actually has bookings on (11 Dec, 16 Dec, 18 Dec...), so an
// admin can narrow further to just one day's bookings. Hidden entirely
// when "All" activities are shown, since dates would mix across activities.
function buildActivityDateFilterBar() {
  const dateBar = document.getElementById('activity-date-filter-bar');

  if (activeActivityFilter === 'all') {
    dateBar.style.display = 'none';
    dateBar.innerHTML = '';
    activeActivityDateFilter = 'all';
    return;
  }

  const dates = Array.from(new Set(
    allActivityBookings.filter((b) => b.activity_name === activeActivityFilter).map((b) => b.slot_date)
  )).sort();

  if (activeActivityDateFilter !== 'all' && !dates.includes(activeActivityDateFilter)) {
    activeActivityDateFilter = 'all';
  }

  dateBar.style.display = 'flex';
  dateBar.innerHTML = '<button class="pill-btn activity-date-filter-btn" data-activity-date-filter="all" type="button">All dates</button>' +
    dates.map((d) => `<button class="pill-btn activity-date-filter-btn" data-activity-date-filter="${escapeHtml(d)}" type="button">${escapeHtml(fmtDate(d))}</button>`).join('');

  dateBar.querySelectorAll('.activity-date-filter-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.activityDateFilter === activeActivityDateFilter);
    btn.addEventListener('click', () => {
      activeActivityDateFilter = btn.dataset.activityDateFilter;
      dateBar.querySelectorAll('.activity-date-filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderActivityTable();
    });
  });
}

// Mirrors sortComparator() for party bookings: "slot_date" = when the
// activity session itself happens, "created" = when the booking was made.
function activitySortComparator(sort) {
  switch (sort) {
    case 'slot_date_desc':
      return (a, b) => (b.slot_date || '').localeCompare(a.slot_date || '') || (b.start_time || '').localeCompare(a.start_time || '');
    case 'created_desc':
      return (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0);
    case 'created_asc':
      return (a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0);
    case 'slot_date_asc':
    default:
      return (a, b) => (a.slot_date || '').localeCompare(b.slot_date || '') || (a.start_time || '').localeCompare(b.start_time || '');
  }
}

function renderActivityTable() {
  const tableEl = document.getElementById('activity-table');
  const tbody = document.getElementById('activity-tbody');
  const cardsWrap = document.getElementById('activity-cards');
  const emptyEl = document.getElementById('activity-empty-msg');
  tbody.innerHTML = '';
  cardsWrap.innerHTML = '';

  const rows = allActivityBookings
    .filter((b) => activeActivityFilter === 'all' || b.activity_name === activeActivityFilter)
    .filter((b) => activeActivityDateFilter === 'all' || b.slot_date === activeActivityDateFilter)
    .sort(activitySortComparator(activeActivitySort));

  if (!rows.length) {
    tableEl.classList.remove('has-rows');
    emptyEl.style.display = '';
    const label = activeActivityDateFilter === 'all'
      ? activeActivityFilter
      : `${activeActivityFilter} on ${fmtDate(activeActivityDateFilter)}`;
    emptyEl.textContent = allActivityBookings.length ? `No bookings for ${label}.` : 'No activity bookings yet.';
    return;
  }
  emptyEl.style.display = 'none';

  const statusColors = {
    pending: { bg: '#fdf3e0', color: '#8a6a1f' },
    confirmed: { bg: '#e7f0e3', color: '#3f6b32' },
    failed: { bg: '#fdeeee', color: '#9c3b3b' },
    cancelled: { bg: '#f1f1f1', color: '#666' },
  };

  rows.forEach((b) => {
    const sc = statusColors[b.status] || statusColors.pending;

    // --- Wide-screen table row ---
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${fmtDate(b.slot_date)}<br><span style="color:var(--ink-soft);font-size:12.5px;">${fmtTime(b.start_time)}–${fmtTime(b.end_time)}</span></td>
      <td>${escapeHtml(b.activity_name)}</td>
      <td>${escapeHtml(b.parent_name)}<br><span style="color:var(--ink-soft);font-size:12.5px;">${escapeHtml(b.email)} · ${escapeHtml(b.phone)}</span></td>
      <td>${b.kids_count}</td>
      <td>${fmtRands(b.amount_cents)}</td>
      <td><span class="status-pill" style="background:${sc.bg};color:${sc.color};">${escapeHtml(b.status)}</span></td>
      <td>${b.waiver_accepted ? '✓' : '—'}</td>
      <td style="white-space:nowrap;"></td>
    `;
    const tableEditBtn = document.createElement('button');
    tableEditBtn.className = 'pill-btn';
    tableEditBtn.type = 'button';
    tableEditBtn.textContent = 'Edit';
    tableEditBtn.addEventListener('click', () => openActivityEditModal(b));
    tr.lastElementChild.appendChild(tableEditBtn);
    const tableDeleteBtn = document.createElement('button');
    tableDeleteBtn.className = 'pill-btn pill-btn-danger';
    tableDeleteBtn.type = 'button';
    tableDeleteBtn.textContent = 'Delete';
    tableDeleteBtn.addEventListener('click', () => {
      if (confirm(`Permanently delete the ${b.activity_name} booking for ${b.parent_name} (${fmtDate(b.slot_date)}, ${fmtTime(b.start_time)}–${fmtTime(b.end_time)})? This cannot be undone.`)) {
        deleteActivityBooking(b.id);
      }
    });
    tr.lastElementChild.appendChild(tableDeleteBtn);
    tbody.appendChild(tr);

    // --- Mobile/narrow card ---
    const card = document.createElement('div');
    card.className = 'booking-card booking-card-compact';
    card.innerHTML = `
      <div class="bc-top">
        <div class="bc-datetime">${escapeHtml(b.activity_name)}<span>${escapeHtml(fmtDate(b.slot_date))} · ${escapeHtml(fmtTime(b.start_time))}–${escapeHtml(fmtTime(b.end_time))}</span></div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
          <span class="status-pill" style="background:${sc.bg};color:${sc.color};">${escapeHtml(b.status)}</span>
          <span style="font-size:12.5px;color:var(--ink-soft);">${b.kids_count} kid${b.kids_count === 1 ? '' : 's'} · ${fmtRands(b.amount_cents)}</span>
        </div>
      </div>

      <div class="bc-guest">
        ${escapeHtml(b.parent_name)}
        <span class="bc-contact-line"><a href="tel:${escapeHtml(b.phone)}">${escapeHtml(b.phone)}</a></span>
        <span class="bc-contact-line"><a href="mailto:${escapeHtml(b.email)}">${escapeHtml(b.email)}</a></span>
      </div>
    `;
    const cardEditBtn = document.createElement('button');
    cardEditBtn.className = 'pill-btn';
    cardEditBtn.type = 'button';
    cardEditBtn.textContent = 'Edit';
    cardEditBtn.addEventListener('click', () => openActivityEditModal(b));
    const cardDeleteBtn = document.createElement('button');
    cardDeleteBtn.className = 'pill-btn pill-btn-danger';
    cardDeleteBtn.type = 'button';
    cardDeleteBtn.textContent = 'Delete';
    cardDeleteBtn.addEventListener('click', () => {
      if (confirm(`Permanently delete the ${b.activity_name} booking for ${b.parent_name} (${fmtDate(b.slot_date)}, ${fmtTime(b.start_time)}–${fmtTime(b.end_time)})? This cannot be undone.`)) {
        deleteActivityBooking(b.id);
      }
    });
    const cardActions = document.createElement('div');
    cardActions.className = 'bc-actions';
    cardActions.appendChild(cardEditBtn);
    cardActions.appendChild(cardDeleteBtn);
    card.appendChild(cardActions);
    cardsWrap.appendChild(card);
  });
  tableEl.classList.add('has-rows');
}

// --- Edit activity booking modal ---------------------------------------

function openActivityEditModal(b) {
  activityEditingId = b.id;
  document.getElementById('activity-edit-error').textContent = '';
  document.getElementById('activity-edit-subtitle').textContent =
    `${b.activity_name} — ${fmtDate(b.slot_date)}, ${fmtTime(b.start_time)}–${fmtTime(b.end_time)}`;

  document.getElementById('activity-edit-name').value = b.parent_name || '';
  document.getElementById('activity-edit-email').value = b.email || '';
  document.getElementById('activity-edit-phone').value = b.phone || '';
  document.getElementById('activity-edit-status').value = b.status || 'pending';
  document.getElementById('activity-edit-kids').value = b.kids_count ?? '';
  document.getElementById('activity-edit-amount').value = (b.amount_cents / 100).toFixed(2);
  document.getElementById('activity-edit-notes').value = b.notes || '';

  document.getElementById('activity-edit-overlay').classList.add('open');
}

function closeActivityEditModal() {
  document.getElementById('activity-edit-overlay').classList.remove('open');
  activityEditingId = null;
}

async function saveActivityEditModal() {
  if (!activityEditingId) return;
  const errEl = document.getElementById('activity-edit-error');
  errEl.textContent = '';

  const saveBtn = document.getElementById('activity-edit-save-btn');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving…';

  const val = (id) => document.getElementById(id).value.trim();
  const kids = parseInt(val('activity-edit-kids'), 10);
  const rands = parseFloat(val('activity-edit-amount'));

  const { error } = await sb.rpc('admin_update_activity_booking', {
    p_id: activityEditingId,
    p_status: val('activity-edit-status'),
    p_parent_name: val('activity-edit-name'),
    p_email: val('activity-edit-email'),
    p_phone: val('activity-edit-phone'),
    p_kids_count: Number.isFinite(kids) ? kids : null,
    p_amount_cents: Number.isFinite(rands) ? Math.round(rands * 100) : null,
    p_notes: val('activity-edit-notes') || null,
  });

  saveBtn.disabled = false;
  saveBtn.textContent = 'Save Changes';

  if (error) {
    errEl.textContent = 'Could not save: ' + error.message;
    return;
  }

  closeActivityEditModal();
  await loadActivityBookings();
  await loadAvailability();
}

async function deleteActivityBooking(id) {
  const errEl = document.getElementById('activity-error');
  errEl.textContent = '';
  const { error } = await sb.rpc('admin_delete_activity_booking', { p_id: id });
  if (error) {
    errEl.textContent = 'Could not delete activity booking: ' + error.message;
    return;
  }
  await loadActivityBookings();
  await loadAvailability();
}

// ---- Off-site decor invoices ----
// Always generated from a blank form (never from a saved booking/inquiry
// row) — picking a tier just preloads its package name + price into the
// request sent to generate-decor-invoice. invoice_number comes from
// admin_create_decor_invoice, which draws on the SAME sequence as
// admin_mark_invoice_generated, so numbering stays one continuous series
// across party-booking and off-site decor invoices.

const DECOR_TIER_PRICES_RANDS = { Bud: 3000, Bloom: 4500, Blossom: 7500, Wildflower: null };

let allDecorInvoices = [];

async function generateDecorInvoice() {
  const errEl = document.getElementById('decor-error');
  errEl.textContent = '';
  const btn = document.getElementById('decor-generate-btn');

  const val = (id) => document.getElementById(id).value.trim();
  const name = val('decor-name');
  const email = val('decor-email');
  const phone = val('decor-phone');
  const date = val('decor-date');
  const tier = val('decor-tier');
  const location = val('decor-location');
  const notes = val('decor-notes');
  const transportStr = val('decor-transport');

  if (!name) {
    errEl.textContent = 'Client name is required.';
    return;
  }

  const transportCents = transportStr ? Math.round(parseFloat(transportStr) * 100) : null;

  btn.disabled = true;
  btn.textContent = 'Generating…';

  try {
    const { data: created, error: createErr } = await sb.rpc('admin_create_decor_invoice', {
      p_full_name: name,
      p_email: email || null,
      p_phone: phone || null,
      p_event_date: date || null,
      p_drop_off_location: location || null,
      p_tier_label: tier || null,
      p_transport_cents: transportCents,
      p_notes: notes || null,
    });
    if (createErr) throw new Error(createErr.message);

    const resp = await fetch(`${SUPABASE_URL}/functions/v1/generate-decor-invoice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SUPABASE_KEY}`, 'apikey': SUPABASE_KEY },
      body: JSON.stringify({
        invoiceId: created.id,
        invoiceNumber: created.invoice_number,
        name,
        email,
        phone,
        date: date || null,
        dropOffLocation: location,
        tierLabel: tier,
        transportCents,
        notes,
      }),
    });
    const result = await resp.json().catch(() => ({}));
    if (!resp.ok || result.ok === false) {
      throw new Error(result.error || `Request failed (${resp.status})`);
    }

    // Clear the form for the next one, since this never prefills from a
    // saved record.
    document.getElementById('decor-name').value = '';
    document.getElementById('decor-email').value = '';
    document.getElementById('decor-phone').value = '';
    document.getElementById('decor-date').value = '';
    document.getElementById('decor-tier').value = '';
    document.getElementById('decor-transport').value = '';
    document.getElementById('decor-location').value = '';
    document.getElementById('decor-notes').value = '';

    await loadDecorInvoices();
  } catch (err) {
    errEl.textContent = 'Could not generate invoice: ' + err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Generate Invoice';
  }
}

async function loadDecorInvoices() {
  const errEl = document.getElementById('decor-list-error');
  const loadingEl = document.getElementById('decor-list-loading-msg');
  const cardsWrap = document.getElementById('decor-cards');
  const emptyEl = document.getElementById('decor-list-empty-msg');
  errEl.textContent = '';
  loadingEl.style.display = '';
  cardsWrap.innerHTML = '';
  emptyEl.style.display = 'none';

  const { data, error } = await sb
    .from('offsite_decor_invoices')
    .select('*')
    .order('created_at', { ascending: false });

  loadingEl.style.display = 'none';
  if (error) {
    errEl.textContent = 'Could not load decor invoices: ' + error.message;
    return;
  }
  allDecorInvoices = data || [];

  if (!allDecorInvoices.length) {
    emptyEl.style.display = '';
    return;
  }

  allDecorInvoices.forEach((inv) => {
    const card = document.createElement('div');
    card.className = 'booking-card booking-card-compact';
    const invoiceUrl = `https://hometurf-events.onrender.com/decor-invoice.html?id=${encodeURIComponent(inv.id)}`;
    card.innerHTML = `
      <div class="bc-top">
        <div class="bc-datetime">${escapeHtml(inv.invoice_number || '-')}<span>${escapeHtml(inv.tier_label || 'Custom')}${inv.event_date ? ' · ' + escapeHtml(fmtDate(inv.event_date)) : ''}</span></div>
      </div>
      <div class="bc-guest">
        ${escapeHtml(inv.full_name)}
        ${inv.phone ? `<span class="bc-contact-line"><a href="tel:${escapeHtml(inv.phone)}">${escapeHtml(inv.phone)}</a></span>` : ''}
        ${inv.email ? `<span class="bc-contact-line"><a href="mailto:${escapeHtml(inv.email)}">${escapeHtml(inv.email)}</a></span>` : ''}
      </div>
      ${inv.drop_off_location ? `<div class="bc-meta-row"><span>${escapeHtml(inv.drop_off_location)}</span></div>` : ''}
    `;
    const viewLink = document.createElement('a');
    viewLink.href = invoiceUrl;
    viewLink.target = '_blank';
    viewLink.rel = 'noopener';
    viewLink.className = 'pill-btn';
    viewLink.textContent = 'View Invoice';
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'pill-btn pill-btn-danger';
    deleteBtn.type = 'button';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => {
      if (confirm(`Permanently delete the decor invoice for ${inv.full_name} (${inv.invoice_number || 'no number'})? This cannot be undone.`)) {
        deleteDecorInvoice(inv.id);
      }
    });
    const actions = document.createElement('div');
    actions.className = 'bc-actions';
    actions.appendChild(viewLink);
    actions.appendChild(deleteBtn);
    card.appendChild(actions);
    cardsWrap.appendChild(card);
  });
}

async function deleteDecorInvoice(id) {
  const errEl = document.getElementById('decor-list-error');
  errEl.textContent = '';
  const { error } = await sb.from('offsite_decor_invoices').delete().eq('id', id);
  if (error) {
    errEl.textContent = 'Could not delete decor invoice: ' + error.message;
    return;
  }
  await loadDecorInvoices();
}

function initEvents() {
  document.getElementById('login-btn').addEventListener('click', handleLogin);
  document.getElementById('login-password').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleLogin();
  });
  document.getElementById('logout-btn').addEventListener('click', handleLogout);
  // The Refresh button's action depends on which section tab is active —
  // wired up by switchSection() via .onclick rather than here, so there's
  // exactly one handler at a time instead of both sections reloading together.
  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.dataset.filter;
      renderTable();
    });
  });
  document.getElementById('sort-select').addEventListener('change', (e) => {
    activeSort = e.target.value;
    renderTable();
  });
  document.getElementById('activity-sort-select').addEventListener('change', (e) => {
    activeActivitySort = e.target.value;
    renderActivityTable();
  });

  document.getElementById('edit-cancel-btn').addEventListener('click', closeEditModal);
  document.getElementById('edit-save-btn').addEventListener('click', saveEditModal);
  document.getElementById('edit-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'edit-overlay') closeEditModal();
  });

  document.getElementById('activity-edit-cancel-btn').addEventListener('click', closeActivityEditModal);
  document.getElementById('activity-edit-save-btn').addEventListener('click', saveActivityEditModal);
  document.getElementById('activity-edit-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'activity-edit-overlay') closeActivityEditModal();
  });

  document.querySelectorAll('.section-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchSection(btn.dataset.section));
  });

  document.getElementById('decor-generate-btn').addEventListener('click', generateDecorInvoice);
}

function switchSection(section) {
  activeSection = section;
  document.querySelectorAll('.section-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.section === section);
  });
  document.getElementById('party-section').style.display = section === 'party' ? '' : 'none';
  document.getElementById('activity-section').style.display = section === 'activity' ? '' : 'none';
  document.getElementById('decor-section').style.display = section === 'decor' ? '' : 'none';
  document.getElementById('section-title').textContent =
    section === 'party' ? 'Booking Requests' : section === 'activity' ? 'Activity Bookings' : 'Decor Invoices';
  document.getElementById('refresh-btn').onclick = section === 'party'
    ? loadBookings
    : section === 'activity'
    ? () => { loadActivityBookings(); loadAvailability(); }
    : loadDecorInvoices;
}

document.addEventListener('DOMContentLoaded', async () => {
  initEvents();
  switchSection('party');
  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    showAdmin();
    loadBookings();
    loadActivityBookings();
    loadAvailability();
    loadDecorInvoices();
  } else {
    showLogin();
  }
});
