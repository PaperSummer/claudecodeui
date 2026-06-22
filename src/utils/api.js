import { IS_PLATFORM } from "../constants/config";
import { getBaseUrl, isCapacitor } from "./backendUrl";

/**
 * Prepend configured backend base URL to the given path.
 * In browser mode (non-Capacitor) or when no URL configured, returns the path as-is.
 */
const prefixUrl = (url) => {
  if (!isCapacitor()) return url; // browser mode — use relative URLs
  // Already an absolute URL — return as-is (prevents double-prepend)
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  let base = getBaseUrl();
  if (!base) return url;
  // Ensure protocol prefix (default to http if missing)
  if (!base.startsWith('http://') && !base.startsWith('https://')) {
    base = `http://${base}`;
  }
  return `${base}${url.startsWith('/') ? url : `/${url}`}`;
};

// Utility function for authenticated API calls
export const authenticatedFetch = (url, options = {}) => {
  // Apply base URL prefix for Capacitor mode
  const fullUrl = prefixUrl(url);
  const token = localStorage.getItem('auth-token');

  const defaultHeaders = {};

  // Only set Content-Type for non-FormData requests
  if (!(options.body instanceof FormData)) {
    defaultHeaders['Content-Type'] = 'application/json';
  }

  if (!IS_PLATFORM && token) {
    defaultHeaders['Authorization'] = `Bearer ${token}`;
  }

  return fetch(fullUrl, {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  }).then((response) => {
    const refreshedToken = response.headers.get('X-Refreshed-Token');
    if (refreshedToken) {
      localStorage.setItem('auth-token', refreshedToken);
    }
    return response;
  });
};

// API endpoints
export const api = {
  // Auth endpoints (no token required)
  auth: {
    status: () => fetch(prefixUrl('/api/auth/status')),
    login: (username, password) => fetch(prefixUrl('/api/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),
    register: (username, password) => fetch(prefixUrl('/api/auth/register'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),
    user: () => authenticatedFetch(prefixUrl('/api/auth/user')),
    logout: () => authenticatedFetch(prefixUrl('/api/auth/logout'), { method: 'POST' }),
  },

  // Protected endpoints
  // config endpoint removed - no longer needed (frontend uses window.location)
  // After the projectName → projectId migration the path/query identifier is
  // the DB-assigned `projectId`; parameter names reflect that for clarity.
  projects: () => authenticatedFetch(prefixUrl('/api/projects')),
  archivedProjects: () => authenticatedFetch(prefixUrl('/api/projects/archived')),
  projectSessions: (projectId, { limit = 20, offset = 0 } = {}) => {
    const params = new URLSearchParams();
    params.set('limit', String(limit));
    params.set('offset', String(offset));
    return authenticatedFetch(prefixUrl(`/api/projects/${encodeURIComponent(projectId)}/sessions?${params.toString()}`));
  },
  projectTaskmaster: (projectId) =>
    authenticatedFetch(prefixUrl(`/api/projects/${encodeURIComponent(projectId)}/taskmaster`)),
  // Unified endpoint for persisted session messages.
  // Provider/project metadata are resolved by the backend from sessionId.
  unifiedSessionMessages: (sessionId, _provider = 'claude', { limit = null, offset = 0 } = {}) => {
    const params = new URLSearchParams();
    if (limit !== null) {
      params.append('limit', String(limit));
      params.append('offset', String(offset));
    }
    const queryString = params.toString();
    return authenticatedFetch(prefixUrl(`/api/providers/sessions/${encodeURIComponent(sessionId)}/messages${queryString ? `?${queryString}` : ''}`));
  },
  renameProject: (projectId, displayName) =>
    authenticatedFetch(prefixUrl(`/api/projects/${projectId}/rename`), {
      method: 'PUT',
      body: JSON.stringify({ displayName }),
    }),
  restoreProject: (projectId) =>
    authenticatedFetch(prefixUrl(`/api/projects/${encodeURIComponent(projectId)}/restore`), {
      method: 'POST',
    }),
  // Session deletion now mirrors project deletion:
  // - default: archive only (`isArchived = 1`)
  // - hardDelete: remove the row and, by default, its persisted transcript file
  deleteSession: (sessionId, hardDelete = false) => {
    const params = new URLSearchParams();
    if (hardDelete) {
      params.set('force', 'true');
    }
    const qs = params.toString();
    return authenticatedFetch(prefixUrl(`/api/providers/sessions/${sessionId}${qs ? `?${qs}` : ''}`), {
      method: 'DELETE',
    });
  },
  getArchivedSessions: () =>
    authenticatedFetch(prefixUrl('/api/providers/sessions/archived')),
  runningSessions: () =>
    authenticatedFetch(prefixUrl('/api/providers/sessions/running')),
  restoreSession: (sessionId) =>
    authenticatedFetch(prefixUrl(`/api/providers/sessions/${sessionId}/restore`), {
      method: 'POST',
    }),
  renameSession: (sessionId, summary) =>
    authenticatedFetch(prefixUrl(`/api/providers/sessions/${sessionId}`), {
      method: 'PUT',
      body: JSON.stringify({ summary }),
    }),
  // `hardDelete` => server `?force=true` (remove DB row + Claude *.jsonl + sessions rows for path).
  deleteProject: (projectId, hardDelete = false) => {
    const params = new URLSearchParams();
    if (hardDelete) params.set('force', 'true');
    const qs = params.toString();
    return authenticatedFetch(prefixUrl(`/api/projects/${projectId}${qs ? `?${qs}` : ''}`), {
      method: 'DELETE',
    });
  },
  searchConversationsUrl: (query, limit = 50) => {
    const token = localStorage.getItem('auth-token');
    const params = new URLSearchParams({ q: query, limit: String(limit) });
    if (token) params.set('token', token);
    return prefixUrl(`/api/providers/search/sessions?${params.toString()}`);
  },
  createProject: (projectData) =>
    authenticatedFetch(prefixUrl('/api/projects/create-project'), {
      method: 'POST',
      body: JSON.stringify(projectData),
    }),
  migrateLegacyProjectStars: (projectIds) =>
    authenticatedFetch(prefixUrl('/api/projects/migrate-legacy-stars'), {
      method: 'POST',
      body: JSON.stringify({ projectIds }),
    }),
  toggleProjectStar: (projectId) =>
    authenticatedFetch(prefixUrl(`/api/projects/${encodeURIComponent(projectId)}/toggle-star`), {
      method: 'POST',
    }),
  readFile: (projectId, filePath) =>
    authenticatedFetch(prefixUrl(`/api/projects/${projectId}/file?filePath=${encodeURIComponent(filePath)}`)),
  readFileBlob: (projectId, filePath) =>
    authenticatedFetch(prefixUrl(`/api/projects/${projectId}/files/content?path=${encodeURIComponent(filePath)}`)),
  saveFile: (projectId, filePath, content) =>
    authenticatedFetch(prefixUrl(`/api/projects/${projectId}/file`), {
      method: 'PUT',
      body: JSON.stringify({ filePath, content }),
    }),
  getFiles: (projectId, options = {}) =>
    authenticatedFetch(prefixUrl(`/api/projects/${projectId}/files`), options),

  // File operations
  createFile: (projectId, { path, type, name }) =>
    authenticatedFetch(prefixUrl(`/api/projects/${projectId}/files/create`), {
      method: 'POST',
      body: JSON.stringify({ path, type, name }),
    }),

  renameFile: (projectId, { oldPath, newName }) =>
    authenticatedFetch(prefixUrl(`/api/projects/${projectId}/files/rename`), {
      method: 'PUT',
      body: JSON.stringify({ oldPath, newName }),
    }),

  deleteFile: (projectId, { path, type }) =>
    authenticatedFetch(prefixUrl(`/api/projects/${projectId}/files`), {
      method: 'DELETE',
      body: JSON.stringify({ path, type }),
    }),

  uploadFiles: (projectId, formData) =>
    authenticatedFetch(prefixUrl(`/api/projects/${projectId}/files/upload`), {
      method: 'POST',
      body: formData,
      headers: {}, // Let browser set Content-Type for FormData
    }),

  // TaskMaster endpoints — all addressed by DB projectId post-migration.
  taskmaster: {
    // Initialize TaskMaster in a project
    init: (projectId) =>
      authenticatedFetch(prefixUrl(`/api/taskmaster/init/${projectId}`), {
        method: 'POST',
      }),

    // Add a new task
    addTask: (projectId, { prompt, title, description, priority, dependencies }) =>
      authenticatedFetch(prefixUrl(`/api/taskmaster/add-task/${projectId}`), {
        method: 'POST',
        body: JSON.stringify({ prompt, title, description, priority, dependencies }),
      }),

    // Parse PRD to generate tasks
    parsePRD: (projectId, { fileName, numTasks, append }) =>
      authenticatedFetch(prefixUrl(`/api/taskmaster/parse-prd/${projectId}`), {
        method: 'POST',
        body: JSON.stringify({ fileName, numTasks, append }),
      }),

    // Get available PRD templates
    getTemplates: () =>
      authenticatedFetch(prefixUrl('/api/taskmaster/prd-templates')),

    // Apply a PRD template
    applyTemplate: (projectId, { templateId, fileName, customizations }) =>
      authenticatedFetch(prefixUrl(`/api/taskmaster/apply-template/${projectId}`), {
        method: 'POST',
        body: JSON.stringify({ templateId, fileName, customizations }),
      }),

    // Update a task
    updateTask: (projectId, taskId, updates) =>
      authenticatedFetch(prefixUrl(`/api/taskmaster/update-task/${projectId}/${taskId}`), {
        method: 'PUT',
        body: JSON.stringify(updates),
      }),
  },

  // Browse filesystem for project suggestions
  browseFilesystem: (dirPath = null) => {
    const params = new URLSearchParams();
    if (dirPath) params.append('path', dirPath);

    return authenticatedFetch(prefixUrl(`/api/browse-filesystem?${params}`));
  },

  createFolder: (folderPath) =>
    authenticatedFetch(prefixUrl('/api/create-folder'), {
      method: 'POST',
      body: JSON.stringify({ path: folderPath }),
    }),

  // User endpoints
  user: {
    gitConfig: () => authenticatedFetch(prefixUrl('/api/user/git-config')),
    updateGitConfig: (gitName, gitEmail) =>
      authenticatedFetch(prefixUrl('/api/user/git-config'), {
        method: 'POST',
        body: JSON.stringify({ gitName, gitEmail }),
      }),
    onboardingStatus: () => authenticatedFetch(prefixUrl('/api/user/onboarding-status')),
    completeOnboarding: () =>
      authenticatedFetch(prefixUrl('/api/user/complete-onboarding'), {
        method: 'POST',
      }),
  },

  // Generic GET method for any endpoint
  get: (endpoint) => authenticatedFetch(prefixUrl(`/api${endpoint}`)),

  // Generic POST method for any endpoint
  post: (endpoint, body) => authenticatedFetch(prefixUrl(`/api${endpoint}`), {
    method: 'POST',
    ...(body instanceof FormData ? { body } : { body: JSON.stringify(body) }),
  }),

  // Generic PUT method for any endpoint
  put: (endpoint, body) => authenticatedFetch(prefixUrl(`/api${endpoint}`), {
    method: 'PUT',
    body: JSON.stringify(body),
  }),

  // Generic DELETE method for any endpoint
  delete: (endpoint, options = {}) => authenticatedFetch(prefixUrl(`/api${endpoint}`), {
    method: 'DELETE',
    ...options,
  }),
};
