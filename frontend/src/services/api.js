import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000/api';
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

export function resolveUploadUrl(path) {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  if (path.startsWith('/api/')) {
    return `${API_ORIGIN}${path}`;
  }
  if (path.startsWith('/uploads/')) {
    return `${API_ORIGIN}/api${path}`;
  }
  return `${API_BASE_URL}/uploads/${encodeURIComponent(path)}`;
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('campuscare_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => Promise.reject(error));

apiClient.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(error)
);

// Auth APIs — credentials are ALWAYS verified by the Flask backend.
export const authApi = {
  register: async (userData) => {
    const response = await apiClient.post('/auth/register', userData);
    if (response.data.token) {
      localStorage.setItem('campuscare_token', response.data.token);
      localStorage.setItem('campuscare_user', JSON.stringify(response.data.user));
    }
    return response.data;
  },

  login: async (credentials) => {
    const response = await apiClient.post('/auth/login', credentials);
    if (response.data.token) {
      localStorage.setItem('campuscare_token', response.data.token);
      localStorage.setItem('campuscare_user', JSON.stringify(response.data.user));
    }
    return response.data;
  },

  getGoogleConfig: async () => {
    const response = await apiClient.get('/auth/google/config');
    return response.data;
  },

  googleLogin: async (payload) => {
    const body = typeof payload === 'string' ? { credential: payload } : payload;
    const response = await apiClient.post('/auth/google', body);
    if (response.data.token) {
      localStorage.setItem('campuscare_token', response.data.token);
      localStorage.setItem('campuscare_user', JSON.stringify(response.data.user));
    }
    return response.data;
  },

  getCurrentUser: async () => {
    const response = await apiClient.get('/auth/me');
    return response.data;
  },

  logout: async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch (e) {
      // ignore network errors on logout
    } finally {
      localStorage.removeItem('campuscare_token');
      localStorage.removeItem('campuscare_user');
    }
  },

  changePassword: async (currentPassword, newPassword, confirmPassword) => {
    const response = await apiClient.post('/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword,
      confirm_password: confirmPassword,
    });
    return response.data;
  },

  forgotPassword: async (email) => {
    const response = await apiClient.post('/auth/forgot-password', { email });
    return response.data;
  },

  resetPassword: async (token, newPassword, confirmPassword) => {
    const response = await apiClient.post('/auth/reset-password', {
      token,
      new_password: newPassword,
      confirm_password: confirmPassword,
    });
    return response.data;
  },

  validateResetToken: async (token) => {
    const response = await apiClient.post('/auth/validate-reset-token', { token });
    return response.data;
  },

  listUsers: async (role = 'all') => {
    const response = await apiClient.get('/auth/users', { params: { role } });
    return response.data;
  },

  updateUserStatus: async (userId, accountStatus) => {
    const response = await apiClient.patch(`/auth/users/${userId}/status`, { account_status: accountStatus });
    return response.data;
  },

  updateUserRole: async (userId, role) => {
    const response = await apiClient.patch(`/auth/users/${userId}/role`, { role });
    return response.data;
  }
};

// File Upload API
export const uploadsApi = {
  upload: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post('/uploads', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  }
};

// Complaint APIs
export const complaintsApi = {
  getAll: async (params = {}) => {
    const response = await apiClient.get('/complaints', { params });
    return response.data;
  },

  getById: async (id) => {
    const response = await apiClient.get(`/complaints/${id}`);
    return response.data;
  },

  create: async (complaintData) => {
    const response = await apiClient.post('/complaints', complaintData);
    return response.data;
  },

  updatePriority: async (id, priority, adminRemarks = '') => {
    const response = await apiClient.patch(`/complaints/${id}/priority`, { priority, remarks: adminRemarks });
    return response.data;
  },

  updateStatus: async (id, status, remarks = '') => {
    const response = await apiClient.patch(`/complaints/${id}/status`, { status, remarks });
    return response.data;
  },

  review: async (id, action, remarks, priority, rejectionReason = '') => {
    const response = await apiClient.post(`/complaints/${id}/review`, {
      action,
      remarks,
      priority,
      rejection_reason: rejectionReason || remarks
    });
    return response.data;
  },

  verifyResolution: async (id, action, remarks = '') => {
    const response = await apiClient.post(`/complaints/${id}/verify-resolution`, { action, remarks });
    return response.data;
  }
};

// Staff APIs
export const staffApi = {
  getAll: async () => {
    const response = await apiClient.get('/staff');
    return response.data;
  },

  getHistory: async (id) => {
    const response = await apiClient.get(`/staff/${id}/history`);
    return response.data;
  },

  getRecommendations: async (category, priority = 'Moderate') => {
    const response = await apiClient.get('/staff/recommendations', { params: { category, priority } });
    return response.data;
  },

  create: async (staffData) => {
    const response = await apiClient.post('/staff', staffData);
    return response.data;
  },

  update: async (id, updates) => {
    const response = await apiClient.patch(`/staff/${id}`, updates);
    return response.data;
  }
};

// Tasks & Repairs APIs
export const tasksApi = {
  getAll: async (params = {}) => {
    const response = await apiClient.get('/tasks', { params });
    return response.data;
  },

  create: async (taskData) => {
    const response = await apiClient.post('/tasks', taskData);
    return response.data;
  },

  autoAssign: async (complaintId) => {
    const response = await apiClient.post('/tasks/auto-assign', { complaint_id: complaintId });
    return response.data;
  },

  updateStatus: async (id, statusOrPayload, workNotes) => {
    const payload = typeof statusOrPayload === 'object'
      ? statusOrPayload
      : { status: statusOrPayload, work_notes: workNotes };
    const response = await apiClient.patch(`/tasks/${id}/status`, payload);
    return response.data;
  },

  addItem: async (taskId, itemData) => {
    const response = await apiClient.post(`/tasks/${taskId}/items`, itemData);
    return response.data;
  }
};

// Inventory & Purchase Request APIs
export const inventoryApi = {
  list: async (params = {}) => {
    const response = await apiClient.get('/inventory', { params });
    return response.data;
  },

  create: async (partData) => {
    const response = await apiClient.post('/inventory', partData);
    return response.data;
  },

  update: async (id, updates) => {
    const response = await apiClient.patch(`/inventory/${id}`, updates);
    return response.data;
  },

  getTransactions: async (partId = null) => {
    const params = partId ? { part_id: partId } : {};
    const response = await apiClient.get('/inventory/transactions', { params });
    return response.data;
  }
};

export const purchaseRequestsApi = {
  list: async (params = {}) => {
    const response = await apiClient.get('/purchase-requests', { params });
    return response.data;
  },

  create: async (reqData) => {
    const response = await apiClient.post('/purchase-requests', reqData);
    return response.data;
  },

  review: async (id, payload) => {
    const response = await apiClient.post(`/purchase-requests/${id}/review`, payload);
    return response.data;
  },

  markOrdered: async (id, payload = {}) => {
    const response = await apiClient.post(`/purchase-requests/${id}/order`, payload);
    return response.data;
  },

  markReceived: async (id, payload = {}) => {
    const response = await apiClient.post(`/purchase-requests/${id}/receive`, payload);
    return response.data;
  }
};

// Analytics APIs
export const analyticsApi = {
  getSummary: async () => {
    const response = await apiClient.get('/analytics/summary');
    return response.data;
  },

  getMonthly: async () => {
    const response = await apiClient.get('/analytics/monthly');
    return response.data;
  },

  getCategories: async () => {
    const response = await apiClient.get('/analytics/categories');
    return response.data;
  },

  getRepairs: async () => {
    const response = await apiClient.get('/analytics/repairs');
    return response.data;
  },

  getStaffWorkload: async () => {
    const response = await apiClient.get('/analytics/staff-workload');
    return response.data;
  },

  getLocations: async (location = null) => {
    const params = location ? { location } : {};
    const response = await apiClient.get('/analytics/locations', { params });
    return response.data;
  },

  getFinancials: async (filters = {}) => {
    const response = await apiClient.get('/analytics/financials', { params: filters });
    return response.data;
  },

  getActivity: async () => {
    const response = await apiClient.get('/analytics/activity');
    return response.data;
  }
};

// Notifications APIs
export const notificationsApi = {
  getAll: async () => {
    const response = await apiClient.get('/notifications');
    return response.data;
  },

  markRead: async (id) => {
    const response = await apiClient.patch(`/notifications/${id}/read`);
    return response.data;
  },

  markAllRead: async () => {
    const response = await apiClient.post('/notifications/mark-all-read');
    return response.data;
  }
};

export default apiClient;
