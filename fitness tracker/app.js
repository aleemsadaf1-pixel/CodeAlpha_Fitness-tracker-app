/* =========================================
   FITPULSE - FITNESS TRACKER
   Main Application Logic
   ========================================= */

'use strict';

// ─────────────────────────────────────────
//  CONSTANTS & STATE
// ─────────────────────────────────────────
const STORAGE_KEY   = 'fitpulse_activities';
const GOALS_KEY     = 'fitpulse_goals';

const EXERCISE_EMOJI = {
  Running: '🏃', Walking: '🚶', Cycling: '🚴',
  Swimming: '🏊', Gym: '🏋️', Yoga: '🧘',
  HIIT: '⚡', Other: '🎯'
};

const TYPE_COLORS = {
  Running:  '#6366f1', Walking: '#06b6d4', Cycling: '#10b981',
  Swimming: '#f59e0b', Gym:     '#f43f5e', Yoga:    '#8b5cf6',
  HIIT:     '#ec4899', Other:   '#94a3b8'
};

let activities   = [];
let goals        = { steps: 10000, calories: 500, duration: 60 };
let selectedType = 'Running';
let activeFilter = 'all';
let weeklyChart  = null;
let typeChart    = null;
let pendingDeleteId = null;

// ─────────────────────────────────────────
//  STORAGE HELPERS
// ─────────────────────────────────────────
function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    activities = raw ? JSON.parse(raw) : [];
  } catch { activities = []; }

  try {
    const raw = localStorage.getItem(GOALS_KEY);
    if (raw) goals = { ...goals, ...JSON.parse(raw) };
  } catch {}
}

function saveActivities() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(activities));
}

function saveGoals() {
  localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
}

// ─────────────────────────────────────────
//  DATE HELPERS
// ─────────────────────────────────────────
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function getWeekDates() {
  const today = new Date();
  const dow   = today.getDay(); // 0=Sun
  const start = new Date(today);
  start.setDate(today.getDate() - dow);
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function greetUser() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning! Let's crush your goals today 💪";
  if (h < 17) return "Good afternoon! Keep that momentum going 🔥";
  return "Good evening! Time for your workout 🌙";
}

// ─────────────────────────────────────────
//  AGGREGATION
// ─────────────────────────────────────────
function getTodayActivities() {
  const t = todayStr();
  return activities.filter(a => a.date === t);
}

function getTodayStats() {
  const today = getTodayActivities();
  return {
    steps:    today.reduce((s, a) => s + (a.steps    || 0), 0),
    calories: today.reduce((s, a) => s + (a.calories || 0), 0),
    workouts: today.length,
    duration: today.reduce((s, a) => s + (a.duration || 0), 0),
  };
}

function getWeekStats() {
  const week = getWeekDates();
  const weekActivities = activities.filter(a => week.includes(a.date));
  return {
    steps:    weekActivities.reduce((s, a) => s + (a.steps    || 0), 0),
    calories: weekActivities.reduce((s, a) => s + (a.calories || 0), 0),
    workouts: weekActivities.length,
    duration: weekActivities.reduce((s, a) => s + (a.duration || 0), 0),
    distance: weekActivities.reduce((s, a) => s + (a.distance || 0), 0),
  };
}

function getWeeklyChartData() {
  const labels  = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dates   = getWeekDates();
  const stepsData    = dates.map(d => activities.filter(a => a.date === d).reduce((s, a) => s + (a.steps    || 0), 0));
  const caloriesData = dates.map(d => activities.filter(a => a.date === d).reduce((s, a) => s + (a.calories || 0), 0));
  return { labels, stepsData, caloriesData };
}

function getTypeBreakdown() {
  const counts = {};
  activities.forEach(a => { counts[a.type] = (counts[a.type] || 0) + 1; });
  return counts;
}

// ─────────────────────────────────────────
//  DASHBOARD
// ─────────────────────────────────────────
function renderDashboard() {
  // Greeting & date
  document.getElementById('dashGreeting').textContent = greetUser();
  document.getElementById('currentDate').textContent  = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric'
  });

  const stats = getTodayStats();

  // Animate counters
  animateCounter('stat-steps',    stats.steps,    0);
  animateCounter('stat-calories', stats.calories, 0);
  animateCounter('stat-workouts', stats.workouts, 0);
  animateCounter('stat-duration', stats.duration, 0);

  // Progress bars
  setBar('bar-steps',    stats.steps    / goals.steps    * 100);
  setBar('bar-calories', stats.calories / goals.calories * 100);
  setBar('bar-workouts', stats.workouts > 0 ? 100 : 0);
  setBar('bar-duration', stats.duration / goals.duration * 100);

  // Goal targets
  document.getElementById('target-steps').textContent    = `Goal: ${goals.steps.toLocaleString()}`;
  document.getElementById('target-calories').textContent = `Goal: ${goals.calories.toLocaleString()} kcal`;
  document.getElementById('target-duration').textContent = `Goal: ${goals.duration} min`;

  renderWeeklyChart();
  renderTypeChart();
  renderRecentList();
}

function setBar(id, pct) {
  const el = document.getElementById(id);
  if (el) el.style.width = Math.min(pct, 100) + '%';
}

function animateCounter(id, target, start) {
  const el = document.getElementById(id);
  if (!el) return;
  const duration = 700;
  const startTime = performance.now();
  function update(now) {
    const t = Math.min((now - startTime) / duration, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(start + (target - start) * ease).toLocaleString();
    if (t < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}

function renderWeeklyChart() {
  const { labels, stepsData, caloriesData } = getWeeklyChartData();
  const ctx = document.getElementById('weeklyChart').getContext('2d');

  if (weeklyChart) weeklyChart.destroy();

  weeklyChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Steps',
          data: stepsData,
          backgroundColor: 'rgba(99,102,241,0.7)',
          borderColor: 'rgba(99,102,241,1)',
          borderWidth: 1,
          borderRadius: 6,
          borderSkipped: false,
          yAxisID: 'y',
        },
        {
          label: 'Calories',
          data: caloriesData,
          backgroundColor: 'rgba(244,63,94,0.7)',
          borderColor: 'rgba(244,63,94,1)',
          borderWidth: 1,
          borderRadius: 6,
          borderSkipped: false,
          yAxisID: 'y1',
          type: 'line',
          tension: 0.4,
          pointBackgroundColor: '#f43f5e',
          pointRadius: 4,
          pointHoverRadius: 6,
          fill: false,
        }
      ]
    },
    options: {
      responsive: true,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(18,18,26,0.95)',
          borderColor: 'rgba(255,255,255,0.1)',
          borderWidth: 1,
          titleColor: '#f1f5f9',
          bodyColor: '#94a3b8',
          padding: 12,
          cornerRadius: 10,
        }
      },
      scales: {
        x: {
          grid: { color: 'rgba(255,255,255,0.04)' },
          ticks: { color: '#94a3b8', font: { size: 12 } },
          border: { display: false }
        },
        y: {
          type: 'linear',
          position: 'left',
          grid: { color: 'rgba(255,255,255,0.06)' },
          ticks: { color: '#94a3b8', font: { size: 11 } },
          border: { display: false }
        },
        y1: {
          type: 'linear',
          position: 'right',
          grid: { drawOnChartArea: false },
          ticks: { color: '#94a3b8', font: { size: 11 } },
          border: { display: false }
        }
      }
    }
  });
}

function renderTypeChart() {
  const breakdown = getTypeBreakdown();
  const labels    = Object.keys(breakdown);
  const data      = Object.values(breakdown);
  const colors    = labels.map(l => TYPE_COLORS[l] || '#94a3b8');
  const total     = data.reduce((s, v) => s + v, 0);

  document.getElementById('doughnutCenter').innerHTML =
    `<p class="doughnut-number">${total}</p><p class="doughnut-label">${total === 1 ? 'workout' : 'workouts'}</p>`;

  const ctx = document.getElementById('typeChart').getContext('2d');
  if (typeChart) typeChart.destroy();

  typeChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data: data.length ? data : [1],
        backgroundColor: data.length ? colors.map(c => c + 'cc') : ['rgba(255,255,255,0.06)'],
        borderColor:     data.length ? colors : ['rgba(255,255,255,0.06)'],
        borderWidth: 2,
        hoverOffset: 6,
      }]
    },
    options: {
      cutout: '72%',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: data.length > 0,
          backgroundColor: 'rgba(18,18,26,0.95)',
          borderColor: 'rgba(255,255,255,0.1)',
          borderWidth: 1,
          titleColor: '#f1f5f9',
          bodyColor: '#94a3b8',
          padding: 12,
          cornerRadius: 10,
          callbacks: {
            label: ctx => ` ${ctx.label}: ${ctx.raw} session${ctx.raw !== 1 ? 's' : ''}`
          }
        }
      }
    }
  });
}

function renderRecentList() {
  const container = document.getElementById('recentList');
  const recent    = [...activities].reverse().slice(0, 5);
  renderActivityItems(container, recent, true);
}

// ─────────────────────────────────────────
//  HISTORY PAGE
// ─────────────────────────────────────────
function renderHistory() {
  const container   = document.getElementById('historyList');
  const searchQuery = document.getElementById('searchInput').value.toLowerCase().trim();

  let filtered = [...activities].reverse();
  if (activeFilter !== 'all') {
    filtered = filtered.filter(a => a.type === activeFilter);
  }
  if (searchQuery) {
    filtered = filtered.filter(a =>
      a.type.toLowerCase().includes(searchQuery) ||
      (a.notes || '').toLowerCase().includes(searchQuery) ||
      a.date.includes(searchQuery)
    );
  }
  renderActivityItems(container, filtered, false);
}

// ─────────────────────────────────────────
//  SHARED ACTIVITY ITEM RENDERER
// ─────────────────────────────────────────
function renderActivityItems(container, list, compact) {
  if (!list.length) {
    container.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
        </svg>
        <p>${compact ? 'No activities yet. Start logging to see your progress!' : 'No matching activities found.'}</p>
        ${compact ? '<button class="btn-primary btn-sm" id="quickLogBtn">Log First Activity</button>' : ''}
      </div>`;
    document.getElementById('quickLogBtn')?.addEventListener('click', () => navigateTo('log'));
    return;
  }

  container.innerHTML = list.map(a => `
    <div class="activity-item" data-id="${a.id}">
      <div class="activity-emoji">${EXERCISE_EMOJI[a.type] || '🎯'}</div>
      <div class="activity-details">
        <p class="activity-name">${a.type}</p>
        <p class="activity-meta">${formatDate(a.date)}${a.distance ? ` · ${a.distance} km` : ''}${a.notes ? ` · "${a.notes.slice(0, 40)}${a.notes.length > 40 ? '…' : ''}"` : ''}</p>
      </div>
      <div class="activity-stats">
        <span class="activity-calories">${a.calories ? a.calories + ' kcal' : '—'}</span>
        <span class="activity-duration">${a.duration} min</span>
        <span class="intensity-badge intensity-${a.intensity}">${a.intensity}</span>
      </div>
      <button class="delete-btn" data-id="${a.id}" aria-label="Delete activity">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="3 6 5 6 21 6"/>
          <path d="M19 6l-1 14H6L5 6"/>
          <path d="M10 11v6M14 11v6"/>
          <path d="M9 6V4h6v2"/>
        </svg>
      </button>
    </div>
  `).join('');

  // Delete button handlers
  container.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      pendingDeleteId = btn.dataset.id;
      showModal(
        'Delete Activity',
        'Are you sure you want to delete this activity? This action cannot be undone.',
        () => {
          deleteActivity(pendingDeleteId);
          pendingDeleteId = null;
        }
      );
    });
  });
}

function deleteActivity(id) {
  activities = activities.filter(a => a.id !== id);
  saveActivities();
  renderDashboard();
  renderHistory();
  renderGoalsPage();
  showToast('🗑️', 'Activity deleted');
}

// ─────────────────────────────────────────
//  LOG ACTIVITY FORM
// ─────────────────────────────────────────
function initLogForm() {
  // Set today's date as default
  const dateInput = document.getElementById('input-date');
  dateInput.value = todayStr();
  dateInput.max   = todayStr();

  // Exercise type buttons
  document.getElementById('typeGrid').addEventListener('click', e => {
    const btn = e.target.closest('.type-btn');
    if (!btn) return;
    document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedType = btn.dataset.type;
  });

  // Form submit
  document.getElementById('logForm').addEventListener('submit', e => {
    e.preventDefault();
    const form     = e.target;
    const duration = parseInt(form.duration.value, 10);
    if (!duration || duration < 1) {
      shakeField('input-duration');
      showToast('⚠️', 'Please enter a valid duration');
      return;
    }

    const activity = {
      id:        Date.now().toString(),
      type:      selectedType,
      date:      form.date.value || todayStr(),
      duration,
      steps:     parseInt(form.steps.value, 10)    || 0,
      calories:  parseInt(form.calories.value, 10) || 0,
      distance:  parseFloat(form.distance.value)   || 0,
      intensity: form.intensity.value,
      notes:     form.notes.value.trim(),
    };

    activities.push(activity);
    saveActivities();

    form.reset();
    dateInput.value = todayStr();

    // Reset type selection
    document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('type-Running').classList.add('active');
    selectedType = 'Running';

    showToast('✅', `${selectedType || activity.type} logged successfully!`);

    // Animate submit button
    const btn = document.getElementById('submitBtn');
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Saved!`;
    setTimeout(() => {
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Save Activity`;
    }, 2000);

    renderDashboard();
    renderHistory();
    renderGoalsPage();
  });
}

function shakeField(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.animation = 'shake 0.4s ease';
  el.addEventListener('animationend', () => { el.style.animation = ''; }, { once: true });
}

// ─────────────────────────────────────────
//  GOALS PAGE
// ─────────────────────────────────────────
function renderGoalsPage() {
  const stats = getTodayStats();
  const week  = getWeekStats();

  // Update goal input placeholders with current values
  document.getElementById('goal-input-steps').value    = goals.steps;
  document.getElementById('goal-input-calories').value = goals.calories;
  document.getElementById('goal-input-duration').value = goals.duration;

  // Update current values text
  document.getElementById('goal-steps-current').textContent    = `Today: ${stats.steps.toLocaleString()} steps`;
  document.getElementById('goal-calories-current').textContent = `Today: ${stats.calories.toLocaleString()} kcal`;
  document.getElementById('goal-duration-current').textContent = `Today: ${stats.duration} min`;

  // Animate rings
  updateRing('steps',    stats.steps    / goals.steps    * 100);
  updateRing('calories', stats.calories / goals.calories * 100);
  updateRing('duration', stats.duration / goals.duration * 100);

  // Weekly summary
  document.getElementById('week-steps').textContent    = week.steps.toLocaleString();
  document.getElementById('week-calories').textContent = week.calories.toLocaleString();
  document.getElementById('week-workouts').textContent = week.workouts;
  document.getElementById('week-duration').textContent = week.duration + ' min';
  document.getElementById('week-distance').textContent = week.distance.toFixed(1) + ' km';
}

function updateRing(type, pct) {
  const circumference = 314.16; // 2 * π * 50
  const clampedPct    = Math.min(pct, 100);
  const offset        = circumference - (clampedPct / 100) * circumference;
  const ringEl        = document.getElementById(`ringFill-${type}`);
  const pctEl         = document.getElementById(`ring-${type}-pct`);
  if (ringEl) ringEl.style.strokeDashoffset = offset;
  if (pctEl)  pctEl.textContent = Math.round(clampedPct) + '%';
}

function initGoalsPage() {
  // Inject SVG gradient defs
  const svgDefs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svgDefs.setAttribute('class', 'svg-defs');
  svgDefs.innerHTML = `
    <defs>
      <linearGradient id="stepsGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#6366f1"/>
        <stop offset="100%" stop-color="#8b5cf6"/>
      </linearGradient>
      <linearGradient id="calGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f43f5e"/>
        <stop offset="100%" stop-color="#f59e0b"/>
      </linearGradient>
      <linearGradient id="durGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ec4899"/>
        <stop offset="100%" stop-color="#8b5cf6"/>
      </linearGradient>
    </defs>`;
  document.body.appendChild(svgDefs);

  // Goal set buttons
  document.querySelectorAll('[data-goal]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key   = btn.dataset.goal;
      const input = document.getElementById(`goal-input-${key}`);
      const val   = parseFloat(input.value);
      if (!val || val <= 0) {
        shakeField(`goal-input-${key}`);
        return;
      }
      goals[key] = val;
      saveGoals();
      renderGoalsPage();
      renderDashboard();
      showToast('🎯', `${key.charAt(0).toUpperCase() + key.slice(1)} goal updated!`);
    });
  });
}

// ─────────────────────────────────────────
//  NAVIGATION
// ─────────────────────────────────────────
function navigateTo(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  document.getElementById(`page-${page}`)?.classList.add('active');
  document.getElementById(`nav-${page}`)?.classList.add('active');

  if (page === 'dashboard') renderDashboard();
  if (page === 'history')   renderHistory();
  if (page === 'goals')     renderGoalsPage();
  if (page === 'log') {
    document.getElementById('input-date').value = todayStr();
  }
}

function initNavigation() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      navigateTo(item.dataset.page);
    });
  });

  // Sidebar toggle
  document.getElementById('sidebarToggle').addEventListener('click', () => {
    const sidebar = document.getElementById('sidebar');
    const main    = document.getElementById('mainContent');
    sidebar.classList.toggle('collapsed');
    main.classList.toggle('expanded');
  });

  // "View All" → history
  document.getElementById('viewAllBtn')?.addEventListener('click', e => {
    e.preventDefault();
    navigateTo('history');
  });

  // Filter buttons on history
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.dataset.filter;
      renderHistory();
    });
  });

  // Search
  document.getElementById('searchInput').addEventListener('input', renderHistory);

  // Clear All
  document.getElementById('clearAllBtn').addEventListener('click', () => {
    if (!activities.length) {
      showToast('ℹ️', 'No activities to clear');
      return;
    }
    showModal('Clear All Activities', `This will permanently delete all ${activities.length} activity records. Are you sure?`, () => {
      activities = [];
      saveActivities();
      renderDashboard();
      renderHistory();
      renderGoalsPage();
      showToast('🗑️', 'All activities cleared');
    });
  });
}

// ─────────────────────────────────────────
//  TOAST
// ─────────────────────────────────────────
let toastTimer = null;
function showToast(icon, message) {
  const toast = document.getElementById('toast');
  document.getElementById('toastIcon').textContent = icon;
  document.getElementById('toastMsg').textContent  = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
}

// ─────────────────────────────────────────
//  MODAL
// ─────────────────────────────────────────
let modalCallback = null;
function showModal(title, body, onConfirm) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').textContent  = body;
  document.getElementById('modalOverlay').classList.add('show');
  modalCallback = onConfirm;
}
function hideModal() {
  document.getElementById('modalOverlay').classList.remove('show');
  modalCallback = null;
}

function initModal() {
  document.getElementById('modalCancel').addEventListener('click', hideModal);
  document.getElementById('modalConfirm').addEventListener('click', () => {
    if (modalCallback) modalCallback();
    hideModal();
  });
  document.getElementById('modalOverlay').addEventListener('click', e => {
    if (e.target === document.getElementById('modalOverlay')) hideModal();
  });
}

// ─────────────────────────────────────────
//  SHAKE ANIMATION (inject keyframe)
// ─────────────────────────────────────────
function injectShakeKeyframe() {
  const style = document.createElement('style');
  style.textContent = `
    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      20%       { transform: translateX(-6px); }
      40%       { transform: translateX(6px); }
      60%       { transform: translateX(-4px); }
      80%       { transform: translateX(4px); }
    }`;
  document.head.appendChild(style);
}

// ─────────────────────────────────────────
//  SEED DEMO DATA (first run)
// ─────────────────────────────────────────
function seedDemoData() {
  if (activities.length > 0) return; // Only seed on first run

  const types    = ['Running', 'Gym', 'Cycling', 'Walking', 'HIIT', 'Yoga', 'Running', 'Swimming'];
  const today    = new Date();
  const demoData = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const type    = types[i % types.length];
    const base    = { Running: 6, Gym: 5, Cycling: 8, Walking: 4, HIIT: 4, Yoga: 3, Swimming: 7 };
    const duration = (base[type] || 5) * 6 + Math.floor(Math.random() * 20);

    demoData.push({
      id:        `demo-${i}`,
      type,
      date:      dateStr,
      duration,
      steps:     type === 'Running' ? 8000 + Math.floor(Math.random() * 3000) : type === 'Walking' ? 5000 + Math.floor(Math.random() * 2000) : Math.floor(Math.random() * 3000),
      calories:  Math.round(duration * (type === 'HIIT' ? 10 : type === 'Running' ? 9 : 7)),
      distance:  type === 'Running' || type === 'Cycling' ? parseFloat((duration * 0.12).toFixed(1)) : 0,
      intensity: ['Low', 'Medium', 'High'][Math.floor(Math.random() * 3)],
      notes:     '',
    });
  }

  activities = demoData;
  saveActivities();
}

// ─────────────────────────────────────────
//  INIT
// ─────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  injectShakeKeyframe();
  loadData();
  seedDemoData();

  initNavigation();
  initLogForm();
  initGoalsPage();
  initModal();

  renderDashboard();

  // Kick off ring animations after slight delay
  setTimeout(() => renderGoalsPage(), 100);
});
