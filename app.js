const STORAGE_KEY = 'fokusku_android_v2';
const todayStr = () => {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d - offset).toISOString().split('T')[0];
};

let state = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {
  darkMode: false,
  filter: 'today',
  folders: [
    { id: 'f-kerja', name: 'Pekerjaan', color: '#4f46e5' },
    { id: 'f-pribadi', name: 'Pribadi', color: '#10b981' }
  ],
  tasks: [
    { id: 't1', title: 'Selesaikan desain UI aplikasi Android', notes: 'Pastikan nyaman di layar HP', date: todayStr(), time: '14:00', reminded: false, priority: 'high', folderId: 'f-kerja', completed: false },
    { id: 't2', title: 'Olahraga sore 30 menit', notes: '', date: todayStr(), time: '17:00', reminded: false, priority: 'medium', folderId: 'f-pribadi', completed: false },
    { id: 't3', title: 'Belanja kebutuhan mingguan', notes: 'Susu, telur, buah, kopi', date: '', time: '', reminded: false, priority: 'low', folderId: 'f-pribadi', completed: false }
  ],
  habits: [
    { id: 'h1', title: 'Minum 8 gelas air putih', streak: 4, doneToday: false },
    { id: 'h2', title: 'Membaca buku 15 menit', streak: 7, doneToday: true }
  ]
};

let activeTaskId = null;
let calCurrentDate = new Date();
let selectedCalDate = todayStr();

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  renderAll();
}

// ==========================================
// 1. NOTIFIKASI PENGINGAT & ALARM SUARA
// ==========================================
function updateNotifBadge() {
  const badge = document.getElementById('notifStatusBadge');
  if (!('Notification' in window)) {
    badge.textContent = 'Tidak Didukung';
    badge.className = 'font-bold text-rose-500';
    return;
  }
  const perm = Notification.permission;
  if (perm === 'granted') {
    badge.textContent = 'Aktif ✓';
    badge.className = 'font-bold text-emerald-500';
  } else if (perm === 'denied') {
    badge.textContent = 'Diblokir Browser';
    badge.className = 'font-bold text-rose-500';
  } else {
    badge.textContent = 'Belum Diizinkan';
    badge.className = 'font-bold text-amber-500';
  }
}

async function requestNotifPermission() {
  if (!('Notification' in window)) {
    alert('Browser ini tidak mendukung notifikasi sistem.');
    return;
  }
  const perm = await Notification.requestPermission();
  updateNotifBadge();
  if (perm === 'granted') {
    playChime();
    new Notification('FokusKu Pengingat Aktif!', {
      body: 'Anda akan menerima notifikasi tepat waktu saat jadwal tugas tiba.'
    });
  } else {
    alert('Izin notifikasi belum aktif. Pastikan mengizinkan notifikasi di pengaturan situs Chrome.');
  }
}

document.getElementById('btnNotifPerm').addEventListener('click', requestNotifPermission);

function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(587.33, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch (e) {}
}

function checkReminders() {
  const now = new Date();
  const curDate = todayStr();
  const curTime = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  let changed = false;

  state.tasks.forEach(t => {
    if (!t.completed && !t.reminded && t.date === curDate && t.time === curTime) {
      t.reminded = true;
      changed = true;
      playChime();
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('⏰ Pengingat FokusKu: ' + t.title, {
          body: t.notes || 'Waktunya mengerjakan tugas terjadwal Anda!'
        });
      } else {
        alert('⏰ Pengingat Tugas: ' + t.title);
      }
    }
  });

  if (changed) saveState();
}
setInterval(checkReminders, 15000);

// ==========================================
// 2. EKSPOR & IMPOR DATA CADANGAN (.JSON)
// ==========================================
const backupModal = document.getElementById('backupModal');
document.getElementById('btnOpenBackup').addEventListener('click', () => {
  updateNotifBadge();
  backupModal.classList.remove('hidden');
});
document.getElementById('btnSidebarBackup').addEventListener('click', () => {
  toggleSidebar(false);
  updateNotifBadge();
  backupModal.classList.remove('hidden');
});
document.getElementById('btnCloseBackup').addEventListener('click', () => {
  backupModal.classList.add('hidden');
});

document.getElementById('btnExportJSON').addEventListener('click', () => {
  const payload = {
    app: 'FokusKu',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: state
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `FokusKu-Cadangan-${todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

document.getElementById('inputImportJSON').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      const importedState = parsed.data ? parsed.data : parsed;
      if (!Array.isArray(importedState.tasks)) throw new Error('Format tidak valid');
      state = {
        darkMode: !!importedState.darkMode,
        filter: importedState.filter || 'today',
        folders: importedState.folders || [],
        tasks: importedState.tasks || [],
        habits: importedState.habits || []
      };
      applyTheme();
      saveState();
      backupModal.classList.add('hidden');
      alert('✅ Data cadangan berhasil dipulihkan!');
    } catch (err) {
      alert('❌ File cadangan tidak valid atau rusak.');
    }
    e.target.value = '';
  };
  reader.readAsText(file);
});

// ==========================================
// 3. TEMA, SIDEBAR & NAVIGASI TAB
// ==========================================
function applyTheme() {
  const html = document.documentElement;
  if (state.darkMode) {
    html.classList.add('dark');
    document.getElementById('themeIcon').textContent = '☀️';
  } else {
    html.classList.remove('dark');
    document.getElementById('themeIcon').textContent = '🌙';
  }
}

document.getElementById('btnDarkMode').addEventListener('click', () => {
  state.darkMode = !state.darkMode;
  applyTheme();
  saveState();
});

const sidebar = document.getElementById('sidebar');
const overlay = document.getElementById('sidebarOverlay');
function toggleSidebar(open) {
  if (open) {
    sidebar.classList.remove('-translate-x-full');
    overlay.classList.remove('hidden');
  } else {
    sidebar.classList.add('-translate-x-full');
    overlay.classList.add('hidden');
  }
}
document.getElementById('btnToggleSidebar').addEventListener('click', () => toggleSidebar(true));
document.getElementById('btnCloseSidebar').addEventListener('click', () => toggleSidebar(false));
overlay.addEventListener('click', () => toggleSidebar(false));

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.view;
    document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden'));
    document.getElementById(`view-${target}`).classList.remove('hidden');

    document.querySelectorAll('.tab-btn').forEach(b => {
      b.classList.remove('text-brand-600', 'font-semibold');
      b.classList.add('text-slate-500', 'dark:text-slate-400');
    });
    btn.classList.add('text-brand-600', 'font-semibold');
    btn.classList.remove('text-slate-500', 'dark:text-slate-400');

    const titles = {
      tasks: 'Daftar Tugas',
      calendar: 'Kalender Jadwal',
      matrix: 'Matriks Eisenhower',
      pomodoro: 'Fokus Pomodoro',
      habits: 'Pelacak Kebiasaan'
    };
    document.getElementById('headerTitle').textContent = titles[target];
    if (target === 'calendar') renderCalendar();
  });
});

document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    state.filter = btn.dataset.filter;
    toggleSidebar(false);
    document.querySelector('.tab-btn[data-view="tasks"]').click();
    saveState();
  });
});

document.getElementById('btnAddFolder').addEventListener('click', () => {
  const name = prompt('Nama folder baru:');
  if (name && name.trim()) {
    state.folders.push({ id: 'f-' + Date.now(), name: name.trim(), color: '#6366f1' });
    saveState();
  }
});

// ==========================================
// 4. MANAJEMEN TUGAS & DETAIL
// ==========================================
document.getElementById('quickTaskDate').value = todayStr();
document.getElementById('quickAddForm').addEventListener('submit', e => {
  e.preventDefault();
  const title = document.getElementById('quickTaskInput').value.trim();
  if (!title) return;
  const date = document.getElementById('quickTaskDate').value;
  const time = document.getElementById('quickTaskTime').value;
  const priority = document.getElementById('quickTaskPriority').value;

  if (time && 'Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().then(updateNotifBadge);
  }

  state.tasks.unshift({
    id: 't-' + Date.now(),
    title,
    notes: '',
    date,
    time,
    reminded: false,
    priority,
    folderId: state.filter.startsWith('f-') ? state.filter : 'f-pribadi',
    completed: false
  });
  document.getElementById('quickTaskInput').value = '';
  document.getElementById('quickTaskTime').value = '';
  saveState();
});

window.toggleTask = function(id, e) {
  e.stopPropagation();
  const task = state.tasks.find(t => t.id === id);
  if (task) {
    task.completed = !task.completed;
    saveState();
  }
};

window.openDetail = function(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  activeTaskId = id;
  document.getElementById('detailTitle').value = task.title;
  document.getElementById('detailNotes').value = task.notes || '';
  document.getElementById('detailDate').value = task.date || '';
  document.getElementById('detailTime').value = task.time || '';
  document.getElementById('detailPriority').value = task.priority || 'none';
  document.getElementById('detailModal').classList.remove('hidden');
};

document.getElementById('btnCloseDetail').addEventListener('click', () => {
  document.getElementById('detailModal').classList.add('hidden');
});

document.getElementById('btnSaveDetail').addEventListener('click', () => {
  const task = state.tasks.find(t => t.id === activeTaskId);
  if (task) {
    const newDate = document.getElementById('detailDate').value;
    const newTime = document.getElementById('detailTime').value;
    if (newDate !== task.date || newTime !== task.time) {
      task.reminded = false;
    }
    task.title = document.getElementById('detailTitle').value.trim() || task.title;
    task.notes = document.getElementById('detailNotes').value;
    task.date = newDate;
    task.time = newTime;
    task.priority = document.getElementById('detailPriority').value;
    saveState();
  }
  document.getElementById('detailModal').classList.add('hidden');
});

document.getElementById('btnDeleteTask').addEventListener('click', () => {
  state.tasks = state.tasks.filter(t => t.id !== activeTaskId);
  document.getElementById('detailModal').classList.add('hidden');
  saveState();
});

// ==========================================
// 5. KALENDER BULANAN INTERAKTIF
// ==========================================
const bulanID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

document.getElementById('btnPrevMonth').addEventListener('click', () => {
  calCurrentDate.setMonth(calCurrentDate.getMonth() - 1);
  renderCalendar();
});

document.getElementById('btnNextMonth').addEventListener('click', () => {
  calCurrentDate.setMonth(calCurrentDate.getMonth() + 1);
  renderCalendar();
});

document.getElementById('btnAddOnCalDate').addEventListener('click', () => {
  document.getElementById('quickTaskDate').value = selectedCalDate;
  document.querySelector('.tab-btn[data-view="tasks"]').click();
  document.getElementById('quickTaskInput').focus();
});

window.selectCalDay = function(dateStr) {
  selectedCalDate = dateStr;
  renderCalendar();
};

function renderCalendar() {
  const year = calCurrentDate.getFullYear();
  const month = calCurrentDate.getMonth();
  document.getElementById('calMonthLabel').textContent = `${bulanID[month]} ${year}`;

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = todayStr();

  let cells = '';
  for (let i = 0; i < firstDay; i++) {
    cells += `<div class="p-2"></div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayTasks = state.tasks.filter(t => t.date === dateStr && !t.completed);
    const isSelected = dateStr === selectedCalDate;
    const isToday = dateStr === today;

    let cls = 'p-2 rounded-xl flex flex-col items-center justify-center cursor-pointer text-sm transition ';
    if (isSelected) cls += 'bg-brand-600 text-white font-bold shadow-sm ';
    else if (isToday) cls += 'bg-brand-50 dark:bg-brand-600/20 text-brand-600 font-bold ';
    else cls += 'hover:bg-slate-100 dark:hover:bg-slate-800 ';

    const dot = dayTasks.length > 0
      ? `<span class="w-1.5 h-1.5 rounded-full mt-0.5 ${isSelected ? 'bg-white' : 'bg-rose-500'}"></span>`
      : `<span class="w-1.5 h-1.5 mt-0.5"></span>`;

    cells += `<button onclick="selectCalDay('${dateStr}')" class="${cls}"><span>${d}</span>${dot}</button>`;
  }
  document.getElementById('calendarGrid').innerHTML = cells;

  // Render daftar tugas pada tanggal terpilih
  document.getElementById('selectedCalDateLabel').textContent = `Jadwal: ${selectedCalDate}`;
  const tasksOnDate = state.tasks.filter(t => t.date === selectedCalDate);
  const calList = document.getElementById('calendarTaskList');
  if (tasksOnDate.length === 0) {
    calList.innerHTML = `<div class="bg-white dark:bg-slate-900 p-4 rounded-2xl text-center text-xs text-slate-400 border border-slate-200 dark:border-slate-800">Tidak ada tugas terjadwal pada tanggal ini.</div>`;
  } else {
    calList.innerHTML = tasksOnDate.map(t => `
      <div onclick="openDetail('${t.id}')" class="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer">
        <div class="flex items-center gap-3 min-w-0">
          <button onclick="toggleTask('${t.id}', event)" class="w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${t.completed ? 'bg-brand-600 border-brand-600 text-white' : 'border-slate-400'}">
            ${t.completed ? '✓' : ''}
          </button>
          <span class="text-sm font-medium truncate ${t.completed ? 'line-through text-slate-400' : ''}">${t.title}</span>
        </div>
        ${t.time ? `<span class="text-xs font-semibold text-brand-600 shrink-0 ml-2">🔔 ${t.time}</span>` : ''}
      </div>
    `).join('');
  }
}

// ==========================================
// 6. HABITS & POMODORO
// ==========================================
document.getElementById('habitForm').addEventListener('submit', e => {
  e.preventDefault();
  const title = document.getElementById('habitInput').value.trim();
  if (!title) return;
  state.habits.push({ id: 'h-' + Date.now(), title, streak: 0, doneToday: false });
  document.getElementById('habitInput').value = '';
  saveState();
});

window.toggleHabit = function(id) {
  const h = state.habits.find(item => item.id === id);
  if (h) {
    h.doneToday = !h.doneToday;
    h.streak = h.doneToday ? h.streak + 1 : Math.max(0, h.streak - 1);
    saveState();
  }
};

let pomoSeconds = 25 * 60;
let pomoInterval = null;

function updatePomoUI() {
  const m = String(Math.floor(pomoSeconds / 60)).padStart(2, '0');
  const s = String(pomoSeconds % 60).padStart(2, '0');
  document.getElementById('pomoDisplay').textContent = `${m}:${s}`;
}

document.querySelectorAll('.pomo-mode').forEach(btn => {
  btn.addEventListener('click', () => {
    clearInterval(pomoInterval);
    pomoInterval = null;
    document.getElementById('btnPomoStart').textContent = 'Mulai';
    pomoSeconds = parseInt(btn.dataset.pomo, 10) * 60;
    updatePomoUI();
    document.querySelectorAll('.pomo-mode').forEach(b => {
      b.classList.remove('bg-brand-600', 'text-white');
      b.classList.add('bg-slate-100', 'dark:bg-slate-800', 'text-slate-600', 'dark:text-slate-300');
    });
    btn.classList.add('bg-brand-600', 'text-white');
    btn.classList.remove('bg-slate-100', 'dark:bg-slate-800');
  });
});

document.getElementById('btnPomoStart').addEventListener('click', () => {
  if (pomoInterval) {
    clearInterval(pomoInterval);
    pomoInterval = null;
    document.getElementById('btnPomoStart').textContent = 'Lanjut';
    document.getElementById('pomoStatus').textContent = 'Dijeda';
  } else {
    document.getElementById('btnPomoStart').textContent = 'Jeda';
    document.getElementById('pomoStatus').textContent = 'Sedang fokus...';
    pomoInterval = setInterval(() => {
      if (pomoSeconds > 0) {
        pomoSeconds--;
        updatePomoUI();
      } else {
        clearInterval(pomoInterval);
        pomoInterval = null;
        playChime();
        alert('Sesi Pomodoro selesai! Waktunya istirahat sejenak.');
      }
    }, 1000);
  }
});

document.getElementById('btnPomoReset').addEventListener('click', () => {
  clearInterval(pomoInterval);
  pomoInterval = null;
  pomoSeconds = 25 * 60;
  updatePomoUI();
  document.getElementById('btnPomoStart').textContent = 'Mulai';
  document.getElementById('pomoStatus').textContent = 'Siap untuk fokus';
});

let audioCtx = null;
let noiseNode = null;
document.getElementById('btnSoundRain').addEventListener('click', () => {
  if (noiseNode) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const bufferSize = 2 * audioCtx.sampleRate;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) output[i] = Math.random() * 2 - 1;
  noiseNode = audioCtx.createBufferSource();
  noiseNode.buffer = noiseBuffer;
  noiseNode.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 450;

  const gainNode = audioCtx.createGain();
  gainNode.gain.value = 0.08;

  noiseNode.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  noiseNode.start(0);
});

document.getElementById('btnSoundStop').addEventListener('click', () => {
  if (noiseNode) {
    noiseNode.stop();
    noiseNode.disconnect();
    noiseNode = null;
  }
});

// ==========================================
// 7. RENDER SEMUA TAMPILAN
// ==========================================
function renderAll() {
  const today = todayStr();
  const activeTasks = state.tasks.filter(t => !t.completed);
  const completedTasks = state.tasks.filter(t => t.completed);

  document.getElementById('count-today').textContent = activeTasks.filter(t => t.date === today || !t.date).length;
  document.getElementById('count-upcoming').textContent = activeTasks.filter(t => t.date >= today).length;
  document.getElementById('count-inbox').textContent = activeTasks.length;
  document.getElementById('count-completed').textContent = completedTasks.length;

  const folderList = document.getElementById('folderList');
  folderList.innerHTML = state.folders.map(f => `
    <button onclick="selectFolder('${f.id}')" class="w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm ${state.filter === f.id ? 'bg-brand-50 text-brand-700 dark:bg-brand-600/20 dark:text-brand-100 font-semibold' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}">
      <span class="flex items-center gap-2"><span class="w-2.5 h-2.5 rounded-full" style="background:${f.color}"></span>${f.name}</span>
      <span class="text-xs text-slate-400">${activeTasks.filter(t => t.folderId === f.id).length}</span>
    </button>
  `).join('');

  let filtered = state.tasks;
  if (state.filter === 'today') filtered = activeTasks.filter(t => t.date === today || !t.date);
  else if (state.filter === 'upcoming') filtered = activeTasks.filter(t => t.date >= today);
  else if (state.filter === 'inbox') filtered = activeTasks;
  else if (state.filter === 'completed') filtered = completedTasks;
  else if (state.filter.startsWith('f-')) filtered = activeTasks.filter(t => t.folderId === state.filter);

  const priorityColors = {
    high: 'border-rose-500 text-rose-500',
    medium: 'border-amber-500 text-amber-500',
    low: 'border-blue-500 text-blue-500',
    none: 'border-slate-300 dark:border-slate-600 text-slate-400'
  };

  const container = document.getElementById('taskListContainer');
  if (filtered.length === 0) {
    container.innerHTML = `<div class="text-center py-12 text-slate-400 text-sm">Tidak ada tugas di daftar ini. 🎉</div>`;
  } else {
    container.innerHTML = filtered.map(t => `
      <div onclick="openDetail('${t.id}')" class="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex items-center gap-3 shadow-sm active:scale-[0.99] transition cursor-pointer">
        <button onclick="toggleTask('${t.id}', event)" class="w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${t.completed ? 'bg-brand-600 border-brand-600 text-white' : priorityColors[t.priority || 'none']}">
          ${t.completed ? '✓' : ''}
        </button>
        <div class="flex-1 min-w-0">
          <p class="text-sm font-medium truncate ${t.completed ? 'line-through text-slate-400' : ''}">${t.title}</p>
          <div class="flex items-center gap-2 mt-0.5 text-xs text-slate-400">
            ${t.date ? `<span>📅 ${t.date}</span>` : ''}
            ${t.time ? `<span class="text-brand-600 dark:text-brand-400 font-medium">🔔 ${t.time}</span>` : ''}
          </div>
        </div>
      </div>
    `).join('');
  }

  const renderMatrixCard = (items) => items.length
    ? items.map(t => `<div onclick="openDetail('${t.id}')" class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 truncate cursor-pointer">${t.title}</div>`).join('')
    : `<p class="text-xs text-slate-400">Kosong</p>`;

  document.getElementById('matrix-q1').innerHTML = renderMatrixCard(activeTasks.filter(t => t.priority === 'high'));
  document.getElementById('matrix-q2').innerHTML = renderMatrixCard(activeTasks.filter(t => t.priority === 'medium'));
  document.getElementById('matrix-q3').innerHTML = renderMatrixCard(activeTasks.filter(t => t.priority === 'low'));
  document.getElementById('matrix-q4').innerHTML = renderMatrixCard(activeTasks.filter(t => t.priority === 'none' || !t.priority));

  document.getElementById('habitList').innerHTML = state.habits.map(h => `
    <div onclick="toggleHabit('${h.id}')" class="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer">
      <div class="flex items-center gap-3">
        <div class="w-7 h-7 rounded-xl flex items-center justify-center font-bold ${h.doneToday ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}">✓</div>
        <div>
          <p class="font-semibold text-sm">${h.title}</p>
          <p class="text-xs text-amber-500 font-medium">🔥 Streak: ${h.streak} hari</p>
        </div>
      </div>
      <span class="text-xs px-3 py-1 rounded-full ${h.doneToday ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">
        ${h.doneToday ? 'Selesai' : 'Tandai'}
      </span>
    </div>
  `).join('');

  renderCalendar();
}

window.selectFolder = function(id) {
  state.filter = id;
  toggleSidebar(false);
  document.querySelector('.tab-btn[data-view="tasks"]').click();
  saveState();
};

applyTheme();
renderAll();
