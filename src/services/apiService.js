const DEFAULT_PROD_API_URL = "https://student-outcome-analyzer-api.onrender.com";
export const DEFAULT_PROD_ML_URL = "https://student-outcome-analyzer-ml.onrender.com";

export function getApiBaseUrl() {
  if (typeof window !== "undefined" && (window.location.hostname.includes("localhost") || window.location.hostname.includes("127.0.0.1"))) {
    return "";
  }
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  return DEFAULT_PROD_API_URL;
}

export function getMLBaseUrl() {
  if (typeof window !== "undefined" && (window.location.hostname.includes("localhost") || window.location.hostname.includes("127.0.0.1"))) {
    return "http://localhost:8000";
  }
  if (import.meta.env.VITE_ML_SERVICE_URL) {
    return import.meta.env.VITE_ML_SERVICE_URL;
  }
  return DEFAULT_PROD_ML_URL;
}

let activeMLWakePromise = null;
let isMLServiceConfirmedReady = false;
let lastMLSuccessTimestamp = 0;

export function isMLReady() {
  if (!isMLServiceConfirmedReady) return false;
  // If no successful ping/response in >= 10 minutes, container on Render has likely entered standby sleep
  if (lastMLSuccessTimestamp > 0 && (Date.now() - lastMLSuccessTimestamp >= 10 * 60 * 1000)) {
    isMLServiceConfirmedReady = false;
    return false;
  }
  return isMLServiceConfirmedReady;
}

export function setMLReadyState(ready) {
  isMLServiceConfirmedReady = Boolean(ready);
  if (ready) {
    lastMLSuccessTimestamp = Date.now();
  }
}

export function getLastMLSuccessTime() {
  return lastMLSuccessTimestamp;
}

/**
 * Triggers a direct, clean single GET wake-up ping to the Python ML microservice
 * (identical to a user clicking the link in a browser tab).
 * Holds the connection cleanly for up to 50s without aborting, allowing Render to boot.
 * Reuses a single shared Promise across all concurrent callers so Render is never flooded.
 */
export async function ensureMLServiceReady({ timeoutMs = 50000, onProgress = null, signal = null, force = false } = {}) {
  if (isMLReady() && !force) {
    return { online: true, status: "ready" };
  }

  if (activeMLWakePromise) {
    return activeMLWakePromise;
  }

  const mlBase = getMLBaseUrl();
  const directHealthUrl = `${mlBase}/health`;
  const startTime = Date.now();

  let progressInterval = null;
  let hasReportedWarming = false;
  if (onProgress) {
    progressInterval = setInterval(() => {
      const elapsedSec = Math.round((Date.now() - startTime) / 1000);
      if (elapsedSec >= 5) {
        hasReportedWarming = true;
        onProgress({
          attempt: 1,
          maxAttempts: 1,
          elapsedSec,
          statusMsg: `AI service is waking up from standby (~20–30s)... Elapsed: ${elapsedSec}s`
        });
      }
    }, 1000);
  }

  const cleanup = () => {
    if (progressInterval) clearInterval(progressInterval);
    activeMLWakePromise = null;
  };

  activeMLWakePromise = (async () => {
    const controller = new AbortController();
    const abortTimeout = setTimeout(() => controller.abort(), timeoutMs);

    if (signal) {
      signal.addEventListener("abort", () => {
        clearTimeout(abortTimeout);
        controller.abort();
      }, { once: true });
    }

    try {
      // 1. Direct browser GET request to the ML service /health (mirrors exact browser tab click)
      const directPingPromise = fetch(directHealthUrl, {
        method: "GET",
        signal: controller.signal,
        headers: { "Accept": "application/json" }
      }).then(async (res) => {
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          return { online: true, ...data };
        }
        throw new Error(`Direct ML ping returned status ${res.status}`);
      });

      // 2. Parallel backend proxy wake-up ping
      const backendWakePromise = fetchWithDefaults(`${getApiBaseUrl()}/api/ai/ml-wake`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waitForReady: true }),
        signal: controller.signal,
        skipCache: true
      }).then(async (res) => {
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data && data.online) return data;
        }
        throw new Error("Backend wake ping not ready yet");
      });

      const result = await Promise.any([directPingPromise, backendWakePromise]);
      clearTimeout(abortTimeout);
      isMLServiceConfirmedReady = true;

      if (onProgress) {
        onProgress({
          attempt: 1,
          maxAttempts: 1,
          elapsedSec: Math.round((Date.now() - startTime) / 1000),
          isComplete: true
        });
      }

      return result;
    } catch (err) {
      clearTimeout(abortTimeout);
      console.warn("[ensureMLServiceReady] Wake ping notice:", err.message);
      throw err;
    } finally {
      cleanup();
    }
  })();

  return activeMLWakePromise;
}

const API_BASE = getApiBaseUrl();
const ADMIN_SESSION_KEY = "obe-admin-session";
const ADMIN_EMAIL = "admin@gmail.com";
const ADMIN_PASSWORD = "Admin@123";

function getAdminHeaders() {
  if (localStorage.getItem(ADMIN_SESSION_KEY) === "true") {
    return {
      "x-admin-email": ADMIN_EMAIL,
      "x-admin-password": ADMIN_PASSWORD,
    };
  }
  return {};
}

function getHeaders() {
  const token = localStorage.getItem("obe-auth-token");
  const headers = {
    "Content-Type": "application/json",
    ...getAdminHeaders(),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

// Session-level API Cache (lasts until logout, mutations, or tab/browser close)
const sessionCache = new Map();

function getSessionCachedItem(key) {
  if (sessionCache.has(key)) return sessionCache.get(key);
  try {
    const stored = sessionStorage.getItem(`obe_cache_${key}`);
    if (stored) {
      const parsed = JSON.parse(stored);
      sessionCache.set(key, parsed);
      return parsed;
    }
  } catch (e) {}
  return null;
}

function setSessionCachedItem(key, value) {
  sessionCache.set(key, value);
  try {
    sessionStorage.setItem(`obe_cache_${key}`, JSON.stringify(value));
  } catch (e) {}
}

export function clearApiCache() {
  sessionCache.clear();
  try {
    Object.keys(sessionStorage).forEach((key) => {
      if (key.startsWith("obe_cache_")) {
        sessionStorage.removeItem(key);
      }
    });
  } catch (e) {}
}

function getDefaultOptions() {
  return {
    headers: getHeaders(),
    credentials: "include",
  };
}

async function fetchWithDefaults(url, options = {}) {
  const method = (options.method || "GET").toUpperCase();

  // Return cached GET response if available and not explicitly skipped
  if (method === "GET" && !options.skipCache) {
    const cachedData = getSessionCachedItem(url);
    if (cachedData) {
      return {
        ok: true,
        _isCached: true,
        json: async () => JSON.parse(JSON.stringify(cachedData)),
      };
    }
  }

  const defaultOptions = getDefaultOptions();

  // ── Per-request timeout (20s default, higher for AI ops) + limited local-dev retry ──
  const _timeoutMs = options._timeoutMs || 20000;
  const _timeoutCtrl = new AbortController();
  let _didTimeout = false;
  const _timeoutId = setTimeout(() => {
    _didTimeout = true;
    const timeoutErr = new Error(`Request timed out after ${Math.round(_timeoutMs / 1000)}s. Please try again.`);
    timeoutErr.name = 'TimeoutError';
    _timeoutCtrl.abort(timeoutErr);
  }, _timeoutMs);
  const _callerSignal = options.signal || null;
  if (_callerSignal) {
    if (_callerSignal.aborted) {
      clearTimeout(_timeoutId);
      const abortErr = new Error('Request cancelled by user.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    _callerSignal.addEventListener('abort', () => {
      const abortErr = new Error('Request cancelled by user.');
      abortErr.name = 'AbortError';
      _timeoutCtrl.abort(abortErr);
    }, { once: true });
  }
  const _isLocal = typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  let res;
  try {
    const _fetchOpts = { ...options };
    delete _fetchOpts._timeoutMs;
    for (let _attempt = 0; _attempt <= 3; _attempt++) {
      try {
        res = await fetch(url, {
          ...defaultOptions,
          ..._fetchOpts,
          headers: { ...defaultOptions.headers, ...(_fetchOpts.headers || {}) },
          signal: _timeoutCtrl.signal,
        });
        break;
      } catch (_err) {
        if (_didTimeout) {
          const timeoutErr = new Error(`Request timed out after ${Math.round(_timeoutMs / 1000)}s. Please try again.`);
          timeoutErr.name = 'TimeoutError';
          throw timeoutErr;
        }
        if (_err.name === 'AbortError') throw _err;
        const _isConn = _err.message && (_err.message.includes("Failed to fetch") || _err.message.includes("ECONNREFUSED"));
        if (_isLocal && _isConn && _attempt < 3) {
          await new Promise(r => setTimeout(r, 800));
          continue;
        }
        throw _err;
      }
    }
  } finally {
    clearTimeout(_timeoutId);
  }


  if (method !== "GET") {
    // Invalidate cache on write operations (POST, PUT, DELETE, PATCH)
    clearApiCache();
  } else {
    res._cachedUrl = url;
  }

  return res;
}

async function handleResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errorMsg =
      data.message && data.error && data.message !== data.error
        ? `${data.message}: ${data.error}`
        : (data.message || data.error || (typeof data === 'string' ? data : null) || `API request failed (HTTP ${response.status}).`);
    const error = new Error(errorMsg);
    error.response = data;
    error.status = response.status;
    throw error;
  }
  if (response._cachedUrl && !response._isCached) {
    setSessionCachedItem(response._cachedUrl, data);
  }
  return data;
}

/**
 * Executes a fetch request with automatic retries for cold starts and transient errors.
 * Specifically mitigates serverless/Render container cold-start spin-up latency.
 */
export async function fetchWithRetry(url, options = {}, retryConfig = {}) {
  const {
    maxRetries = 24,
    backoff = [2500, 3500, 4500, 5500, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000, 6000],
    maxTotalTimeMs = 150000,
    onProgress = null,
    signal = null
  } = retryConfig;

  const startTime = Date.now();
  let attempt = 0;
  let hasReportedWarming = false;
  let progressTimer = null;

  const startProgressTimer = () => {
    if (!onProgress || progressTimer) return;
    progressTimer = setInterval(() => {
      const elapsedSec = Math.round((Date.now() - startTime) / 1000);
      // ONLY flag as cold-start warming if request takes >= 5 seconds!
      // Normal warm neural inference takes 1–3 seconds and should remain completely silent.
      if (elapsedSec >= 5) {
        hasReportedWarming = true;
        onProgress({
          attempt: attempt + 1,
          maxAttempts: maxRetries,
          elapsedSec,
          statusMsg: `AI service is waking up from standby (~20–30s)... Elapsed: ${elapsedSec}s`
        });
      }
    }, 1000);
  };

  const stopProgressTimer = () => {
    if (progressTimer) {
      clearInterval(progressTimer);
      progressTimer = null;
    }
  };

  try {
    startProgressTimer();

    while (attempt <= maxRetries) {
      if (signal && signal.aborted) {
        const abortErr = new Error('Request cancelled by user.');
        abortErr.name = 'AbortError';
        throw abortErr;
      }

      const elapsedMs = Date.now() - startTime;
      if (elapsedMs >= maxTotalTimeMs) {
        throw new Error(`AI operation timed out after ${Math.round(elapsedMs / 1000)}s while waiting for microservice to wake up. Please try again shortly.`);
      }

      try {
        const res = await fetchWithDefaults(url, {
          ...options,
          signal: signal || options.signal
        });

        const data = await res.json().catch(() => ({}));

        // Check if response indicates cold start / warming up
        const isColdStart =
          res.status === 502 ||
          res.status === 503 ||
          res.status === 504 ||
          data.status === 'warming' ||
          (typeof data.message === 'string' && data.message.toLowerCase().includes('warming'));

        if (!res.ok || data.success === false) {
          if (isColdStart && (attempt < 3) && ((Date.now() - startTime) < maxTotalTimeMs)) {
            attempt++;
            setMLReadyState(false);
            hasReportedWarming = true;
            if (onProgress) {
              onProgress({
                attempt,
                maxAttempts: maxRetries,
                elapsedSec: Math.round((Date.now() - startTime) / 1000),
                statusMsg: "AI service is waking up from standby (~20–30s)..."
              });
            }
            try {
              await ensureMLServiceReady({
                timeoutMs: Math.max(15000, maxTotalTimeMs - (Date.now() - startTime)),
                onProgress,
                signal,
                force: true
              });
              continue;
            } catch (wakeErr) {
              console.warn('[fetchWithRetry] Wake-up attempt error:', wakeErr.message);
            }
          }

          const errorMsg = data.message || data.error || (typeof data === 'string' ? data : null) || `Request failed with status ${res.status}`;
          const error = new Error(errorMsg);
          error.response = data;
          error.status = res.status;
          throw error;
        }

        stopProgressTimer();
        setMLReadyState(true);
        if (onProgress) {
          onProgress({
            isComplete: true
          });
        }

        return data;
      } catch (err) {
        if (err.name === 'AbortError') {
          throw err;
        }

        const isNetworkError = err.message && (
          err.message.includes('Failed to fetch') ||
          err.message.includes('NetworkError') ||
          err.message.includes('ECONNREFUSED') ||
          err.message.includes('timeout')
        );

        if (isNetworkError && (attempt < 3) && ((Date.now() - startTime) < maxTotalTimeMs)) {
          attempt++;
          setMLReadyState(false);
          hasReportedWarming = true;
          if (onProgress) {
            onProgress({
              attempt,
              maxAttempts: maxRetries,
              elapsedSec: Math.round((Date.now() - startTime) / 1000),
              statusMsg: "AI service is waking up from standby (~20–30s)..."
            });
          }
          try {
            await ensureMLServiceReady({
              timeoutMs: Math.max(15000, maxTotalTimeMs - (Date.now() - startTime)),
              onProgress,
              signal,
              force: true
            });
            continue;
          } catch (wakeErr) {
            console.warn('[fetchWithRetry] Network error wake-up retry failed:', wakeErr.message);
          }
        }

        throw err;
      }
    }
  } finally {
    stopProgressTimer();
    if (onProgress) {
      onProgress({ isComplete: true });
    }
  }

  throw new Error('AI microservice request timed out while waking up from standby. Please try again.');
}

export const apiService = {
  clearCache: clearApiCache,
  // Academic Sessions
  async getSessions() {
    const res = await fetchWithDefaults(`${API_BASE}/api/sessions`);
    return handleResponse(res);
  },

  async createSession(payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/sessions`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async updateSession(sessionId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/sessions/${sessionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async deleteSession(sessionId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/sessions/${sessionId}`, {
      method: "DELETE",
    });
    return handleResponse(res);
  },

  // Courses
  async getCourses() {
    const res = await fetchWithDefaults(`${API_BASE}/api/courses`);
    return handleResponse(res);
  },

  async createCourse(payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/courses`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async updateCourse(courseId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/courses/${courseId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async deleteCourse(courseId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/courses/${courseId}`, {
      method: "DELETE",
    });
    return handleResponse(res);
  },

  async getCourseOutcomes(courseId) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/courses/${courseId}/co`,
    );
    return handleResponse(res);
  },

  async createCourseOutcome(courseId, payload) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/courses/${courseId}/co`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res);
  },

  async updateCourseOutcome(courseId, outcomeId, payload) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/courses/${courseId}/co/${outcomeId}`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res);
  },

  async deleteCourseOutcome(courseId, outcomeId) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/courses/${courseId}/co/${outcomeId}`,
      {
        method: "DELETE",
      },
    );
    return handleResponse(res);
  },

  async getProgramOutcomes() {
    const res = await fetchWithDefaults(`${API_BASE}/api/program-outcomes`);
    return handleResponse(res);
  },

  async createProgramOutcome(payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/program-outcomes`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async updateProgramOutcome(programOutcomeId, payload) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/program-outcomes/${programOutcomeId}`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res);
  },

  async deleteProgramOutcome(programOutcomeId) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/program-outcomes/${programOutcomeId}`,
      {
        method: "DELETE",
      },
    );
    return handleResponse(res);
  },

  async getCourseCoPoMapping(courseId) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/courses/${courseId}/co-po-mapping`,
    );
    return handleResponse(res);
  },

  async updateCourseCoPoMapping(courseId, coPoMapping) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/courses/${courseId}/co-po-mapping`,
      {
        method: "PUT",
        body: JSON.stringify({ coPoMapping }),
      },
    );
    return handleResponse(res);
  },

  async getBatches() {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches`, { skipCache: true });
    return handleResponse(res);
  },

  async createBatch(payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async updateBatch(batchId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches/${batchId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async deleteBatch(batchId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches/${batchId}`, {
      method: "DELETE",
    });
    return handleResponse(res);
  },

  async getBatchStudents(batchId) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/batches/${batchId}/students`,
      { skipCache: true }
    );
    return handleResponse(res);
  },

  async addBatchStudent(batchId, payload) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/batches/${batchId}/students`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res);
  },

  async updateBatchStudent(batchId, studentId, payload) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/batches/${batchId}/students/${studentId}`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res);
  },

  async deleteBatchStudent(batchId, studentId) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/batches/${batchId}/students/${studentId}`,
      {
        method: "DELETE",
      },
    );
    return handleResponse(res);
  },

  // Course Offerings
  async getCourseOfferings(options = {}) {
    const res = await fetchWithDefaults(`${API_BASE}/api/course-offerings`, {
      skipCache: true,
      ...options,
    });
    return handleResponse(res);
  },

  async getCourseOffering(id) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/course-offerings/${id}`,
    );
    return handleResponse(res);
  },

  async createCourseOffering(payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/course-offerings`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async updateCourseOffering(id, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/course-offerings/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async replaceCourseOfferingTeacher(id, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/course-offerings/${id}/replace-teacher`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async deleteCourseOffering(id) {
    const res = await fetchWithDefaults(`${API_BASE}/api/course-offerings/${id}`, {
      method: "DELETE",
    });
    return handleResponse(res);
  },

  async updateCoPoMapping(offeringId, coPoMapping) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/course-offerings/${offeringId}/copomapping`,
      {
        method: "PUT",
        body: JSON.stringify({ coPoMapping }),
      },
    );
    return handleResponse(res);
  },

  async updateKpiConfig(offeringId, kpiConfig) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/course-offerings/${offeringId}/kpi`,
      {
        method: "PUT",
        body: JSON.stringify(kpiConfig),
      },
    );
    return handleResponse(res);
  },

  // Students & Enrollments
  async getEnrolledStudents(offeringId) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/course-offerings/${offeringId}/students`,
    );
    return handleResponse(res);
  },

  async addStudent(offeringId, studentData) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/course-offerings/${offeringId}/students`,
      {
        method: "POST",
        body: JSON.stringify(studentData),
      },
    );
    return handleResponse(res);
  },

  async importStudents(offeringId, students) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/course-offerings/${offeringId}/students/import`,
      {
        method: "POST",
        body: JSON.stringify({ students }),
      },
    );
    return handleResponse(res);
  },

  // Assessments
  async getAssessments(offeringId) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/course-offerings/${offeringId}/assessments`,
    );
    return handleResponse(res);
  },

  async saveAssessments(offeringId, assessments) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/course-offerings/${offeringId}/assessments`,
      {
        method: "POST",
        body: JSON.stringify({ assessments }),
      },
    );
    return handleResponse(res);
  },

  // Marks
  async getMarks(offeringId) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/course-offerings/${offeringId}/marks`,
    );
    return handleResponse(res);
  },

  async saveMarks(offeringId, marks) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/course-offerings/${offeringId}/marks`,
      {
        method: "POST",
        body: JSON.stringify({ marks }),
      },
    );
    return handleResponse(res);
  },

  // Report Data
  async getReportData(offeringId) {
    const res = await fetchWithDefaults(
      `${API_BASE}/api/course-offerings/${offeringId}/report-data`,
    );
    return handleResponse(res);
  },

  // Teacher Module Specific Endpoints
  async getTeacherCourseOfferings() {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/course-offerings`, { skipCache: true });
    return handleResponse(res);
  },

  async getTeacherStudents(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/course-offerings/${offeringId}/students`);
    return handleResponse(res);
  },

  // Retake Student Management
  async getRetakeStudents(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/offerings/${offeringId}/retake-students`);
    return handleResponse(res);
  },

  async addRetakeStudent(offeringId, studentId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/offerings/${offeringId}/retake-students`, {
      method: "POST",
      body: JSON.stringify({ studentId }),
    });
    return handleResponse(res);
  },

  async removeRetakeStudent(offeringId, studentId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/offerings/${offeringId}/retake-students/${studentId}`, {
      method: "DELETE",
    });
    return handleResponse(res);
  },

  async getRetakeCandidates(offeringId, batchId, sectionId) {
    let url = `${API_BASE}/api/offerings/${offeringId}/retake-candidates?batchId=${batchId}`;
    if (sectionId) url += `&sectionId=${sectionId}`;
    const res = await fetchWithDefaults(url);
    return handleResponse(res);
  },

  async createAssessment(offeringId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/course-offerings/${offeringId}/assessments`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async updateAssessment(id, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/assessments/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async deleteAssessment(id) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/assessments/${id}`, {
      method: "DELETE",
    });
    return handleResponse(res);
  },

  async transferTheoryAssessmentMarks(payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/assessments/transfer-marks`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async getQuestionPaper(assessmentId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/assessments/${assessmentId}/question-paper`);
    return handleResponse(res);
  },

  async saveQuestionPaper(assessmentId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/assessments/${assessmentId}/question-paper`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async getQuestionBank(courseId) {
    const url = courseId
      ? `${API_BASE}/api/teacher/question-bank?courseId=${courseId}`
      : `${API_BASE}/api/teacher/question-bank`;
    const res = await fetchWithDefaults(url);
    return handleResponse(res);
  },

  async duplicateQuestionPaper(id, targetCourseOfferingId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/question-bank/${id}/duplicate`, {
      method: "POST",
      body: JSON.stringify({ targetCourseOfferingId }),
    });
    return handleResponse(res);
  },

  // =============================================
  // AI Microservice Resilience & Cold-Start APIs
  // =============================================
  async getMLStatus(timeout = 6000) {
    const res = await fetchWithDefaults(`${API_BASE}/api/ai/ml-status?timeout=${timeout}`, { skipCache: true });
    return handleResponse(res);
  },

  async wakeMLService(options = {}) {
    const res = await fetchWithDefaults(`${API_BASE}/api/ai/ml-wake`, {
      method: "POST",
      body: JSON.stringify(options),
      skipCache: true
    });
    return handleResponse(res);
  },

  async sendMLHeartbeat() {
    const res = await fetchWithDefaults(`${API_BASE}/api/ai/ml-heartbeat`, {
      method: "POST",
      skipCache: true
    });
    return handleResponse(res);
  },

  ensureMLReady(options = {}) {
    return ensureMLServiceReady(options);
  },

  async suggestMetadata(payload, options = {}) {
    return fetchWithRetry(
      `${API_BASE}/api/ai/suggest-metadata`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        _timeoutMs: 90000,
      },
      options
    );
  },

  async checkQuestionSimilarity(payload, options = {}) {
    return fetchWithRetry(
      `${API_BASE}/api/ai/similarity-check`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        _timeoutMs: 120000,
      },
      options
    );
  },

  async generateQuestionRubrics(payload, options = {}) {
    return fetchWithRetry(
      `${API_BASE}/api/ai/rubrics-generate`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        _timeoutMs: 120000,
      },
      options
    );
  },

  async rteAssist(payload, options = {}) {
    return fetchWithRetry(
      `${API_BASE}/api/ai/rte-assist`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        _timeoutMs: 90000,
      },
      options
    );
  },

  async smartCodeOutput(payload, options = {}) {
    return fetchWithRetry(
      `${API_BASE}/api/ai/smart-code-output`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        _timeoutMs: 90000,
      },
      options
    );
  },

  async getMarksSpreadsheet(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/course-offerings/${offeringId}/marks-spreadsheet`);
    return handleResponse(res);
  },

  async getCombinedBatchSpreadsheet(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/course-offerings/${offeringId}/combined-batch-spreadsheet`);
    return handleResponse(res);
  },

  async saveMarksSpreadsheet(offeringId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/course-offerings/${offeringId}/marks-spreadsheet`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async getAttainmentData(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/course-offerings/${offeringId}/attainment-data`);
    return handleResponse(res);
  },

  async getSections(batchId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches/${batchId}/sections`, { skipCache: true });
    return handleResponse(res);
  },

  async createSection(batchId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches/${batchId}/sections`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async deleteSection(batchId, sectionId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches/${batchId}/sections/${sectionId}`, {
      method: "DELETE",
    });
    return handleResponse(res);
  },

  async getSectionStudents(batchId, sectionId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches/${batchId}/sections/${sectionId}/students`, { skipCache: true });
    return handleResponse(res);
  },

  async addSectionStudent(batchId, sectionId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches/${batchId}/sections/${sectionId}/students`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async updateSectionStudent(batchId, sectionId, studentId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches/${batchId}/sections/${sectionId}/students/${studentId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async deleteSectionStudent(batchId, sectionId, studentId, mode = "auto") {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches/${batchId}/sections/${sectionId}/students/${studentId}?mode=${encodeURIComponent(mode)}`, {
      method: "DELETE",
    });
    return handleResponse(res);
  },

  async bulkDeleteSectionStudents(batchId, sectionId, studentIds, mode = "auto") {
    const res = await fetchWithDefaults(`${API_BASE}/api/batches/${batchId}/sections/${sectionId}/students/bulk-delete`, {
      method: "POST",
      body: JSON.stringify({ studentIds, mode }),
    });
    return handleResponse(res);
  },

  async getStudentAcademicSummary(studentId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/students/${studentId}/academic-summary?_t=${Date.now()}`, {
      method: "GET",
      skipCache: true,
    });
    return handleResponse(res);
  },

  async migrateStudent(studentId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/students/${studentId}/migrate`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async undoStudentMigration(studentId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/students/${studentId}/undo-migration`, {
      method: "POST",
    });
    return handleResponse(res);
  },

  async cleanupOrphanStudents() {
    const res = await fetchWithDefaults(`${API_BASE}/api/students/cleanup-orphans`, {
      method: "POST",
    });
    return handleResponse(res);
  },

  // Intelligent Excel Parser Endpoints
  async parseExcelStudents(file) {
    const formData = new FormData();
    formData.append("file", file);
    const API_BASE_URL = getApiBaseUrl();

    // Build auth headers (exclude Content-Type so browser sets multipart boundary)
    const token = localStorage.getItem("obe-auth-token");
    const adminSession = localStorage.getItem("obe-admin-session") === "true";
    const authHeaders = {};
    if (token) authHeaders["Authorization"] = `Bearer ${token}`;
    if (adminSession) {
      authHeaders["x-admin-email"] = "admin@gmail.com";
      authHeaders["x-admin-password"] = "Admin@123";
    }

    const res = await fetch(`${API_BASE_URL}/api/admin/students/parse-excel`, {
      method: "POST",
      credentials: "include",
      headers: authHeaders,
      body: formData,
    });
    return handleResponse(res);
  },


  async bulkImportSectionStudents(batchId, sectionId, students) {
    const res = await fetchWithDefaults(`${API_BASE}/api/admin/batches/${batchId}/sections/${sectionId}/students/bulk`, {
      method: "POST",
      body: JSON.stringify({ students }),
    });
    return handleResponse(res);
  },

  // Student Course Survey Endpoints
  async getSurveys(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/surveys/offering/${offeringId}`, { skipCache: true });
    return handleResponse(res);
  },

  async createSurvey(payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/surveys`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async updateSurvey(id, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/surveys/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async deleteSurvey(id) {
    const res = await fetchWithDefaults(`${API_BASE}/api/surveys/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return handleResponse(res);
  },

  async publishSurvey(id) {
    const res = await fetchWithDefaults(`${API_BASE}/api/surveys/${encodeURIComponent(id)}/publish`, {
      method: "POST",
    });
    return handleResponse(res);
  },

  async resetSurveyDefaults(id) {
    const res = await fetchWithDefaults(`${API_BASE}/api/surveys/${encodeURIComponent(id)}/reset-defaults`, {
      method: "POST",
    });
    return handleResponse(res);
  },

  async getPublicSurvey(id) {
    const res = await fetchWithDefaults(`${API_BASE}/api/public/surveys/${encodeURIComponent(id)}`, { skipCache: true });
    return handleResponse(res);
  },

  async verifyStudent(id, studentId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/public/surveys/${encodeURIComponent(id)}/verify-student`, {
      method: "POST",
      body: JSON.stringify({ studentId }),
    });
    return handleResponse(res);
  },

  async submitSurveyResponse(id, payload) {
    clearApiCache();
    const res = await fetchWithDefaults(`${API_BASE}/api/public/surveys/${encodeURIComponent(id)}/submit`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    clearApiCache();
    return handleResponse(res);
  },

  async getSurveyAnalytics(id) {
    const res = await fetchWithDefaults(`${API_BASE}/api/surveys/${encodeURIComponent(id)}/analytics`, { skipCache: true });
    return handleResponse(res);
  },

  async getRecentActivities(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/course-offerings/${offeringId}/activities`);
    return handleResponse(res);
  },

  async resetRecentActivities(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/teacher/course-offerings/${offeringId}/activities`, {
      method: "DELETE"
    });
    return handleResponse(res);
  },

  // PO Recommendation Matrix API
  async getPORecommendationStudents(threshold = 50, offeringId = "", teacherId = "", refresh = false) {
    let url = `${API_BASE}/api/po-recommendation/students?threshold=${threshold}&_t=${Date.now()}${refresh ? '&refresh=true' : ''}`;
    if (offeringId) url += `&offeringId=${encodeURIComponent(offeringId)}`;
    if (teacherId) url += `&teacherId=${encodeURIComponent(teacherId)}`;
    const res = await fetchWithDefaults(url, { cache: 'no-store' });
    return handleResponse(res);
  },

  async getStudentPORecommendation(studentId, threshold = 50) {
    const res = await fetchWithDefaults(`${API_BASE}/api/po-recommendation/student/${encodeURIComponent(studentId)}?threshold=${threshold}&recalculate=true`);
    return handleResponse(res);
  },

  async savePORecommendation(payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/po-recommendation/save`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async syncAllPORecommendations(threshold = 50) {
    const res = await fetchWithDefaults(`${API_BASE}/api/po-recommendation/sync-all`, {
      method: "POST",
      body: JSON.stringify({ threshold }),
    });
    return handleResponse(res);
  },

  // =============================================
  // CO-PO Request/Approval Workflow
  // =============================================

  async submitCOPORequest(payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/copo-requests`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async getMyCOPORequests(courseId) {
    let url = `${API_BASE}/api/copo-requests/my`;
    if (courseId) url += `?courseId=${encodeURIComponent(courseId)}`;
    const res = await fetchWithDefaults(url);
    return handleResponse(res);
  },

  async getAllCOPORequests(filters = {}) {
    const params = new URLSearchParams();
    if (filters.status) params.append("status", filters.status);
    if (filters.courseId) params.append("courseId", filters.courseId);
    const qs = params.toString();
    const res = await fetchWithDefaults(`${API_BASE}/api/copo-requests${qs ? `?${qs}` : ""}`);
    return handleResponse(res);
  },

  async getCOPORequestCount() {
    const res = await fetchWithDefaults(`${API_BASE}/api/copo-requests/count`);
    return handleResponse(res);
  },

  async updateCOPORequestStatus(requestId, status, adminNote = "") {
    const res = await fetchWithDefaults(`${API_BASE}/api/copo-requests/${requestId}/status`, {
      method: "PUT",
      body: JSON.stringify({ status, adminNote }),
    });
    return handleResponse(res);
  },

  async dismissCOPORequest(requestId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/copo-requests/${requestId}/dismiss`, {
      method: "PUT",
    });
    return handleResponse(res);
  },

  async getCOPORequestHistory(filters = {}) {
    const params = new URLSearchParams();
    if (filters.status) params.append("status", filters.status);
    if (filters.courseId) params.append("courseId", filters.courseId);
    if (filters.startDate) params.append("startDate", filters.startDate);
    if (filters.endDate) params.append("endDate", filters.endDate);
    if (filters.limit) params.append("limit", filters.limit);
    const qs = params.toString();
    const res = await fetchWithDefaults(`${API_BASE}/api/copo-requests/history${qs ? `?${qs}` : ""}`);
    return handleResponse(res);
  },

  async deleteCloudinaryImage(urlOrPublicId) {
    if (!urlOrPublicId) return null;
    try {
      const isUrl = typeof urlOrPublicId === 'string' && urlOrPublicId.startsWith('http');
      const payload = isUrl ? { url: urlOrPublicId } : { publicId: urlOrPublicId };
      const res = await fetchWithDefaults(`${API_BASE}/api/upload/delete-image`, {
        method: "POST",
        body: JSON.stringify(payload),
        skipCache: true,
      });
      return handleResponse(res);
    } catch (err) {
      console.warn("Failed to delete image from Cloudinary:", err);
      return null;
    }
  },

  // ----------------------------------------------------------------
  // STUDENT FEEDBACK / QR EVALUATION SYSTEM
  // ----------------------------------------------------------------

  /** Get all evaluations for a course offering (teacher-side) */
  async getEvaluations(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/evaluations/offering/${offeringId}`);
    return handleResponse(res);
  },

  /** Create a new evaluation form (draft) */
  async createEvaluation(payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/evaluations`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  /** Update an evaluation's title, dates, questions, or description */
  async updateEvaluation(evaluationId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/evaluations/${evaluationId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  /** Delete an evaluation and all its associated responses */
  async deleteEvaluation(evaluationId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/evaluations/${evaluationId}`, {
      method: "DELETE",
    });
    return handleResponse(res);
  },

  /** Publish an evaluation - generates QR code, public link, and unique evaluation ID */
  async publishEvaluation(evaluationId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/evaluations/${evaluationId}/publish`, {
      method: "POST",
    });
    return handleResponse(res);
  },

  /** Public (no auth): Fetch evaluation form by evaluationId or _id */
  async getPublicEvaluation(evaluationId) {
    const base = getApiBaseUrl();
    const res = await fetch(`${base}/api/public/evaluations/${evaluationId}`);
    return handleResponse(res);
  },

  /** Public (no auth): Submit student feedback response */
  async submitEvaluationResponse(evaluationId, payload) {
    const base = getApiBaseUrl();
    const res = await fetch(`${base}/api/public/evaluations/${evaluationId}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  /** Get analytics and all responses for an evaluation (teacher/admin) */
  async getEvaluationAnalytics(evaluationId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/evaluations/${evaluationId}/analytics`);
    return handleResponse(res);
  },
  // ══════════════════════════════════════════════════════
  // LAB / SESSIONAL MODULE METHODS
  // ══════════════════════════════════════════════════════

  /** Get lab assessment config for an offering (creates default if none) */
  async getLabConfig(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/config`);
    return handleResponse(res);
  },

  /** Save / update lab assessment config */
  async saveLabConfig(offeringId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/config`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  /** Get all evaluation CO mappings for an offering */
  async getLabEvaluationCO(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/evaluation-co`);
    return handleResponse(res);
  },

  /** Bulk save evaluation CO mappings */
  async saveLabEvaluationCO(offeringId, mappings) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/evaluation-co`, {
      method: 'POST',
      body: JSON.stringify({ mappings }),
    });
    return handleResponse(res);
  },

  /** Get all students' lab marks for an offering */
  async getLabMarks(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/marks`);
    return handleResponse(res);
  },

  /** Save marks for one component (CPE, Lab Report, or simple components) */
  async saveLabMarks(offeringId, componentKey, marksData) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/marks/${componentKey}`, {
      method: 'POST',
      body: JSON.stringify({ marksData }),
    });
    return handleResponse(res);
  },

  /** Get full marksheet (config + all marks + evalCOs) */
  async getLabMarksheet(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/marksheet`);
    return handleResponse(res);
  },

  /** Delete all student marks for a lab component and disable it */
  async deleteLabComponentMarks(offeringId, componentKey) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/component/${componentKey}/marks`, {
      method: 'DELETE',
    });
    return handleResponse(res);
  },

  /** Transfer student marks and migrate from one lab component to another */
  async transferLabComponentMarks(offeringId, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/component/transfer-marks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  /** Recalculate scaled scores for all students after config change */

  /** Get lab question paper for a component (optionally a specific eval session) */
  async getLabQuestionPaper(offeringId, componentKey, evalNum) {
    const url = evalNum
      ? `${API_BASE}/api/lab/${offeringId}/question-paper/${componentKey}?evalNum=${evalNum}`
      : `${API_BASE}/api/lab/${offeringId}/question-paper/${componentKey}`;
    const res = await fetchWithDefaults(url);
    return handleResponse(res);
  },

  /** Save lab question paper for a component */
  async saveLabQuestionPaper(offeringId, componentKey, evalNum, payload) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/question-paper/${componentKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, evalNum }),
    });
    return handleResponse(res);
  },

    async recalculateLabMarks(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/recalculate`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    return handleResponse(res);
  },


  async getLabStudentCOData(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/student-co-data`);
    return handleResponse(res);
  },

  async deleteLabSession(offeringId, componentKey, evalNum) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/session/${componentKey}/${evalNum}`, {
      method: 'DELETE',
    });
    return handleResponse(res);
  },

  /** Project Groups (Integrated Design Project / CSE 301) */
  async getLabGroups(offeringId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/groups`);
    return handleResponse(res);
  },

  async createLabGroup(offeringId, data) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/groups`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateLabGroup(offeringId, groupId, data) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/groups/${groupId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteLabGroup(offeringId, groupId) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/groups/${groupId}`, {
      method: 'DELETE',
    });
    return handleResponse(res);
  },

  async autoPartitionLabGroups(offeringId, groupSize, studentIds) {
    const res = await fetchWithDefaults(`${API_BASE}/api/lab/${offeringId}/groups/auto-partition`, {
      method: 'POST',
      body: JSON.stringify({ groupSize, studentIds }),
    });
    return handleResponse(res);
  },
};