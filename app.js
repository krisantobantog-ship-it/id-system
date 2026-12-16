const SUPABASE_URL = 'https://supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_DGeExn4wv2Qk_H5uoCflQw_nxfhqr3h';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
let schoolConfig = null;
let selectedDeptId = null;
let selectedProgId = null;
let allSectionsCache = new Array();
let currentProdStudents = new Array();

setInterval(function () {
  document.getElementById('clockDisplay').textContent = new Date().toLocaleTimeString();
}, 1000);

function notify(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(function () { t.classList.add('hidden'); }, 3000);
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-section').forEach(function (el) { el.classList.add('hidden'); });
  document.querySelectorAll('.tab-btn').forEach(function (btn) {
    btn.classList.remove('bg-blue-600', 'text-white');
    btn.classList.add('bg-gray-200', 'text-gray-700');
  });
  document.getElementById('tab-' + tabName).classList.remove('hidden');
  const activeBtn = document.getElementById('nav-' + tabName);
  activeBtn.classList.remove('bg-gray-200', 'text-gray-700');
  activeBtn.classList.add('bg-blue-600', 'text-white');
  if (tabName === 'students' || tabName === 'completion' || tabName === 'verification' || tabName === 'production') {
    populateAllSectionDropdowns();
  }
}

async function initApp() {
  await loadSystemSettings();
  await loadDepartments();
  await populateAllSectionDropdowns();
}

async function loadSystemSettings() {
  const res = await db.from('schools').select('*').limit(1).single();
  if (res.data) {
    schoolConfig = res.data;
    document.getElementById('headerSchoolName').textContent = schoolConfig.school_name;
    document.getElementById('cfgSchoolName').value = schoolConfig.school_name;
    document.getElementById('cfgPartnerName').value = schoolConfig.partner_name || '';
    document.getElementById('cfgDigits').value = schoolConfig.digit_length;
    document.getElementById('cfgStudentNo').value = schoolConfig.current_student_no;
    document.getElementById('cfgTeacherNo').value = schoolConfig.current_teacher_no;
  }
}

async function saveSystemSettings() {
  await db.from('schools').update({
    school_name: document.getElementById('cfgSchoolName').value.toUpperCase(),
    partner_name: document.getElementById('cfgPartnerName').value.toUpperCase(),
    digit_length: parseInt(document.getElementById('cfgDigits').value) || 6,
    current_student_no: parseInt(document.getElementById('cfgStudentNo').value) || 1,
    current_teacher_no: parseInt(document.getElementById('cfgTeacherNo').value) || 1
  }).eq('id', schoolConfig.id);
  await loadSystemSettings();
  notify('Settings saved!');
}

async function loadDepartments() {
  const res = await db.from('departments').select('*').order('name');
  const list = document.getElementById('deptList');
  list.innerHTML = '';
  (res.data || new Array()).forEach(function (d) {
    const li = document.createElement('li');
    li.className = 'p-2 flex justify-between items-center cursor-pointer hover:bg-blue-50 ' + (selectedDeptId === d.id ? 'bg-blue-100 font-bold' : '');
    const span = document.createElement('span');
    span.textContent = d.name;
    span.onclick = function () { selectDepartment(d.id, d.name); };
    const btn = document.createElement('button');
    btn.textContent = 'x';
    btn.className = 'text-red-500 font-bold px-1';
    btn.onclick = function () { deleteRecord('departments', d.id, loadDepartments); };
    li.appendChild(span);
    li.appendChild(btn);
    list.appendChild(li);
  });
}

async function addDepartment() {
  const name = document.getElementById('newDeptName').value.trim().toUpperCase();
  if (!name) return;
  await db.from('departments').insert({ school_id: schoolConfig.id, name: name });
  document.getElementById('newDeptName').value = '';
  loadDepartments();
}

function selectDepartment(id, name) {
  selectedDeptId = id;
  selectedProgId = null;
  document.getElementById('selectedDeptLabel').textContent = 'Department: ' + name;
  document.getElementById('secList').innerHTML = '';
  loadDepartments();
  loadPrograms();
}

async function loadPrograms() {
  if (!selectedDeptId) return;
  const res = await db.from('programs').select('*').eq('department_id', selectedDeptId).order('name');
  const list = document.getElementById('progList');
  list.innerHTML = '';
  (res.data || new Array()).forEach(function (p) {
    const li = document.createElement('li');
    li.className = 'p-2 flex justify-between items-center cursor-pointer hover:bg-blue-50 ' + (selectedProgId === p.id ? 'bg-blue-100 font-bold' : '');
    const span = document.createElement('span');
    span.textContent = p.name;
    span.onclick = function () { selectProgram(p.id, p.name); };
    const btn = document.createElement('button');
    btn.textContent = 'x';
    btn.className = 'text-red-500 font-bold px-1';
    btn.onclick = function () { deleteRecord('programs', p.id, loadPrograms); };
    li.appendChild(span);
    li.appendChild(btn);
    list.appendChild(li);
  });
}

async function addProgram() {
  if (!selectedDeptId) return notify('Select a Department first');
  const name = document.getElementById('newProgName').value.trim().toUpperCase();
  if (!name) return;
  await db.from('programs').insert({ department_id: selectedDeptId, name: name });
  document.getElementById('newProgName').value = '';
  loadPrograms();
}

function selectProgram(id, name) {
  selectedProgId = id;
  document.getElementById('selectedProgLabel').textContent = 'Program: ' + name;
  loadPrograms();
  loadSections();
}

async function loadSections() {
  if (!selectedProgId) return;
  const res = await db.from('sections').select('*').eq('program_id', selectedProgId).order('name');
  const list = document.getElementById('secList');
  list.innerHTML = '';
  const statuses = new Array('PENDING', 'PRINTED', 'VERIFIED', 'PRODUCED', 'RELEASED');
  (res.data || new Array()).forEach(function (s) {
    const li = document.createElement('li');
    li.className = 'p-2 flex justify-between items-center';
    const span = document.createElement('span');
    span.className = 'font-semibold';
    span.textContent = s.name;
    const wrap = document.createElement('div');
    wrap.className = 'flex items-center gap-1';
    const sel = document.createElement('select');
    sel.className = 'text-xs rounded px-1 py-0.5 status-' + s.status;
    statuses.forEach(function (st) {
      const opt = document.createElement('option');
      opt.value = st;
      opt.textContent = st;
      if (s.status === st) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.onchange = function () { updateSectionStatus(s.id, sel.value); };
    const btn = document.createElement('button');
    btn.textContent = 'x';
    btn.className = 'text-red-500 font-bold px-1';
    btn.onclick = function () { deleteRecord('sections', s.id, loadSections); };
    wrap.appendChild(sel);
    wrap.appendChild(btn);
    li.appendChild(span);
    li.appendChild(wrap);
    list.appendChild(li);
  });
}

async function addSection() {
  if (!selectedProgId) return notify('Select a Program first');
  const name = document.getElementById('newSecName').value.trim().toUpperCase();
  if (!name) return;
  await db.from('sections').insert({ program_id: selectedProgId, name: name });
  document.getElementById('newSecName').value = '';
  loadSections();
  populateAllSectionDropdowns();
}

async function updateSectionStatus(secId, status) {
  await db.from('sections').update({ status: status }).eq('id', secId);
  loadSections();
  populateAllSectionDropdowns();
  notify('Status: ' + status);
}

async function deleteRecord(table, id, reloadFn) {
  if (!confirm('Delete record?')) return;
  await db.from(table).delete().eq('id', id);
  reloadFn();
}

async function populateAllSectionDropdowns() {
  const res = await db.from('sections').select('id, name, status, programs(name, departments(name))');
  allSectionsCache = res.data || new Array();

  new Array('studentSectionSelect', 'completionSectionSelect', 'verifySectionSelect').forEach(function (id) {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = el.value;
    el.innerHTML = '';
    const defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = '-- Select Section --';
    el.appendChild(defOpt);
    allSectionsCache.forEach(function (s) {
      const opt = document.createElement('option');
      opt.value = s.id;
      const dName = (s.programs && s.programs.departments) ? s.programs.departments.name : '';
      const pName = s.programs ? s.programs.name : '';
      opt.textContent = dName + ' > ' + pName + ' > ' + s.name + ' (' + s.status + ')';
      el.appendChild(opt);
    });
    el.value = prev;
  });

  const prodEl = document.getElementById('prodSectionSelect');
  if (prodEl) {
    const prevProd = prodEl.value;
    prodEl.innerHTML = '';
    const defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = '-- Select Verified Section --';
    prodEl.appendChild(defOpt);
    allSectionsCache.forEach(function (s) {
      if (s.status === 'VERIFIED' || s.status === 'PRODUCED') {
        const opt = document.createElement('option');
        opt.value = s.id;
        const pName = s.programs ? s.programs.name : '';
        opt.textContent = pName + ' - ' + s.name;
        prodEl.appendChild(opt);
      }
    });
    prodEl.value = prevProd;
  }
}

async function loadStudents() {
  const secId = document.getElementById('studentSectionSelect').value;
  const tbody = document.getElementById('studentsTableBody');
  tbody.innerHTML = '';
  if (!secId) return;
  const res = await db.from('students').select('*').eq('section_id', secId).order('last_name');
  (res.data || new Array()).forEach(function (st) {
    const tr = document.createElement('tr');
