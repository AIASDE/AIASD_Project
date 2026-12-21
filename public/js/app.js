/* ==========================================================================
   HemaLink Application Controller
   ========================================================================== */

(() => {
  const state = {
    user: API.getSavedUser(),
    view: 'landing', // 'landing' | 'portal'
    activeTab: 'overview',
    requests: [],
    inventory: [],
    drives: [],
    donors: []
  };

  // DOM References
  const landingView = document.getElementById('landingView');
  const portalView = document.getElementById('portalView');
  const portalContent = document.getElementById('portalContent');
  const authUserArea = document.getElementById('authUserArea');
  const guestAuthArea = document.getElementById('guestAuthArea');
  const userAvatarText = document.getElementById('userAvatarText');
  const userRoleLabel = document.getElementById('userRoleLabel');
  const toggleViewBtn = document.getElementById('toggleViewBtn');
  const portalGreeting = document.getElementById('portalGreeting');
  const portalRoleBadge = document.getElementById('portalRoleBadge');
  const portalQuickActionBtn = document.getElementById('portalQuickActionBtn');

  const authModal = document.getElementById('authModal');
  const actionModal = document.getElementById('actionModal');
  const actionModalTitle = document.getElementById('actionModalTitle');
  const actionModalBody = document.getElementById('actionModalBody');
  const toastContainer = document.getElementById('toastContainer');

  // ========================================================================
  // Utilities
  // ========================================================================

  function toast(message, type = 'success') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDate(val) {
    if (!val) return '—';
    const d = new Date(val);
    return isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function urgencyBadge(urgency) {
    const u = String(urgency || 'NORMAL').toUpperCase();
    if (u === 'CRITICAL') return '<span class="badge badge-critical">CRITICAL</span>';
    if (u === 'URGENT') return '<span class="badge badge-urgent">URGENT</span>';
    return '<span class="badge badge-info">NORMAL</span>';
  }

  function statusBadge(status) {
    const s = String(status || '').toUpperCase();
    if (['FULFILLED', 'AVAILABLE', 'ACTIVE', 'CONFIRMED', 'RESERVED', 'ELIGIBLE'].includes(s)) {
      return `<span class="badge badge-ok">${escapeHtml(s)}</span>`;
    }
    if (['ESCALATED', 'EXPIRED', 'CANCELLED', 'DEPLETED', 'CRITICAL'].includes(s)) {
      return `<span class="badge badge-critical">${escapeHtml(s)}</span>`;
    }
    if (['PENDING', 'PARTIALLY_FULFILLED', 'LOW_STOCK'].includes(s)) {
      return `<span class="badge badge-urgent">${escapeHtml(s)}</span>`;
    }
    return `<span class="badge badge-neutral">${escapeHtml(s || 'UNKNOWN')}</span>`;
  }

  function openActionModal(title, html) {
    actionModalTitle.textContent = title;
    actionModalBody.innerHTML = html;
    actionModal.classList.remove('hidden');
  }

  function closeActionModal() {
    actionModal.classList.add('hidden');
    actionModalBody.innerHTML = '';
  }

  function openAuthModal() {
    authModal.classList.remove('hidden');
  }

  function closeAuthModal() {
    authModal.classList.add('hidden');
  }

  // ========================================================================
  // Role-Based Access Control (RBAC) Policy
  // Mirrors backend authorization rules & Laboratory 7 security fixes
  // ========================================================================

  const ROLE_ACCESS = {
    DONOR: {
      tabs: ['donors', 'drives'],
      defaultTab: 'donors',
      labels: { donors: 'My Profile & Eligibility', drives: 'Donation Drives' },
      quickAction: null
    },
    PATIENT: {
      tabs: ['overview', 'requests', 'drives'],
      defaultTab: 'requests',
      labels: { overview: 'Overview', requests: 'My Blood Requests', drives: 'Donation Drives' },
      quickAction: { label: '+ Request Blood', handler: () => openCreateRequestModal() }
    },
    HOSPITAL: {
      tabs: ['overview', 'requests', 'inventory', 'donors', 'reports'],
      defaultTab: 'overview',
      labels: { donors: 'Donor Directory', reports: 'Reports' },
      quickAction: { label: '+ Create Blood Request', handler: () => openCreateRequestModal() }
    },
    BLOOD_BANK_STAFF: {
      tabs: ['overview', 'inventory', 'reservations', 'requests', 'drives', 'donors', 'reports'],
      defaultTab: 'overview',
      labels: { donors: 'Donors & Eligibility', reports: 'Reports' },
      quickAction: { label: '+ Create Blood Request', handler: () => openCreateRequestModal() }
    },
    ADMIN: {
      tabs: ['overview', 'requests', 'inventory', 'reservations', 'drives', 'donors', 'reports'],
      defaultTab: 'overview',
      labels: { donors: 'Donors & Eligibility', reports: 'Reports & Audit' },
      quickAction: { label: '+ Create Blood Request', handler: () => openCreateRequestModal() }
    }
  };

  function getRolePolicy(role) {
    return ROLE_ACCESS[role] || ROLE_ACCESS.DONOR;
  }

  function applyRoleNavigation() {
    if (!state.user) return;
    const policy = getRolePolicy(state.user.role);
    const defaultLabels = {
      overview: 'Overview',
      requests: 'Emergency Requests',
      inventory: 'Blood Inventory',
      reservations: 'Reservations',
      drives: 'Donation Drives',
      donors: 'Donors & Eligibility',
      reports: 'Reports & Audit'
    };

    document.querySelectorAll('#portalTabs .portal-tab').forEach((btn) => {
      const tab = btn.dataset.tab;
      const allowed = policy.tabs.includes(tab);
      btn.classList.toggle('hidden', !allowed);
      btn.textContent = (policy.labels && policy.labels[tab]) || defaultLabels[tab] || tab;
    });

    if (policy.quickAction) {
      portalQuickActionBtn.classList.remove('hidden');
      portalQuickActionBtn.textContent = policy.quickAction.label;
    } else {
      portalQuickActionBtn.classList.add('hidden');
    }

    if (!policy.tabs.includes(state.activeTab)) {
      state.activeTab = policy.defaultTab;
    }
  }

  // ========================================================================
  // Navigation & View Switching
  // ========================================================================

  function syncHeaderUI() {
    if (state.user && API.getToken()) {
      authUserArea.classList.remove('hidden');
      authUserArea.style.display = 'flex';
      authUserArea.style.alignItems = 'center';
      authUserArea.style.gap = '10px';
      guestAuthArea.classList.add('hidden');

      const displayName = state.user.profile?.name || state.user.email || 'User';
      userAvatarText.textContent = displayName.charAt(0).toUpperCase();
      userRoleLabel.textContent = `${displayName} (${state.user.role})`;
      toggleViewBtn.textContent = state.view === 'portal' ? 'Public Home' : 'Clinical Portal';
    } else {
      authUserArea.classList.add('hidden');
      guestAuthArea.classList.remove('hidden');
    }
  }

  function switchView(targetView, tab = null) {
    if (targetView === 'portal' && (!state.user || !API.getToken())) {
      openAuthModal();
      return;
    }
    state.view = targetView;
    if (tab) state.activeTab = tab;

    if (state.view === 'portal') {
      landingView.classList.add('hidden');
      portalView.classList.remove('hidden');
      document.getElementById('publicNavLinks')?.classList.add('hidden');
      const name = state.user.profile?.name || state.user.email;
      portalGreeting.textContent = `Welcome, ${name}`;
      portalRoleBadge.textContent = `${state.user.role} Workspace`;
      applyRoleNavigation();
      renderPortalTab(state.activeTab);
    } else {
      portalView.classList.add('hidden');
      landingView.classList.remove('hidden');
      document.getElementById('publicNavLinks')?.classList.remove('hidden');
    }
    syncHeaderUI();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ========================================================================
  // Public Landing Clinical Tools
  // ========================================================================

  document.getElementById('compatForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const donorGroup = document.getElementById('compatDonorGroup').value;
    const recipientGroup = document.getElementById('compatRecipientGroup').value;
    const component = document.getElementById('compatComponent').value;
    const resultBox = document.getElementById('compatResult');

    try {
      const res = await API.checkCompatibility(donorGroup, recipientGroup, component);
      const d = res.data;
      const ok = Boolean(d.compatible ?? d.is_compatible);
      resultBox.classList.remove('hidden', 'ok', 'bad');
      resultBox.classList.add(ok ? 'ok' : 'bad');
      resultBox.innerHTML = `
        <strong>${ok ? 'Compatible Match' : 'Incompatible Pair'}</strong>
        <div style="margin-top:4px;">
          Donor <b>${escapeHtml(donorGroup)}</b> &rarr; Recipient <b>${escapeHtml(recipientGroup)}</b> (${escapeHtml(component)})
        </div>
        ${d.reason ? `<div style="margin-top:4px;font-size:0.82rem;">${escapeHtml(d.reason)}</div>` : ''}
      `;
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  document.getElementById('eligForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const age = Number(document.getElementById('eligAge').value);
    const weight = Number(document.getElementById('eligWeight').value);
    const lastDonation = document.getElementById('eligLastDonation').value || null;
    const resultBox = document.getElementById('eligResult');

    try {
      const res = await API.evaluateEligibility({
        donor: {
          age,
          weight,
          last_donation_date: lastDonation
        },
        component: 'WHOLE_BLOOD'
      });
      const d = res.data;
      resultBox.classList.remove('hidden', 'ok', 'bad');
      resultBox.classList.add(d.is_eligible ? 'ok' : 'bad');
      resultBox.innerHTML = `
        <strong>${d.is_eligible ? 'Eligible to Donate' : 'Currently Deferred'}</strong>
        <div style="margin-top:4px;font-size:0.84rem;">
          ${d.reasons && d.reasons.length ? d.reasons.map(escapeHtml).join(' &bull; ') : 'All clinical thresholds (age 18–65, weight &ge; 50kg, 90-day interval) satisfied.'}
        </div>
      `;
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  // ========================================================================
  // Auth Modal Handlers (Login, Register, Demo Roles)
  // ========================================================================

  document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-auth-mode]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const mode = btn.dataset.authMode;
      document.getElementById('loginForm').classList.toggle('hidden', mode !== 'login');
      document.getElementById('registerForm').classList.toggle('hidden', mode !== 'register');
      document.getElementById('authModalTitle').textContent = mode === 'login' ? 'Sign In to HemaLink' : 'Create HemaLink Account';
    });
  });

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    try {
      const res = await API.login(email, password);
      API.setSession(res.data.token, res.data.user);
      state.user = res.data.user;
      closeAuthModal();
      toast(`Signed in as ${res.data.user.role}`);
      switchView('portal', getRolePolicy(res.data.user.role).defaultTab);
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const role = document.getElementById('regRole').value;
    const name = document.getElementById('regName').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const phone = document.getElementById('regPhone').value.trim();
    const bloodGroup = document.getElementById('regBloodGroup').value;
    const city = document.getElementById('regCity').value.trim() || 'Bengaluru';
    const password = document.getElementById('regPassword').value;

    const payload = {
      email,
      password,
      phone,
      role,
      profile: {
        name,
        bloodGroup,
        age: 26,
        weight: 65,
        city,
        state: 'Karnataka'
      }
    };

    try {
      await API.register(payload);
      const loginRes = await API.login(email, password);
      API.setSession(loginRes.data.token, loginRes.data.user);
      state.user = loginRes.data.user;
      closeAuthModal();
      toast('Account created & signed in');
      switchView('portal', getRolePolicy(loginRes.data.user.role).defaultTab);
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  document.querySelectorAll('[data-demo-email]').forEach((chip) => {
    chip.addEventListener('click', async () => {
      const email = chip.dataset.demoEmail;
      try {
        const res = await API.login(email, 'Password123!');
        API.setSession(res.data.token, res.data.user);
        state.user = res.data.user;
        closeAuthModal();
        toast(`Signed in as ${res.data.user.role}`);
        switchView('portal', getRolePolicy(res.data.user.role).defaultTab);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  // ========================================================================
  // Portal Tab Rendering
  // ========================================================================

  async function renderPortalTab(tab) {
    const policy = getRolePolicy(state.user?.role);
    if (!policy.tabs.includes(tab)) {
      tab = policy.defaultTab;
    }
    state.activeTab = tab;
    document.querySelectorAll('#portalTabs .portal-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    portalContent.innerHTML = `<div class="panel"><p style="color:var(--text-secondary);">Loading ${escapeHtml(tab)}...</p></div>`;

    try {
      if (tab === 'overview') await renderOverviewTab();
      else if (tab === 'requests') await renderRequestsTab();
      else if (tab === 'inventory') await renderInventoryTab();
      else if (tab === 'reservations') await renderReservationsTab();
      else if (tab === 'drives') await renderDrivesTab();
      else if (tab === 'donors') await renderDonorsTab();
      else if (tab === 'reports') await renderReportsTab();
    } catch (err) {
      portalContent.innerHTML = `<div class="panel"><div class="result-box bad"><strong>Unable to load view:</strong> ${escapeHtml(err.message)}</div></div>`;
    }
  }

  async function renderOverviewTab() {
    const [dashRes, reqRes, driveRes] = await Promise.all([
      API.getDashboard().catch(() => ({ data: {} })),
      API.listRequests().catch(() => ({ data: [] })),
      API.listDrives().catch(() => ({ data: [] }))
    ]);

    const kpi = dashRes.data || {};
    const requests = reqRes.data || [];
    const drives = driveRes.data || [];
    state.requests = requests;
    state.drives = drives;

    const totalDonors = kpi.total_donors ?? kpi.donors_count ?? '—';
    const totalUnits = kpi.total_available_blood_units ?? kpi.total_available_units ?? kpi.available_units ?? '—';
    const activeReqs = requests.filter((r) => !['FULFILLED', 'CANCELLED'].includes(r.status)).length;
    const upcomingDrives = drives.length;

    portalContent.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Active Blood Requests</div>
          <div class="kpi-value">${activeReqs}</div>
          <div class="kpi-sub">${requests.length} total tracked</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Available Units</div>
          <div class="kpi-value">${escapeHtml(totalUnits)}</div>
          <div class="kpi-sub">Verified non-expired stock</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Registered Donors</div>
          <div class="kpi-value">${escapeHtml(totalDonors)}</div>
          <div class="kpi-sub">Privacy-protected directory</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Donation Drives</div>
          <div class="kpi-value">${upcomingDrives}</div>
          <div class="kpi-sub">Capacity-locked schedules</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">Recent Emergency Requests</h3>
          <button type="button" class="btn btn-secondary btn-sm" id="ovViewAllReqBtn">View All Requests</button>
        </div>
        ${renderRequestsTable(state.user.role === 'PATIENT' ? requests.filter((r) => r.patient_id === state.user.userId).slice(0, 5) : requests.slice(0, 5))}
      </div>
    `;

    document.getElementById('ovViewAllReqBtn')?.addEventListener('click', () => renderPortalTab('requests'));
    bindRequestRowActions();
  }

  function renderRequestsTable(requests) {
    if (!requests.length) {
      return '<p style="color:var(--text-secondary);">No emergency blood requests found.</p>';
    }
    const canManage = ['BLOOD_BANK_STAFF', 'ADMIN', 'HOSPITAL'].includes(state.user.role);
    return `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Request ID</th>
              <th>Blood &amp; Component</th>
              <th>Qty</th>
              <th>Urgency</th>
              <th>Status</th>
              <th>Required By</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${requests.map((r) => `
              <tr>
                <td><strong>${escapeHtml(r.req_id)}</strong></td>
                <td><span class="blood-pill">${escapeHtml(r.blood_group)}</span> <span style="color:var(--text-secondary);font-size:0.8rem;">${escapeHtml(r.component)}</span></td>
                <td>${escapeHtml(r.fulfilled_quantity || 0)} / ${escapeHtml(r.quantity ?? r.required_quantity)}</td>
                <td>${urgencyBadge(r.urgency)}</td>
                <td>${statusBadge(r.status)}</td>
                <td>${formatDate(r.required_by)}</td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${canManage ? `<button type="button" class="btn btn-secondary btn-sm" data-rank-req="${escapeHtml(r.req_id)}">Rank Donors</button>` : '<span style="color:var(--text-secondary);font-size:0.8rem;">—</span>'}
                  ${canManage && r.status !== 'FULFILLED' ? `<button type="button" class="btn btn-ghost btn-sm" data-escalate-req="${escapeHtml(r.req_id)}">Escalate</button>` : ''}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function bindRequestRowActions() {
    document.querySelectorAll('[data-rank-req]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const reqId = btn.dataset.rankReq;
        const canContact = ['BLOOD_BANK_STAFF', 'ADMIN', 'HOSPITAL'].includes(state.user.role);
        try {
          const res = await API.rankDonorsForRequest(reqId);
          const donors = res.data?.ranked_eligible_donors || [];
          openActionModal(`Ranked Eligible Donors for ${reqId}`, donors.length ? `
            <p style="font-size:0.84rem;color:var(--text-secondary);margin-bottom:14px;">
              Sorted deterministically by Blood Match (40%), Location (30%), Interval (15%), and Response History (15%). Contact details are privacy-protected.
            </p>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Donor</th><th>Group</th><th>City</th><th>Score</th></tr></thead>
                <tbody>
                  ${donors.map((d) => `
                    <tr>
                      <td>${escapeHtml(d.name || d.donor_id)}</td>
                      <td><span class="blood-pill">${escapeHtml(d.blood_group)}</span></td>
                      <td>${escapeHtml(d.city || '—')}</td>
                      <td><strong>${escapeHtml(d.match_score ?? d.total_score ?? d.score ?? '—')}</strong></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
            ${canContact ? `
              <div style="margin-top:14px;display:flex;justify-content:flex-end;">
                <button type="button" class="btn btn-primary btn-sm" id="btnContactDonors" data-req-id="${escapeHtml(reqId)}">Contact Eligible Donors (FR-09)</button>
              </div>
            ` : ''}
          ` : '<p style="color:var(--text-secondary);">No eligible donors matched this request.</p>');

          document.getElementById('btnContactDonors')?.addEventListener('click', async (e) => {
            const targetReqId = e.currentTarget.dataset.reqId;
            try {
              const contactRes = await API.contactDonors(targetReqId, {
                donor_ids: donors.map((d) => d.donor_id)
              });
              toast(contactRes.message || 'Eligible donors contacted');
              closeActionModal();
              renderPortalTab(state.activeTab);
            } catch (err) {
              toast(err.message, 'error');
            }
          });
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    document.querySelectorAll('[data-escalate-req]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const reqId = btn.dataset.escalateReq;
        try {
          await API.escalateRequest(reqId);
          toast(`Request ${reqId} escalated`);
          renderPortalTab(state.activeTab);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function renderRequestsTab() {
    const res = await API.listRequests();
    const allRequests = res.data || [];
    state.requests = state.user.role === 'PATIENT'
      ? allRequests.filter((r) => r.patient_id === state.user.userId)
      : allRequests;
    const canCreate = ['HOSPITAL', 'PATIENT', 'BLOOD_BANK_STAFF', 'ADMIN'].includes(state.user.role);
    portalContent.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">${state.user.role === 'PATIENT' ? 'My Blood Requests' : 'Emergency Blood Requests'}</h3>
          ${canCreate ? '<button type="button" class="btn btn-primary btn-sm" id="btnNewRequest">+ Create Blood Request</button>' : ''}
        </div>
        ${renderRequestsTable(state.requests)}
      </div>
    `;
    document.getElementById('btnNewRequest')?.addEventListener('click', openCreateRequestModal);
    bindRequestRowActions();
  }

  function openCreateRequestModal() {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 16);
    openActionModal('Create Emergency Blood Request', `
      <form id="createRequestForm" class="form-grid">
        <div class="form-group">
          <label class="form-label">Blood Group</label>
          <select id="reqBloodGroup" class="form-control">
            <option value="O-">O-</option><option value="O+">O+</option>
            <option value="A-">A-</option><option value="A+">A+</option>
            <option value="B-">B-</option><option value="B+">B+</option>
            <option value="AB-">AB-</option><option value="AB+">AB+</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Component</label>
          <select id="reqComponent" class="form-control">
            <option value="RBC">RBC</option>
            <option value="PLASMA">PLASMA</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Units Needed</label>
          <input type="number" id="reqQty" class="form-control" value="2" min="1" max="20" required />
        </div>
        <div class="form-group">
          <label class="form-label">Urgency</label>
          <select id="reqUrgency" class="form-control">
            <option value="URGENT">URGENT</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="NORMAL">NORMAL</option>
          </select>
        </div>
        <div class="form-group full">
          <label class="form-label">Required By</label>
          <input type="datetime-local" id="reqBy" class="form-control" value="${tomorrow}" required />
        </div>
        <div class="form-group full">
          <button type="submit" class="btn btn-primary" style="width:100%;">Submit Emergency Request</button>
        </div>
      </form>
    `);

    document.getElementById('createRequestForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await API.createRequest({
          blood_group: document.getElementById('reqBloodGroup').value,
          component: document.getElementById('reqComponent').value,
          quantity: Number(document.getElementById('reqQty').value),
          urgency: document.getElementById('reqUrgency').value,
          required_by: new Date(document.getElementById('reqBy').value).toISOString()
        });
        closeActionModal();
        toast('Blood request created');
        renderPortalTab('requests');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  async function renderInventoryTab() {
    const res = await API.listInventory();
    const units = res.data?.units || res.data || [];
    state.inventory = Array.isArray(units) ? units : [];
    const canEdit = ['BLOOD_BANK_STAFF', 'ADMIN'].includes(state.user.role);

    portalContent.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">Blood Bank Inventory</h3>
          ${canEdit ? '<button type="button" class="btn btn-primary btn-sm" id="btnAddUnit">+ Track Blood Unit</button>' : ''}
        </div>
        ${state.inventory.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Unit ID</th>
                  <th>Bank ID</th>
                  <th>Group</th>
                  <th>Component</th>
                  <th>Quantity</th>
                  <th>Expiry Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${state.inventory.map((u) => `
                  <tr>
                    <td><strong>${escapeHtml(u.blood_unit_id)}</strong></td>
                    <td>${escapeHtml(u.blood_bank_id)}</td>
                    <td><span class="blood-pill">${escapeHtml(u.blood_group)}</span></td>
                    <td>${escapeHtml(u.component)}</td>
                    <td>${escapeHtml(u.quantity)}</td>
                    <td>${formatDate(u.expiry_date)}</td>
                    <td>${statusBadge(u.status)}</td>
                    <td><button type="button" class="btn btn-secondary btn-sm" data-check-expiry="${escapeHtml(u.blood_unit_id)}" data-bank-id="${escapeHtml(u.blood_bank_id)}">Check Expiry</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p style="color:var(--text-secondary);">No blood units in inventory.</p>'}
      </div>
    `;

    document.querySelectorAll('[data-check-expiry]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const r = await API.checkInventoryUnit(btn.dataset.bankId, btn.dataset.checkExpiry);
          const u = r.data;
          openActionModal(`Expiry & Usability Check: ${u.blood_unit_id}`, `
            <div class="result-box ${u.is_usable ? 'ok' : 'bad'}" style="margin-top:0;">
              <strong>${u.is_usable ? 'Usable / Available for Allocation' : 'Unusable / Expired or Unavailable'}</strong>
              <p style="margin-top:6px;">
                Blood Group: <strong>${escapeHtml(u.blood_group)}</strong> (${escapeHtml(u.component)})<br>
                Quantity: <strong>${escapeHtml(u.quantity)}</strong> unit(s)<br>
                Expiry Date: <strong>${formatDate(u.expiry_date)}</strong><br>
                Expired: <strong>${u.is_expired ? 'Yes' : 'No'}</strong> | Status: <strong>${escapeHtml(u.status)}</strong>
              </p>
            </div>
          `);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    document.getElementById('btnAddUnit')?.addEventListener('click', () => {
      const today = new Date().toISOString().split('T')[0];
      const exp = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
      const defaultUnitId = `UNIT-${Date.now().toString().slice(-6)}`;
      openActionModal('Track New Blood Unit (FR-04)', `
        <form id="addUnitForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Blood Unit ID</label>
            <input type="text" id="unitIdInput" class="form-control" value="${defaultUnitId}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Blood Group</label>
            <select id="unitGroup" class="form-control">
              <option value="O-">O-</option><option value="O+">O+</option>
              <option value="A-">A-</option><option value="A+">A+</option>
              <option value="B-">B-</option><option value="B+">B+</option>
              <option value="AB-">AB-</option><option value="AB+">AB+</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Component</label>
            <select id="unitComponent" class="form-control">
              <option value="RBC">RBC</option><option value="PLASMA">PLASMA</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Quantity (Units)</label>
            <input type="number" id="unitQty" class="form-control" value="4" min="1" required />
          </div>
          <div class="form-group">
            <label class="form-label">Collection Date</label>
            <input type="date" id="unitCollected" class="form-control" value="${today}" required />
          </div>
          <div class="form-group full">
            <label class="form-label">Expiry Date</label>
            <input type="date" id="unitExpiry" class="form-control" value="${exp}" required />
          </div>
          <div class="form-group full">
            <button type="submit" class="btn btn-primary" style="width:100%;">Add Blood Unit</button>
          </div>
        </form>
      `);

      document.getElementById('addUnitForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await API.trackBloodUnit(state.user.userId, {
            unit_id: document.getElementById('unitIdInput').value.trim(),
            blood_group: document.getElementById('unitGroup').value,
            component: document.getElementById('unitComponent').value,
            units: Number(document.getElementById('unitQty').value),
            collection_date: document.getElementById('unitCollected').value,
            expiry_date: document.getElementById('unitExpiry').value
          });
          closeActionModal();
          toast('Blood unit tracked');
          renderPortalTab('inventory');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function renderReservationsTab() {
    const [resList, reqList, invList] = await Promise.all([
      API.listReservations(),
      API.listRequests().catch(() => ({ data: [] })),
      API.listInventory().catch(() => ({ data: [] }))
    ]);
    const reservations = resList.data || [];
    const requests = (reqList.data || []).filter((r) => r.status !== 'FULFILLED');
    const units = (invList.data?.units || invList.data || []).filter((u) => u.quantity > 0);
    const canFulfill = ['BLOOD_BANK_STAFF', 'ADMIN'].includes(state.user.role);

    portalContent.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">Atomic Blood Unit Reservations</h3>
          ${canFulfill ? '<button type="button" class="btn btn-primary btn-sm" id="btnFulfillModal">Fulfill Request (Atomic Lock)</button>' : ''}
        </div>
        ${reservations.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Reservation ID</th>
                  <th>Request ID</th>
                  <th>Blood Unit</th>
                  <th>Units Reserved</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                ${reservations.map((r) => `
                  <tr>
                    <td><strong>${escapeHtml(r.reservation_id)}</strong></td>
                    <td>${escapeHtml(r.req_id)}</td>
                    <td>${escapeHtml(r.blood_unit_id)} (${escapeHtml(r.blood_bank_id)})</td>
                    <td>${escapeHtml(r.units_reserved)}</td>
                    <td>${statusBadge(r.status)}</td>
                    <td>${formatDate(r.reserved_at || r.created_at)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p style="color:var(--text-secondary);">No reservations recorded yet.</p>'}
      </div>
    `;

    document.getElementById('btnFulfillModal')?.addEventListener('click', () => {
      openActionModal('Atomic Reservation & Fulfillment (FR-10)', `
        <form id="fulfillForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Pending Blood Request</label>
            <select id="fulReqId" class="form-control" required>
              ${requests.map((r) => `<option value="${escapeHtml(r.req_id)}">${escapeHtml(r.req_id)} &mdash; ${escapeHtml(r.blood_group)} ${escapeHtml(r.component)} (${escapeHtml(r.quantity ?? r.required_quantity)} units)</option>`).join('')}
            </select>
          </div>
          <div class="form-group full">
            <label class="form-label">Available Blood Unit</label>
            <select id="fulUnitSelect" class="form-control" required>
              ${units.map((u) => `<option value="${escapeHtml(u.blood_bank_id)}|${escapeHtml(u.blood_unit_id)}">${escapeHtml(u.blood_unit_id)} (${escapeHtml(u.blood_group)} ${escapeHtml(u.component)}, Qty: ${escapeHtml(u.quantity)})</option>`).join('')}
            </select>
          </div>
          <div class="form-group full">
            <label class="form-label">Units to Reserve</label>
            <input type="number" id="fulQty" class="form-control" value="1" min="1" required />
          </div>
          <div class="form-group full">
            <button type="submit" class="btn btn-primary" style="width:100%;">Execute Atomic Reservation</button>
          </div>
        </form>
      `);

      document.getElementById('fulfillForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const [bankId, unitId] = document.getElementById('fulUnitSelect').value.split('|');
        try {
          await API.fulfillReservation({
            request_id: document.getElementById('fulReqId').value,
            blood_bank_id: bankId,
            blood_unit_id: unitId,
            requested_units: Number(document.getElementById('fulQty').value)
          });
          closeActionModal();
          toast('Reservation fulfilled atomically');
          renderPortalTab('reservations');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function renderDrivesTab() {
    const drivesRes = await API.listDrives();
    const drives = drivesRes.data || [];
    const isDonor = state.user.role === 'DONOR';
    const canCreate = ['BLOOD_BANK_STAFF', 'ADMIN'].includes(state.user.role);
    let myBookings = [];
    if (isDonor) {
      const bRes = await API.getMyBookings().catch(() => ({ data: [] }));
      myBookings = bRes.data || [];
    }

    portalContent.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">Scheduled Donation Drives</h3>
          ${canCreate ? '<button type="button" class="btn btn-primary btn-sm" id="btnCreateDrive">+ Schedule Drive</button>' : ''}
        </div>
        ${drives.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Drive</th>
                  <th>Location</th>
                  <th>Date &amp; Hours</th>
                  <th>Capacity</th>
                  <th>Status</th>
                  ${isDonor ? '<th>Action</th>' : ''}
                </tr>
              </thead>
              <tbody>
                ${drives.map((d) => `
                  <tr>
                    <td><strong>${escapeHtml(d.title)}</strong></td>
                    <td>${escapeHtml(d.location)}</td>
                    <td>${formatDate(d.drive_date)} (${escapeHtml(d.start_time)}–${escapeHtml(d.end_time)})</td>
                    <td>${escapeHtml(d.booked_count || 0)} / ${escapeHtml(d.capacity)}</td>
                    <td>${statusBadge(d.status || 'ACTIVE')}</td>
                    ${isDonor ? `<td><button type="button" class="btn btn-primary btn-sm" data-book-drive="${escapeHtml(d.drive_id)}">Book Slot</button></td>` : ''}
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p style="color:var(--text-secondary);">No donation drives scheduled.</p>'}
      </div>

      ${isDonor ? `
        <div class="panel">
          <div class="panel-header"><h3 class="panel-title">My Drive Bookings</h3></div>
          ${myBookings.length ? `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Booking ID</th><th>Drive</th><th>Slot</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  ${myBookings.map((b) => `
                    <tr>
                      <td><strong>${escapeHtml(b.booking_id)}</strong></td>
                      <td>${escapeHtml(b.title || b.drive_id)}</td>
                      <td>${escapeHtml(b.slot_time || '09:00')}</td>
                      <td>${statusBadge(b.status)}</td>
                      <td>${b.status !== 'CANCELLED' ? `<button type="button" class="btn btn-ghost btn-sm" data-cancel-booking="${escapeHtml(b.booking_id)}">Cancel</button>` : '—'}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<p style="color:var(--text-secondary);">You have no drive bookings yet.</p>'}
        </div>
      ` : ''}
    `;

    document.querySelectorAll('[data-book-drive]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await API.bookSlot({ drive_id: btn.dataset.bookDrive, slot_time: '10:00' });
          toast('Donation slot booked');
          renderPortalTab('drives');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    document.querySelectorAll('[data-cancel-booking]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await API.cancelBooking(btn.dataset.cancelBooking);
          toast('Booking cancelled');
          renderPortalTab('drives');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    document.getElementById('btnCreateDrive')?.addEventListener('click', () => {
      const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
      openActionModal('Schedule Donation Drive', `
        <form id="createDriveForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Drive Title</label>
            <input type="text" id="drvTitle" class="form-control" placeholder="Community Blood Camp" required />
          </div>
          <div class="form-group full">
            <label class="form-label">Location</label>
            <input type="text" id="drvLoc" class="form-control" placeholder="Central Civic Hall" required />
          </div>
          <div class="form-group">
            <label class="form-label">Date</label>
            <input type="date" id="drvDate" class="form-control" value="${nextWeek}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Capacity</label>
            <input type="number" id="drvCap" class="form-control" value="40" min="1" required />
          </div>
          <div class="form-group full">
            <button type="submit" class="btn btn-primary" style="width:100%;">Create Drive</button>
          </div>
        </form>
      `);

      document.getElementById('createDriveForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await API.createDrive({
            title: document.getElementById('drvTitle').value.trim(),
            location: document.getElementById('drvLoc').value.trim(),
            drive_date: document.getElementById('drvDate').value,
            start_time: '09:00',
            end_time: '17:00',
            capacity: Number(document.getElementById('drvCap').value)
          });
          closeActionModal();
          toast('Donation drive created');
          renderPortalTab('drives');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function renderDonorsTab() {
    const role = state.user.role;
    const isDonor = role === 'DONOR';
    const canCheckEligibility = ['BLOOD_BANK_STAFF', 'ADMIN'].includes(role) || isDonor;

    // DONOR only sees their own profile (FR-02 / FR-03 & IDOR protection)
    let donors = [];
    if (isDonor) {
      const meRes = await API.getDonor(state.user.userId);
      if (meRes.data) donors = [meRes.data];
    } else {
      const res = await API.listDonors();
      donors = res.data || [];
    }

    portalContent.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">${isDonor ? 'My Donor Profile &amp; Clinical Eligibility' : 'Donor Directory &amp; Clinical Eligibility'}</h3>
          <span class="badge badge-info">${isDonor ? 'Private Owner View' : 'Privacy-Sanitized View'}</span>
        </div>
        ${donors.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Donor</th>
                  <th>Blood Group</th>
                  <th>Location</th>
                  <th>Availability</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${donors.map((d) => {
                  const canEditProfile = ['BLOOD_BANK_STAFF', 'ADMIN'].includes(role) || (isDonor && state.user.userId === d.donor_id);
                  return `
                  <tr>
                    <td><strong>${escapeHtml(d.name || d.donor_id)}</strong></td>
                    <td><span class="blood-pill">${escapeHtml(d.blood_group)}</span></td>
                    <td>${escapeHtml(d.city || '—')}, ${escapeHtml(d.state || '')}</td>
                    <td>${statusBadge(d.is_available ? 'AVAILABLE' : 'UNAVAILABLE')}</td>
                    <td style="display:flex;gap:6px;flex-wrap:wrap;">
                      ${canCheckEligibility ? `<button type="button" class="btn btn-secondary btn-sm" data-check-elig="${escapeHtml(d.donor_id)}">Check Eligibility</button>` : '<span class="badge badge-neutral" title="Restricted for Hospital role (DPDPA 2023)">Eligibility Restricted</span>'}
                      ${canEditProfile ? `<button type="button" class="btn btn-ghost btn-sm" data-edit-donor="${escapeHtml(d.donor_id)}" data-donor-name="${escapeHtml(d.name || '')}" data-donor-city="${escapeHtml(d.city || '')}" data-donor-state="${escapeHtml(d.state || '')}" data-donor-avail="${d.is_available ? 'true' : 'false'}">Edit Profile</button>` : ''}
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p style="color:var(--text-secondary);">No donors found.</p>'}
      </div>
    `;

    document.querySelectorAll('[data-edit-donor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const donorId = btn.dataset.editDonor;
        openActionModal(`Update Donor Profile (${donorId})`, `
          <form id="editDonorForm" class="form-grid">
            <div class="form-group full">
              <label class="form-label">Name</label>
              <input type="text" id="edName" class="form-control" value="${escapeHtml(btn.dataset.donorName)}" required />
            </div>
            <div class="form-group">
              <label class="form-label">City</label>
              <input type="text" id="edCity" class="form-control" value="${escapeHtml(btn.dataset.donorCity)}" required />
            </div>
            <div class="form-group">
              <label class="form-label">State</label>
              <input type="text" id="edState" class="form-control" value="${escapeHtml(btn.dataset.donorState)}" required />
            </div>
            <div class="form-group full">
              <label class="form-label">Availability</label>
              <select id="edAvail" class="form-control">
                <option value="true" ${btn.dataset.donorAvail === 'true' ? 'selected' : ''}>Available</option>
                <option value="false" ${btn.dataset.donorAvail === 'false' ? 'selected' : ''}>Unavailable</option>
              </select>
            </div>
            <div class="form-group full" style="margin-top:6px;">
              <button type="submit" class="btn btn-primary" style="width:100%;">Save Profile (FR-02)</button>
            </div>
          </form>
        `);
        document.getElementById('editDonorForm')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await API.updateDonor(donorId, {
              name: document.getElementById('edName').value.trim(),
              city: document.getElementById('edCity').value.trim(),
              state: document.getElementById('edState').value.trim(),
              is_available: document.getElementById('edAvail').value === 'true'
            });
            toast('Donor profile updated');
            closeActionModal();
            renderDonorsTab();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    });

    document.querySelectorAll('[data-check-elig]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const r = await API.getDonorEligibility(btn.dataset.checkElig);
          const eData = r.data;
          openActionModal('Donor Eligibility Verdict', `
            <div class="result-box ${eData.is_eligible ? 'ok' : 'bad'}" style="margin-top:0;">
              <strong>${eData.is_eligible ? 'Eligible to Donate' : 'Deferred'}</strong>
              <p style="margin-top:6px;">
                ${eData.reasons && eData.reasons.length ? eData.reasons.map(escapeHtml).join('<br>') : 'Meets all clinical eligibility criteria.'}
              </p>
            </div>
          `);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function renderReportsTab() {
    const role = state.user.role;
    const canReport = ['BLOOD_BANK_STAFF', 'ADMIN', 'HOSPITAL'].includes(role);
    if (!canReport) {
      portalContent.innerHTML = `<div class="panel"><p style="color:var(--text-secondary);">System reports and audit trails are restricted to Hospital, Blood Bank Staff, and Admin roles.</p></div>`;
      return;
    }
    const canInventoryReport = ['BLOOD_BANK_STAFF', 'ADMIN'].includes(role);
    const canAuditReport = role === 'ADMIN';

    portalContent.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">${canAuditReport ? 'System Reports &amp; Immutable Audit Trail' : 'System Reports'}</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${canInventoryReport ? '<button type="button" class="btn btn-secondary btn-sm" data-load-rep="INVENTORY">Inventory Report</button>' : ''}
            <button type="button" class="btn btn-secondary btn-sm" data-load-rep="REQUESTS">Requests Report</button>
            ${canAuditReport ? '<button type="button" class="btn btn-secondary btn-sm" data-load-rep="AUDIT">Audit Trail</button>' : ''}
            ${canAuditReport ? '<button type="button" class="btn btn-primary btn-sm" id="btnDownloadCsv">Export Audit CSV</button>' : ''}
          </div>
        </div>
        <div id="reportPreview"><p style="color:var(--text-secondary);">Select a report above to inspect live clinical metrics.</p></div>
      </div>
    `;

    document.querySelectorAll('[data-load-rep]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const type = btn.dataset.loadRep;
        try {
          const res = await API.getReport(type, 'JSON');
          const rows = res.data?.data || res.data || [];
          document.getElementById('reportPreview').innerHTML = `
            <pre style="background:var(--bg-page);padding:16px;border-radius:12px;overflow:auto;max-height:400px;font-size:0.8rem;border:1px solid var(--border-subtle);">${escapeHtml(JSON.stringify(rows, null, 2))}</pre>
          `;
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    document.getElementById('btnDownloadCsv')?.addEventListener('click', async () => {
      try {
        const csv = await API.getReport('AUDIT', 'CSV');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'hemalink_audit_trail.csv';
        a.click();
        URL.revokeObjectURL(url);
        toast('CSV exported');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  // ========================================================================
  // Global Event Listeners
  // ========================================================================

  document.getElementById('openAuthModalBtn').addEventListener('click', openAuthModal);
  document.getElementById('closeAuthModalBtn').addEventListener('click', closeAuthModal);
  document.getElementById('closeActionModalBtn').addEventListener('click', closeActionModal);
  authModal.addEventListener('click', (e) => { if (e.target === authModal) closeAuthModal(); });
  actionModal.addEventListener('click', (e) => { if (e.target === actionModal) closeActionModal(); });

  document.getElementById('logoutBtn').addEventListener('click', () => {
    API.clearSession();
    state.user = null;
    toast('Signed out');
    switchView('landing');
  });

  toggleViewBtn.addEventListener('click', () => {
    switchView(state.view === 'portal' ? 'landing' : 'portal');
  });

  document.getElementById('backToLandingBtn').addEventListener('click', () => switchView('landing'));
  document.getElementById('brandHomeBtn').addEventListener('click', (e) => {
    if (state.view === 'portal') {
      e.preventDefault();
      switchView('landing');
    }
  });

  [
    document.getElementById('heroPrimaryCta'),
    document.getElementById('aboutPortalBtn'),
    document.getElementById('bannerPortalBtn'),
    document.getElementById('navPortalBtn')
  ].forEach((el) => {
    el?.addEventListener('click', () => switchView('portal', getRolePolicy(state.user?.role).defaultTab));
  });

  portalQuickActionBtn.addEventListener('click', () => {
    const policy = getRolePolicy(state.user?.role);
    if (policy.quickAction?.handler) policy.quickAction.handler();
  });

  document.querySelectorAll('#portalTabs .portal-tab').forEach((btn) => {
    btn.addEventListener('click', () => renderPortalTab(btn.dataset.tab));
  });

  document.querySelectorAll('[data-jump]').forEach((card) => {
    card.addEventListener('click', () => {
      document.getElementById('clinical-tools').scrollIntoView({ behavior: 'smooth' });
    });
  });

  document.querySelectorAll('[data-portal-tab]').forEach((card) => {
    card.addEventListener('click', () => switchView('portal', card.dataset.portalTab));
  });

  // Initial UI sync
  syncHeaderUI();
})();

