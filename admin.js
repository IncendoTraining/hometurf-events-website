// HomeTurf Events — bookings admin page.
// Gated by real Supabase Auth (email/password), not a hidden client-side check:
// the data itself is only reachable by a signed-in ("authenticated") session,
// enforced server-side by admin_list_bookings()/admin_set_booking_status().

const SUPABASE_URL = 'https://ykgsgdluushttqtmvvji.supabase.co';
const SUPABASE_KEY = 'sb_publishable_VrJWlNWU-ZIGcdwVLtNCxQ_allWKR1a';

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let allBookings = [];
let activeFilter = 'all';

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
      result.included = includedMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
    } else if (extraMatch && extraMatch[1]) {
      result.extra = extraMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
    }
  });
  return result;
}

function buildActionButtons(b) {
  const wrap = document.createElement('div');
  wrap.className = 'bc-actions';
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
  return wrap;
}

function renderTable() {
  const tbody = document.getElementById('bookings-tbody');
  const table = document.getElementById('bookings-table');
  const cardsWrap = document.getElementById('bookings-cards');
  const emptyMsg = document.getElementById('empty-msg');
  tbody.innerHTML = '';
  cardsWrap.innerHTML = '';

  const rows = activeFilter === 'all' ? allBookings : allBookings.filter((b) => b.status === activeFilter);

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

function initEvents() {
  document.getElementById('login-btn').addEventListener('click', handleLogin);
  document.getElementById('login-password').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleLogin();
  });
  document.getElementById('logout-btn').addEventListener('click', handleLogout);
  document.getElementById('refresh-btn').addEventListener('click', loadBookings);
  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.dataset.filter;
      renderTable();
    });
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  initEvents();
  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    showAdmin();
    loadBookings();
  } else {
    showLogin();
  }
});
