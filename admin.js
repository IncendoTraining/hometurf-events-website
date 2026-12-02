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
  document.getElementById('bookings-table').style.display = 'none';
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

function renderTable() {
  const tbody = document.getElementById('bookings-tbody');
  const table = document.getElementById('bookings-table');
  const emptyMsg = document.getElementById('empty-msg');
  tbody.innerHTML = '';

  const rows = activeFilter === 'all' ? allBookings : allBookings.filter((b) => b.status === activeFilter);

  if (!rows.length) {
    table.style.display = 'none';
    emptyMsg.style.display = '';
    emptyMsg.textContent = allBookings.length ? `No ${activeFilter} bookings.` : 'No bookings yet.';
    return;
  }
  table.style.display = '';
  emptyMsg.style.display = 'none';

  rows.forEach((b) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(fmtDate(b.booking_date))}</strong><br><span style="color:var(--ink-soft);">${escapeHtml(b.time_slot)}</span></td>
      <td><strong>${escapeHtml(b.full_name)}</strong><br><a href="mailto:${escapeHtml(b.email)}" style="color:var(--sage-dark);">${escapeHtml(b.email)}</a><br><span style="color:var(--ink-soft);">${escapeHtml(b.phone)}</span></td>
      <td>${escapeHtml(b.event_type || '-')}<br><span style="color:var(--ink-soft);">${b.guests_kids || 0} kids / ${b.guests_adults || 0} adults</span></td>
      <td>${escapeHtml(b.guests_kids ?? '-')} / ${escapeHtml(b.guests_adults ?? '-')}</td>
      <td>${escapeHtml(b.package_label || '-')}${b.addons_label ? '<br><span style="color:var(--ink-soft);font-size:12.5px;">' + escapeHtml(b.addons_label) + '</span>' : ''}</td>
      <td style="max-width:220px;white-space:pre-wrap;">${escapeHtml(b.notes || '-')}</td>
      <td><span class="status-pill status-${escapeHtml(b.status)}">${escapeHtml(b.status)}</span></td>
      <td style="white-space:nowrap;"></td>
    `;
    const actionsTd = tr.lastElementChild;
    if (b.status !== 'confirmed') {
      const confirmBtn = document.createElement('button');
      confirmBtn.className = 'pill-btn';
      confirmBtn.type = 'button';
      confirmBtn.textContent = 'Confirm';
      confirmBtn.addEventListener('click', () => setStatus(b.id, 'confirmed'));
      actionsTd.appendChild(confirmBtn);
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
      actionsTd.appendChild(cancelBtn);
    }
    if (b.status !== 'pending') {
      const pendingBtn = document.createElement('button');
      pendingBtn.className = 'pill-btn';
      pendingBtn.type = 'button';
      pendingBtn.textContent = 'Reset to Pending';
      pendingBtn.addEventListener('click', () => setStatus(b.id, 'pending'));
      actionsTd.appendChild(pendingBtn);
    }
    tbody.appendChild(tr);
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
