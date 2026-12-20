/* ==========================================================================
   HemaLink API Client
   Connects cleanly to all Express backend modules (/api/*)
   ========================================================================== */

const API = (() => {
  const TOKEN_KEY = 'hemalink_token';
  const USER_KEY = 'hemalink_user';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function getSavedUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const token = getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(path, {
      ...options,
      headers
    });

    if (options.rawText) {
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return res.text();
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || data?.message || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return data;
  }

  return {
    getToken,
    setSession,
    clearSession,
    getSavedUser,

    // Auth
    login: (email, password) =>
      request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      }),
    register: (payload) =>
      request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    getMe: () => request('/api/auth/me'),

    // Public Compatibility & Eligibility
    checkCompatibility: (donorBloodGroup, recipientBloodGroup, component) =>
      request('/api/compatibility/check', {
        method: 'POST',
        body: JSON.stringify({
          donor_blood_group: donorBloodGroup,
          recipient_blood_group: recipientBloodGroup,
          component
        })
      }),
    getMatrices: () => request('/api/compatibility/matrices'),
    evaluateEligibility: (payload) =>
      request('/api/eligibility/evaluate', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    getEligibilityRules: () => request('/api/eligibility/rules'),
    getDonorEligibility: (donorId) => request(`/api/eligibility/${donorId}`),

    // Donors
    listDonors: (query = '') => request(`/api/donors${query}`),
    getDonor: (donorId) => request(`/api/donors/${donorId}`),
    updateDonor: (donorId, payload) =>
      request(`/api/donors/${donorId}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      }),

    // Emergency Requests
    listRequests: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/api/requests${qs ? `?${qs}` : ''}`);
    },
    createRequest: (payload) =>
      request('/api/requests', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    updateRequestStatus: (reqId, status, fulfilledQuantity) =>
      request(`/api/requests/${reqId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, fulfilled_quantity: fulfilledQuantity })
      }),
    rankDonorsForRequest: (reqId) => request(`/api/requests/${reqId}/donors`),
    contactDonors: (reqId, payload = {}) =>
      request(`/api/requests/${reqId}/contact-donors`, {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    escalateRequest: (reqId) =>
      request(`/api/requests/${reqId}/escalate`, { method: 'POST' }),

    // Inventory
    listInventory: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/api/inventory${qs ? `?${qs}` : ''}`);
    },
    trackBloodUnit: (bloodBankId, payload) =>
      request(`/api/inventory/${bloodBankId}/units`, {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    checkInventoryUnit: (bloodBankId, unitId) =>
      request(`/api/inventory/${bloodBankId}/units/${unitId}`),
    transferStock: (payload) =>
      request('/api/inventory/transfer', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),

    // Reservations
    listReservations: (status = '') =>
      request(`/api/reservations${status ? `?status=${encodeURIComponent(status)}` : ''}`),
    fulfillReservation: (payload) =>
      request('/api/reservations/fulfill', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),

    // Donation Drives
    listDrives: () => request('/api/drives'),
    createDrive: (payload) =>
      request('/api/drives', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    bookSlot: (payload) =>
      request('/api/drives/book', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    getMyBookings: () => request('/api/drives/my-bookings'),
    cancelBooking: (bookingId) =>
      request(`/api/drives/cancel-booking/${bookingId}`, { method: 'POST' }),

    // Reports & Audit
    getDashboard: () => request('/api/reports/dashboard'),
    getReport: (reportType, format = 'JSON') =>
      request(`/api/reports/${reportType}?format=${format}`, {
        rawText: format === 'CSV'
      })
  };
})();

