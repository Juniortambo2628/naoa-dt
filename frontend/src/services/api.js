import axios from 'axios';
import { toast } from 'react-hot-toast';
import { getAssetUrl } from '../utils/assetUrl';

let baseURL = import.meta.env.VITE_API_URL || '/api';

// Safety check: Ensure the URL is absolute in production
if (baseURL && !baseURL.startsWith('http') && baseURL.includes('.')) {
  baseURL = `https://${baseURL}`;
}

const api = axios.create({
  baseURL: baseURL,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
});

// Request interceptor for adding auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: unwrap ApiResponse envelope { success, data } -> data
api.interceptors.response.use(
  (response) => {
    const payload = response.data;
    if (
      payload &&
      typeof payload === 'object' &&
      'success' in payload &&
      'data' in payload
    ) {
      response.data = payload.data;
    }
    return response;
  },
  (error) => {
    // Denied by role (e.g. a viewer saving): one explanatory toast, not one per request.
    if (error.response?.status === 403 && error.response.data?.reason === 'role') {
      toast.error(error.response.data.message || 'You don’t have permission to do that.', { id: 'role-denied' });
    }
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token');
      // Optionally redirect to login
      if (window.location.pathname.startsWith('/admin')) {
        window.location.href = '/admin';
      }
    }
    return Promise.reject(error);
  }
);

// Re-export for backward compatibility with existing imports
export { getAssetUrl };

export default api;

// Guest services
export const guestService = {
  // Get guest by unique code
  getByCode: (code) => api.get(`/guests/code/${code}`),
  
  // Submit RSVP
  submitRSVP: (code, data) => api.post(`/guests/code/${code}/rsvp`, data),
  
  // Update guest location (public - guest self-reporting)
  updateLocation: (code, data) => api.post(`/guests/code/${code}/location`, data),
  
  // Get all guest locations (admin)
  getLocations: () => api.get('/guests/locations'),
  
  // Travel details
  getTravel: (code) => api.get(`/guests/code/${code}/travel`),
  saveTravel: (code, data) => api.post(`/guests/code/${code}/travel`, data),
  uploadTicket: (code, file) => {
    const formData = new FormData();
    formData.append('ticket', file);
    return api.post(`/guests/code/${code}/travel/ticket`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  deleteTicket: (code) => api.delete(`/guests/code/${code}/travel/ticket`),
  
  // Get all guests (admin)
  getAll: (params) => api.get('/guests', { params }),

  bulkDelete: (ids) => api.post('/guests/bulk-delete', { ids }),
  restore: (ids) => api.post('/guests/restore', { ids }),

  // Duplicate detection & merging (admin)
  getDuplicates: () => api.get('/guests/duplicates'),
  merge: (keepId, mergeIds) => api.post('/guests/merge', { keep_id: keepId, merge_ids: mergeIds }),
  
  // Create guest
  create: (data) => api.post('/guests', data),
  
  // Update guest
  update: (id, data) => api.put(`/guests/${id}`, data),
  
  // Delete guest
  delete: (id) => api.delete(`/guests/${id}`),

  // Mark WhatsApp invite sent
  markWhatsappInvite: (id, data = {}) => api.post(`/guests/${id}/whatsapp-invite`, data),
  // Undo a WhatsApp invite marked as sent
  unmarkWhatsappInvite: (id) => api.delete(`/guests/${id}/whatsapp-invite`),
  // After the wedding: record (or undo) the guest's thank-you
  markThankYou: (id, via) => api.post(`/guests/${id}/thank-you`, via ? { via } : {}),
  unmarkThankYou: (id) => api.delete(`/guests/${id}/thank-you`),
  // Email thank-yous: [{ guest_id, message }], up to 25 per call
  emailThankYous: (messages) => api.post('/guests/thank-you/email', { messages }),
  
  // Import guests from Excel
  import: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/guests/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Validate import and find conflicts
  validateImport: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/guests/validate-import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Confirm import with resolutions
  confirmImport: (data) => api.post('/guests/import-confirm', data),
  
  // Export guests to Excel
  export: () => api.get('/export/guests', { responseType: 'blob' }),

  // Export the invitation tracker (invite status, codes, WhatsApp messages).
  // base_url keeps exported invitation links identical to the dashboard's.
  exportTracker: (params = {}) => api.get('/export/guest-tracker', {
    params: { base_url: window.location.origin, ...params },
    responseType: 'blob',
  }),

  // Get guest statistics
  getStats: () => api.get('/guests/statistics'),

  // Bulk update guests
  bulkUpdate: (ids, data) => api.post('/guests/bulk-update', { ids, data }),

  // Reset RSVP status (admin)
  resetRSVP: (id) => api.post(`/guests/${id}/reset-rsvp`),

  // Bulk resend confirmation emails (admin)
  resendConfirmationBulk: (ids) => api.post('/guests/bulk-resend-confirmation', { ids }),
};

// Event/Schedule services
export const scheduleService = {
  // Get event schedule (Events list for Admin)
  getSchedule: () => api.get('/schedule/events'),

  // Get timeline (Items list for Public Programme)
  getTimeline: () => api.get('/schedule/full'),
  
  // Get live updates
  getLiveUpdates: () => api.get('/schedule/updates'),
  
  // Update schedule item (admin)
  updateItem: (id, data) => api.put(`/schedule/items/${id}`, data),

  // Delete schedule item (admin)
  deleteItem: (id) => api.delete(`/schedule/items/${id}`),
  
  // Add schedule item (admin)
  createItem: (eventId, data) => api.post(`/schedule/events/${eventId}/items`, data),

  // Create event (admin)
  createEvent: (data) => api.post('/schedule/events', data),

  // Update event (admin)
  updateEvent: (id, data) => api.put(`/schedule/events/${id}`, data),

  // Delete event (admin)
  deleteEvent: (id) => api.delete(`/schedule/events/${id}`),
  
  // Post live update (admin)
  postUpdate: (data) => api.post('/schedule/updates', data),
};

// Gift registry services
export const giftService = {
  // Get all gifts
  getAll: () => api.get('/gifts'),

  // Get every gift, hidden ones included (admin)
  getAllAdmin: () => api.get('/gifts/all'),
  
  // Claim a gift
  claim: (id, data) => api.post(`/gifts/${id}/claim`, data),

  // Cash gift by M-Pesa: sends the PIN prompt to the guest's phone
  mpesaSend: (data) => api.post('/gifts/mpesa', data),

  // Poll a cash gift's outcome while the guest enters their PIN
  mpesaStatus: (id) => api.get(`/gifts/mpesa/${id}`),

  // A gift the guest sent by Pay Bill themselves, and their own gifts (only theirs)
  mpesaReport: (data) => api.post('/gifts/mpesa/report', data),
  getMyMpesaGifts: (guestCode) => api.get('/gifts/mpesa/mine', { params: { guest_code: guestCode } }),

  // Every M-Pesa gift attempt with totals (admin)
  mpesaPayments: () => api.get('/gifts/mpesa-payments'),
  // Owner only: connect M-Pesa (keys are write-only; reads say which are saved).
  mpesaSettings: () => api.get('/gifts/mpesa-settings'),
  saveMpesaSettings: (data) => api.put('/gifts/mpesa-settings', data),
  testMpesaConnection: () => api.post('/gifts/mpesa-settings/test'),
  removeMpesaSettings: () => api.delete('/gifts/mpesa-settings'),
  
  // Create gift (admin)
  create: (data) => api.post('/gifts', data),
  
  // Update gift (admin)
  update: (id, data) => api.put(`/gifts/${id}`, data),
  
  // Delete gift (admin)
  delete: (id) => api.delete(`/gifts/${id}`),

  // Remove a claim / undo a reservation (admin)
  removeClaim: (claimId) => api.delete(`/gifts/claims/${claimId}`),

  // Get gift statistics
  getStats: () => api.get('/gifts/statistics'),
};

// Table services (Seating Chart)
export const tableService = {
  getAll: () => api.get('/tables'),
  getPublic: () => api.get('/tables/public'),
  create: (data) => api.post('/tables', data),
  update: (id, data) => api.put(`/tables/${id}`, data),
  delete: (id) => api.delete(`/tables/${id}`),
  assignGuest: (tableId, guestId) => api.post(`/tables/${tableId}/assign`, { guest_id: guestId }),
  unassignGuest: (guestId) => api.post(`/tables/guests/${guestId}/unassign`),
};

// Gallery services
export const galleryService = {
  getAll: () => api.get('/gallery'),
  create: (data) => api.post('/gallery', data),
  update: (id, data) => api.put(`/gallery/${id}`, data),
  delete: (id) => api.delete(`/gallery/${id}`),
  reorder: (items) => api.post('/gallery/reorder', { items }),
  getAlbums: () => api.get('/gallery/albums'),
  createAlbum: (data) => api.post('/gallery/albums', data),
  updateAlbum: (id, data) => api.put(`/gallery/albums/${id}`, data),
  deleteAlbum: (id) => api.delete(`/gallery/albums/${id}`),
  // Bulk import: one photo per call (multipart: image, gallery_album_id, original_name, taken_at)
  importPhoto: (formData, onProgress) => api.post('/gallery/import', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: onProgress ? (e) => onProgress(e.total ? Math.round((e.loaded * 100) / e.total) : 0) : undefined,
  }),

  // Public guest photo upload (multipart: image, guest_name, caption?)
  guestUpload: (formData) =>
    api.post('/gallery/guest-upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
};

// CMS / Content services
export const contentService = {
  getAll: () => api.get('/content'),
  get: (key) => api.get(`/content/${key}`),
  update: (key, data) => api.post(`/content/${key}`, data),
  uploadMedia: (formData, onProgress) => api.post('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (progressEvent) => {
          if (onProgress) {
              const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              onProgress(percentCompleted);
          }
      }
  })
};

// Settings services
export const settingService = {
  // Get all settings (admin, requires auth)
  getAll: () => api.get('/settings'),

  // Get the public, whitelisted subset of settings (guest-facing pages)
  getPublic: () => api.get('/public/settings'),

  // Update settings
  update: (settings) => api.post('/settings', { settings }),
};

// Invitation services
export const invitationService = {
  // Send invitation email
  send: (guestId, data) => api.post(`/invitations/${guestId}/send`, data),
  
  // Send bulk invitations
  sendBulk: (guestIds) => api.post('/invitations/send-bulk', { guest_ids: guestIds }),
  
  // Resend invitation
  resend: (guestId) => api.post(`/invitations/${guestId}/resend`),
};

// 2FA services
export const twoFactorService = {
  setup: () => api.post('/2fa/setup'),
  confirm: (code) => api.post('/2fa/confirm', { code }),
  disable: () => api.post('/2fa/disable'),
  verify: (email, code) => api.post('/verify-2fa', { email, code }),
};


// Notification services
export const notificationService = {
  getRecent: () => api.get('/notifications'),
  markAllRead: () => api.post('/notifications/mark-read'),
};

// Song Request Admin services
export const songRequestService = {
  getAll: () => api.get('/song-requests'),
  // Toggle the played flag; `played = false` un-marks a song.
  setPlayed: (id, played = true) => api.patch(`/song-requests-admin/${id}/played`, { played }),
  markPlayed: (id) => api.patch(`/song-requests-admin/${id}/played`, { played: true }),
  delete: (id) => api.delete(`/song-requests-admin/${id}`),
};

// Guestbook Admin services
export const guestbookService = {
  getAll: () => api.get('/guestbook'),
  approve: (id) => api.patch(`/guestbook-admin/${id}/approve`),
  delete: (id) => api.delete(`/guestbook-admin/${id}`),
};

// FAQ services
export const faqService = {
  getAll: () => api.get('/faqs'),
  create: (data) => api.post('/faqs', data),
  update: (id, data) => api.put(`/faqs/${id}`, data),
  delete: (id) => api.delete(`/faqs/${id}`),
  reorder: (faqs) => api.post('/faqs/reorder', { faqs }),
};

// Admin user services
export const userService = {
  getAll: () => api.get('/users'),
  create: (data) => api.post('/users', data),
  update: (id, data) => api.put(`/users/${id}`, data),
  delete: (id) => api.delete(`/users/${id}`),
};

// Guest push notifications: device subscriptions (public) and announcements (admin)
export const pushService = {
  getPublicKey: () => api.get('/push/public-key'),
  subscribe: (subscription) => api.post('/push/subscribe', subscription),
  unsubscribe: (endpoint) => api.post('/push/unsubscribe', { endpoint }),
  getOverview: () => api.get('/push'),
  send: (data) => api.post('/push/send', data),
};

// Backups (admin)
export const backupService = {
  getAll: () => api.get('/backups'),
  create: (includeUploads = false) => api.post('/backups', { include_uploads: includeUploads }),
  download: (name) => api.get(`/backups/${encodeURIComponent(name)}/download`, { responseType: 'blob' }),
  restore: (name) => api.post(`/backups/${encodeURIComponent(name)}/restore`),
  verify: (name) => api.post(`/backups/${encodeURIComponent(name)}/verify`),
  delete: (name) => api.delete(`/backups/${encodeURIComponent(name)}`),
};

// Polaroid services
export const polaroidService = {
  getAll: (params) => api.get('/polaroid-images', { params }),
  getByDate: (date) => api.get('/polaroid-images', { params: { date } }),
  create: (data) => api.post('/polaroid-images', data),
  uploadLive: (formData) => api.post('/polaroid-images/live', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  update: (id, data) => api.put(`/polaroid-images/${id}`, data),
  delete: (id) => api.delete(`/polaroid-images/${id}`),
  // Snap Studio + Stories
  batchUpload: (formData, onUploadProgress) => api.post('/polaroid-images/batch', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  }),
  stories: (guestCode) => api.get('/polaroid-images/stories', {
    params: guestCode ? { guest_code: guestCode } : {},
  }),
  addReaction: (id, data) => api.post(`/polaroid-images/${id}/reactions`, data),
  removeReaction: (id, data) => api.delete(`/polaroid-images/${id}/reactions`, { data }),
  markViewed: (id, data) => api.post(`/polaroid-images/${id}/viewed`, data),
  mine: (guestCode) => api.get('/polaroid-images/mine', { params: { guest_code: guestCode } }),
  deleteMine: (id, guestCode) => api.delete(`/polaroid-images/${id}/mine`, {
    data: { guest_code: guestCode },
  }),
};

// Enquiry services
export const enquiryService = {
  // Send enquiry from public form
  send: (data) => api.post('/enquiries', data),
  
  // Get all enquiries (admin)
  getAll: (params) => api.get('/enquiries', { params }),
  
  // Get single enquiry (admin)
  get: (id) => api.get(`/enquiries/${id}`),
  
  // Reply to enquiry (admin)
  reply: (id, message) => api.post(`/enquiries/${id}/reply`, { message }),
  
  // Delete enquiry (admin)
  delete: (id) => api.delete(`/enquiries/${id}`),
};

// Analytics services
export const analyticsService = {
  getStats: () => api.get('/analytics'),
};

// Check-in services
export const checkinService = {
  getStats: () => api.get('/checkin/stats'),
  scan: (data) => api.post('/checkin/scan', data),
  getGuestByCode: (code) => api.get('/checkin/lookup', { params: { code } }),
  resetAll: () => api.delete('/checkin/reset'),
  checkInGuest: (guestId) => api.post(`/checkin/guests/${guestId}`),
  undo: (guestId) => api.delete(`/checkin/guests/${guestId}`),
  generateQR: (guestId) => api.post(`/checkin/guests/${guestId}/generate-qr`),
  getCheckedInGuests: () => api.get('/checkin/guests'),
};

// Weather services
export const weatherService = {
  getForecast: () => api.get('/weather'),
};

// Test Lab services
export const testLabService = {
  healthCheck: () => api.get('/test/health'),
  getStats: () => api.get('/test/stats'),
  simulateLiveUpdate: (data) => api.post('/test/simulate/live-update', data),
  simulatePolaroid: (data) => api.post('/test/simulate/polaroid', data),
  simulateSongRequest: (data) => api.post('/test/simulate/song-request', data),
  songRequestChecks: () => api.post('/test/song-requests/checks'),
  songRequestLimitChecks: () => api.post('/test/song-requests/limit-checks'),
};

// Emergency Numbers services
export const emergencyNumberService = {
  getAll: () => api.get('/emergency-numbers'),
  get: (id) => api.get(`/emergency-numbers/${id}`),
  create: (data) => api.post('/emergency-numbers', data),
  update: (id, data) => api.put(`/emergency-numbers/${id}`, data),
  delete: (id) => api.delete(`/emergency-numbers/${id}`),
};

// Flight Tracking services
export const flightService = {
  lookup: (flightNumber, date) => api.post('/flights/lookup', { flight_number: flightNumber, date }),
  getStatus: (flightNumber, date) => api.post('/flights/status', { flight_number: flightNumber, date }),
};

// Collaboration: presence + sidebar badges, invitations, version history
export const collaborationService = {
  heartbeat: (data) => api.post('/collaboration/heartbeat', data),
  getCollaborators: () => api.get('/collaborators'),
  invite: (data) => api.post('/collaborators/invite', data),
  updateRole: (id, role) => api.patch(`/collaborators/${id}/role`, { role }),
  acceptInvite: (data) => api.post('/collaborators/accept', data),
  getRevisions: (params) => api.get('/revisions', { params }),
  restoreRevision: (id, { batch = false } = {}) => api.post(`/revisions/${id}/restore`, { batch }),
};
