/* =====================================================================
 * 高校教学管理系统 - 前端（原生 JS SPA，数据全部来自后端 REST API）
 * ===================================================================== */
const state = {
  token: localStorage.getItem('tms_token') || '',
  user: JSON.parse(localStorage.getItem('tms_user') || 'null'),
  view: 'dashboard',
  stuKw: '', stuPage: 1,
  selKw: '',
  scoreCourse: null,
  enrollCourse: 'all',
};

/* ---------------- 基础工具 ---------------- */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2000);
}
const levelOf = (s) => s == null ? '—' : s >= 90 ? '优秀' : s >= 80 ? '良好' : s >= 70 ? '中等' : s >= 60 ? '及格' : '不及格';
const fmt = (t) => String(t || '').replace('T', ' ').slice(0, 16);

async function api(path, opts = {}) {
  const headers = { ...(opts.body ? { 'content-type': 'application/json' } : {}) };
  if (state.token) headers.authorization = 'Bearer ' + state.token;
  const res = await fetch('/api' + path, { ...opts, headers });
  let body = {};
  try { body = await res.json(); } catch (e) {}
  if (res.status === 401) { logout(true); throw new Error(body.message || '登录已失效'); }
  if (!res.ok || (body.code && body.code !== 0)) throw new Error(body.message || '请求失败');
  return body.data;
}

function logout(silent) {
  state.token = ''; state.user = null;
  localStorage.removeItem('tms_token'); localStorage.removeItem('tms_user');
  if (!silent) toast('已退出登录');
  render();
}

/* ---------------- 图标与菜单 ---------------- */
const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 11a3 3 0 1 0 0-6"/><path d="M17 14c2.2.6 4 2.6 4 6"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5V5.5"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="4.5" width="17" height="16" rx="3"/><path d="M8 12.5l3 3 5-6"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20V9"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M21 20H3"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>',
};
const MENUS = {
  admin: [['dashboard', '工作台', 'home'], ['students', '学生管理', 'users'], ['teachers', '教师管理', 'users'],
    ['courses', '课程管理', 'book'], ['enroll', '选课情况', 'chart'], ['scores', '成绩管理', 'check'],
    ['notices', '通知公告', 'bell']],
  teacher: [['dashboard', '工作台', 'home'], ['mycourses', '我的课程', 'book'],
    ['scores', '成绩录入', 'check'], ['notices', '通知公告', 'bell']],
  student: [['dashboard', '工作台', 'home'], ['select', '在线选课', 'grid'],
    ['schedule', '我的课表', 'clock'], ['scores', '我的成绩', 'chart'], ['notices', '通知公告', 'bell']],
};
const ROLE_NAME = { admin: '管理员', teacher: '教师', student: '学生' };

/* ---------------- 登录页 ---------------- */
function renderLogin() {
  document.body.innerHTML = `
  <div class="login-wrap">
    <div class="login-card">
      <div class="login-brand">
        <div class="logo">◈</div>
        <h1>高校教学管理系统</h1>
        <p>Administration System of Teaching</p>
      </div>
      <div class="field"><label>用户名</label><input id="u" placeholder="请输入用户名" autocomplete="off"></div>
      <div class="field"><label>密码</label><input id="p" type="password" placeholder="请输入密码" autocomplete="off"></div>
      <div class="login-err" id="err"></div>
      <button class="btn primary block" id="loginBtn">登 录</button>
      <div class="demo-tip">
        <p>演示账号（密码均为 123456）</p>
        <div class="demo-accounts">
          <button data-u="admin">管理员 admin</button>
          <button data-u="T1001">教师 T1001</button>
          <button data-u="20231001">学生 20231001</button>
        </div>
      </div>
    </div>
  </div>
  <div class="toast" id="toast"></div>`;

  const submit = async () => {
    const username = $('#u').value.trim(), password = $('#p').value;
    if (!username || !password) { $('#err').textContent = '用户名和密码不能为空'; return; }
    $('#loginBtn').disabled = true; $('#err').textContent = '';
    try {
      const data = await api('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
      state.token = data.token; state.user = data.user;
      localStorage.setItem('tms_token', data.token);
      localStorage.setItem('tms_user', JSON.stringify(data.user));
      location.hash = '#/dashboard';
      render();
    } catch (e) {
      $('#err').textContent = e.message;
    } finally { $('#loginBtn').disabled = false; }
  };
  $('#loginBtn').onclick = submit;
  $('#p').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  $('#u').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  document.querySelectorAll('.demo-accounts button').forEach((b) => {
    b.onclick = () => { $('#u').value = b.dataset.u; $('#p').value = '123456'; $('#err').textContent = ''; };
  });
}

/* ---------------- 应用外壳 ---------------- */
function render() {
  if (!state.token || !state.user) return renderLogin();
  const view = (location.hash.replace('#/', '') || 'dashboard');
  state.view = view;
  const menus = MENUS[state.user.role] || [];
  document.body.innerHTML = `
  <header class="top">
    <div class="left">
      <button class="menu-btn" id="menuBtn">≡</button>
      <span class="logo">◈</span><span>高校教学管理系统</span>
    </div>
    <div class="right">
      <div class="who">
        <span class="avatar">${esc(state.user.name.slice(0, 1))}</span>
        <span>${esc(state.user.name)}</span>
        <span class="role">${ROLE_NAME[state.user.role]}</span>
      </div>
      <button class="logout" id="logoutBtn">退出登录</button>
    </div>
  </header>
  <div class="layout">
    <nav class="side">
      ${menus.map(([k, t, ic]) => `<a class="${k === view ? 'on' : ''}" href="#/${k}">${ICONS[ic]}<span>${t}</span></a>`).join('')}
    </nav>
    <main class="content" id="view"><div class="empty">加载中…</div></main>
  </div>
  <div class="toast" id="toast"></div>`;

  $('#logoutBtn').onclick = () => logout();
  $('#menuBtn').onclick = () => $('nav.side').classList.toggle('open');
  document.querySelectorAll('nav.side a').forEach((a) => {
    a.onclick = () => { $('nav.side').classList.remove('open'); };
  });
  loadView();
}
window.addEventListener('hashchange', () => { if (state.token) render(); });

async function loadView() {
  const v = $('#view');
  if (!v) return;
  const fn = VIEWS[state.view] || VIEWS.dashboard;
  try {
    const html = await fn();
    if (typeof html === 'string') v.innerHTML = html;
    else if (html && html.nodeType) v.innerHTML = '', v.appendChild(html);
  } catch (e) {
    v.innerHTML = `<div class="empty">加载失败：${esc(e.message)}</div>`;
  }
}
function go(view) { location.hash = '#/' + view; if (state.view === view) render(); else state.view = view; }

const VIEWS = {};

/* ==================== 工作台 ==================== */
VIEWS.dashboard = async () => {
  const [o, notices] = await Promise.all([api('/overview'), api('/notices')]);
  const noticeHtml = notices.slice(0, 3).map((n) => `<div class="notice-item"><div class="dot"></div>
      <div><div class="t">${esc(n.title)}</div><div class="d">${fmt(n.created_at)}</div></div></div>`).join('');
  const banner = (title, desc) => `<div class="banner"><div><h2>${title}</h2><p>${desc}</p></div>
      <div class="pill">2026-2027学年 第一学期</div></div>`;
  const stat = (k, v, u) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}<small>${u || ''}</small></div></div>`;

  if (state.user.role === 'admin') {
    const top = o.top.map((c) => `<div class="item"><div class="t"><span>${esc(c.course_name)}</span>
        <span>${c.selected}/${c.capacity}</span></div>
        <div class="bar"><i style="width:${Math.min(100, (c.selected / c.capacity) * 100).toFixed(0)}%"></i></div></div>`).join('');
    return `${banner(`你好，${esc(state.user.name)}`, `本学期 ${o.courses} 门课程开放选课，累计 ${o.enrollments} 人次选课，${o.pending} 条成绩待审核。`)}
      <div class="cards">${stat('学生总数', o.students, '人')}${stat('教师总数', o.teachers, '人')}
      ${stat('课程数', o.courses, '门')}${stat('待审核成绩', o.pending, '条')}</div>
      <div class="grid2">
        <div class="panel"><h3><span>课程选课率</span><span class="tip">已选人数 / 容量</span></h3>
          <div class="progress">${top}</div></div>
        <div class="panel"><h3><span>最新公告</span><span class="tip">共 ${notices.length} 条</span></h3>${noticeHtml}</div>
      </div>`;
  }
  if (state.user.role === 'teacher') {
    const rows = o.list.map((c) => `<tr><td>${esc(c.course_name)}</td><td>${c.credit}</td>
      <td>${esc(c.course_time)}</td><td>${c.selected}/${c.capacity}</td></tr>`).join('');
    return `${banner(`你好，${esc(state.user.name)}老师`, `本学期主讲 ${o.courses} 门课程，共 ${o.enrollments} 人次选课，${o.todo} 条成绩尚未录入。`)}
      <div class="cards">${stat('我的课程', o.courses, '门')}${stat('选课人次', o.enrollments, '人次')}
      ${stat('待录入成绩', o.todo, '条')}${stat('已录入成绩', o.submitted, '条')}</div>
      <div class="grid2">
        <div class="panel"><h3>我的课程</h3><div class="tb-wrap"><table class="tb">
          <thead><tr><th>课程</th><th>学分</th><th>时间</th><th>已选/容量</th></tr></thead><tbody>${rows}</tbody></table></div></div>
        <div class="panel"><h3>最新公告</h3>${noticeHtml}</div>
      </div>`;
  }
  const mine = await api('/scores');
  const list = mine.map((r) => `<tr><td>${esc(r.course_name)}</td><td>${esc(r.teacher_name)}</td>
      <td>${esc(r.course_time)}</td><td>${r.credit}</td></tr>`).join('');
  return `${banner(`你好，${esc(state.user.name)}`, `本学期已选 ${o.count} 门课程，${o.published} 门成绩已公布，平均绩点 ${o.gpa || '—'}。`)}
    <div class="cards">${stat('已选课程', o.count, '门')}${stat('已获学分', o.credits, '学分')}
    ${stat('平均绩点', o.gpa || '—', '')}${stat('可选上限', o.max, '门')}</div>
    <div class="grid2">
      <div class="panel"><h3><span>我的课表</span><a class="btn sm" href="#/select">去选课</a></h3>
        ${mine.length ? `<div class="tb-wrap"><table class="tb"><thead><tr><th>课程</th><th>任课教师</th><th>上课时间</th><th>学分</th></tr></thead><tbody>${list}</tbody></table></div>` : '<div class="empty">还没有选课</div>'}</div>
      <div class="panel"><h3>最新公告</h3>${noticeHtml}</div>
    </div>`;
};

/* ==================== 学生管理 ==================== */
VIEWS.students = async () => {
  const data = await api(`/students?keyword=${encodeURIComponent(state.stuKw)}&page=${state.stuPage}&pageSize=8`);
  const total = Math.max(1, Math.ceil(data.total / data.pageSize));
  if (state.stuPage > total) state.stuPage = total;
  const rows = data.list.map((s) => `<tr>
      <td>${esc(s.stu_no)}</td><td>${esc(s.name)}</td><td>${esc(s.gender)}</td>
      <td>${esc(s.class_name)}</td><td>${esc(s.major)}</td><td>${esc(s.phone)}</td>
      <td><span class="tag ${s.status ? 'g' : 'r'}">${s.status ? '正常' : '冻结'}</span></td>
      <td><div class="op"><button class="btn sm" onclick="studentForm(${s.id})">编辑</button>
        <button class="btn sm danger" onclick="delStudent(${s.id})">删除</button></div></td></tr>`).join('');
  return `
  <div class="page-head"><div><h2>学生管理</h2><p>维护学生学籍信息，与选课、成绩数据联动</p></div>
    <button class="btn primary" id="addStu">+ 新增学生</button></div>
  <div class="toolbar">
    <input type="text" id="kw" placeholder="按学号、姓名或班级搜索" value="${esc(state.stuKw)}">
    <button class="btn" id="btnSearch">查询</button>
    <button class="btn" id="btnReset">重置</button>
    <div class="spacer"></div><span class="muted">共 ${data.total} 条</span>
  </div>
  <div class="tb-wrap"><table class="tb">
    <thead><tr><th>学号</th><th>姓名</th><th>性别</th><th>班级</th><th>专业</th><th>手机号</th><th>状态</th><th>操作</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8"><div class="empty">没有匹配的学生</div></td></tr>'}</tbody>
  </table>
  <div class="pager"><span>第 ${data.page} / ${total} 页</span>
    <button data-p="${data.page - 1}">上一页</button>
    ${Array.from({ length: total }, (_, i) => `<button data-p="${i + 1}" class="${i + 1 === data.page ? 'on' : ''}">${i + 1}</button>`).join('')}
    <button data-p="${data.page + 1}">下一页</button>
  </div></div>`;
};
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-p]');
  if (t) { state.stuPage = Math.max(1, Number(t.dataset.p)); loadView(); }
});
document.addEventListener('click', (e) => {
  if (e.target.id === 'addStu') studentForm();
  if (e.target.id === 'btnSearch') { state.stuKw = $('#kw').value.trim(); state.stuPage = 1; loadView(); }
  if (e.target.id === 'btnReset') { state.stuKw = ''; state.stuPage = 1; loadView(); }
  if (e.target.id === 'selSearch') { state.selKw = $('#skw').value.trim(); loadView(); }
  if (e.target.id === 'selReset') { state.selKw = ''; loadView(); }
});

async function studentForm(id) {
  let s = { stu_no: '', name: '', gender: '男', class_name: '', major: '', phone: '', status: 1 };
  if (id) {
    const data = await api('/students?page=1&pageSize=50');
    s = data.list.find((x) => x.id === id) || s;
  }
  modal(id ? '编辑学生信息' : '新增学生', [
    ['学号', 'stu_no', s.stu_no], ['姓名', 'name', s.name],
    ['性别', 'gender', s.gender, ['男', '女']],
    ['班级', 'class_name', s.class_name], ['专业', 'major', s.major], ['手机号', 'phone', s.phone],
    ['状态', 'status', s.status ? '正常' : '冻结', ['正常', '冻结']],
  ], async (vals) => {
    const payload = { ...vals, status: vals.status === '冻结' ? 0 : 1 };
    if (id) await api(`/students/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await api('/students', { method: 'POST', body: JSON.stringify(payload) });
    toast(id ? '已保存' : '新增成功');
    loadView();
  });
}
function delStudent(id) {
  confirmBox('确定删除该学生吗？删除后不可恢复。', async () => {
    try { await api(`/students/${id}`, { method: 'DELETE' }); toast('已删除'); loadView(); }
    catch (e) { toast(e.message); }
  });
}

/* ==================== 教师管理 ==================== */
VIEWS.teachers = async () => {
  const list = await api('/teachers');
  return `
  <div class="page-head"><div><h2>教师管理</h2><p>维护教师信息与授课归属</p></div>
    <button class="btn primary" id="addTea">+ 新增教师</button></div>
  <div class="tb-wrap"><table class="tb">
    <thead><tr><th>工号</th><th>姓名</th><th>职称</th><th>所属学院</th><th>联系电话</th><th>授课门数</th><th>操作</th></tr></thead>
    <tbody>${list.map((t) => `<tr><td>${esc(t.tea_no)}</td><td>${esc(t.name)}</td><td>${esc(t.title)}</td>
      <td>${esc(t.college)}</td><td>${esc(t.phone)}</td><td>${t.course_count}</td>
      <td><div class="op"><button class="btn sm" onclick="teacherForm(${t.id})">编辑</button>
      <button class="btn sm danger" onclick="delTeacher(${t.id})">删除</button></div></td></tr>`).join('')}</tbody>
  </table></div>`;
};
document.addEventListener('click', (e) => { if (e.target.id === 'addTea') teacherForm(); });

async function teacherForm(id) {
  const list = await api('/teachers');
  const t = list.find((x) => x.id === id) || { tea_no: '', name: '', title: '讲师', college: '信息工程学院', phone: '' };
  modal(id ? '编辑教师信息' : '新增教师', [
    ['工号', 'tea_no', t.tea_no], ['姓名', 'name', t.name],
    ['职称', 'title', t.title, ['教授', '副教授', '讲师', '助教']],
    ['学院', 'college', t.college], ['电话', 'phone', t.phone],
  ], async (vals) => {
    if (id) await api(`/teachers/${id}`, { method: 'PUT', body: JSON.stringify(vals) });
    else await api('/teachers', { method: 'POST', body: JSON.stringify(vals) });
    toast('已保存'); loadView();
  });
}
function delTeacher(id) {
  confirmBox('确定删除该教师吗？', async () => {
    try { await api(`/teachers/${id}`, { method: 'DELETE' }); toast('已删除'); loadView(); }
    catch (e) { toast(e.message); }
  });
}

/* ==================== 课程管理 ==================== */
VIEWS.courses = async () => {
  const [list, teachers] = await Promise.all([api('/courses'), api('/teachers')]);
  return `
  <div class="page-head"><div><h2>课程管理</h2><p>维护课程信息、容量与开课状态</p></div>
    <button class="btn primary" id="addCourse">+ 新增课程</button></div>
  <div class="tb-wrap"><table class="tb">
    <thead><tr><th>课程号</th><th>课程名称</th><th>学分</th><th>学时</th><th>任课教师</th>
      <th>容量</th><th>已选</th><th>选课率</th><th>状态</th><th>操作</th></tr></thead>
    <tbody>${list.map((c) => `<tr>
      <td>${esc(c.course_no)}</td><td>${esc(c.course_name)}</td><td>${c.credit}</td><td>${c.hours}</td>
      <td>${esc(c.teacher_name || '—')}</td><td>${c.capacity}</td><td>${c.selected}</td>
      <td>${c.capacity ? ((c.selected / c.capacity) * 100).toFixed(0) : 0}%</td>
      <td><span class="tag ${c.status === 1 ? 'b' : 'g'}">${c.status === 1 ? '选课中' : c.status === 2 ? '已结束' : '未发布'}</span></td>
      <td><div class="op"><button class="btn sm" onclick="courseForm(${c.id})">编辑</button>
      <button class="btn sm danger" onclick="delCourse(${c.id})">删除</button></div></td></tr>`).join('')}</tbody>
  </table></div>`;
};
document.addEventListener('click', (e) => { if (e.target.id === 'addCourse') courseForm(); });

async function courseForm(id) {
  const [list, teachers] = await Promise.all([api('/courses'), api('/teachers')]);
  const c = list.find((x) => x.id === id) ||
    { course_no: '', course_name: '', credit: 3, hours: 48, teacher_id: teachers[0]?.id, capacity: 60, course_time: '', status: 1 };
  modal(id ? '编辑课程' : '新增课程', [
    ['课程号', 'course_no', c.course_no], ['课程名称', 'course_name', c.course_name],
    ['学分', 'credit', c.credit], ['学时', 'hours', c.hours],
    ['任课教师', 'teacher_id', String(c.teacher_id), teachers.map((t) => [String(t.id), t.name])],
    ['容量', 'capacity', c.capacity], ['上课时间', 'course_time', c.course_time],
    ['状态', 'status', String(c.status), [['1', '选课中'], ['2', '已结束'], ['0', '未发布']]],
  ], async (vals) => {
    const payload = { ...vals, credit: Number(vals.credit), hours: Number(vals.hours),
      teacher_id: Number(vals.teacher_id), capacity: Number(vals.capacity), status: Number(vals.status) };
    if (id) await api(`/courses/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await api('/courses', { method: 'POST', body: JSON.stringify(payload) });
    toast('已保存'); loadView();
  });
}
function delCourse(id) {
  confirmBox('确定删除该课程吗？', async () => {
    try { await api(`/courses/${id}`, { method: 'DELETE' }); toast('已删除'); loadView(); }
    catch (e) { toast(e.message); }
  });
}

/* ==================== 选课情况（管理员） ==================== */
VIEWS.enroll = async () => {
  const [courses, rows] = await Promise.all([
    api('/courses'),
    api('/enrollments' + (state.enrollCourse === 'all' ? '' : `?courseId=${state.enrollCourse}`)),
  ]);
  return `
  <div class="page-head"><div><h2>选课情况</h2><p>汇总学生选课记录，可按课程筛选</p></div></div>
  <div class="toolbar">
    <select id="cf">
      <option value="all" ${state.enrollCourse === 'all' ? 'selected' : ''}>全部课程</option>
      ${courses.map((c) => `<option value="${c.id}" ${String(c.id) === String(state.enrollCourse) ? 'selected' : ''}>${esc(c.course_name)}</option>`).join('')}
    </select>
    <div class="spacer"></div><span class="muted">共 ${rows.length} 条选课记录</span>
  </div>
  <div class="tb-wrap"><table class="tb">
    <thead><tr><th>学号</th><th>姓名</th><th>班级</th><th>课程</th><th>学分</th><th>选课时间</th><th>成绩</th><th>状态</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td>${esc(r.stu_no)}</td><td>${esc(r.student_name)}</td><td>${esc(r.class_name)}</td>
      <td>${esc(r.course_name)}</td><td>${r.credit}</td><td>${fmt(r.select_time)}</td>
      <td>${r.score == null ? '—' : r.score}</td>
      <td><span class="tag ${r.status === 2 ? 'g' : r.status === 1 ? 'o' : ''}">${r.status === 2 ? '已审核' : r.status === 1 ? '待审核' : '已选课'}</span></td></tr>`).join('')
      || '<tr><td colspan="8"><div class="empty">暂无记录</div></td></tr>'}</tbody>
  </table></div>`;
};
document.addEventListener('change', (e) => {
  if (e.target.id === 'cf') { state.enrollCourse = e.target.value; loadView(); }
  if (e.target.id === 'scoreCourseSel') { state.scoreCourse = Number(e.target.value); loadView(); }
});

/* ==================== 成绩管理 ==================== */
VIEWS.scores = async () => {
  if (state.user.role === 'admin') return adminScores();
  if (state.user.role === 'teacher') return teacherScores();
  return studentScores();
};

async function adminScores() {
  const rows = await api('/scores');
  const pending = rows.filter((r) => r.status === 1).length;
  return `
  <div class="page-head"><div><h2>成绩管理</h2><p>审核教师提交的成绩，审核通过后学生方可查询</p></div></div>
  <div class="cards">
    <div class="stat"><div class="k">待审核</div><div class="v">${pending}<small>条</small></div></div>
    <div class="stat"><div class="k">已审核</div><div class="v">${rows.filter((r) => r.status === 2).length}<small>条</small></div></div>
    <div class="stat"><div class="k">未录入</div><div class="v">${rows.filter((r) => r.status === 0).length}<small>条</small></div></div>
  </div>
  <div class="tb-wrap"><table class="tb">
    <thead><tr><th>学生</th><th>班级</th><th>课程</th><th>成绩</th><th>绩点</th><th>等级</th><th>状态</th><th>操作</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td>${esc(r.student_name)}（${esc(r.stu_no)}）</td><td>${esc(r.class_name)}</td>
      <td>${esc(r.course_name)}</td><td>${r.score == null ? '—' : r.score}</td>
      <td>${r.grade_point == null ? '—' : Number(r.grade_point).toFixed(1)}</td><td>${levelOf(r.score)}</td>
      <td><span class="tag ${r.status === 2 ? 'g' : r.status === 1 ? 'o' : ''}">${r.status === 2 ? '已审核' : r.status === 1 ? '待审核' : '未录入'}</span></td>
      <td>${r.status === 1 ? `<button class="btn sm primary" onclick="audit(${r.id})">审核通过</button>` : '—'}</td></tr>`).join('')}</tbody>
  </table></div>`;
}
async function audit(id) {
  try { await api(`/scores/audit/${id}`, { method: 'POST' }); toast('审核通过，学生可查询'); loadView(); }
  catch (e) { toast(e.message); }
}

async function teacherScores() {
  const mine = await api('/courses/mine');
  if (!mine.length) return '<div class="empty">暂无授课课程</div>';
  if (!state.scoreCourse || !mine.some((c) => c.id === state.scoreCourse)) state.scoreCourse = mine[0].id;
  const rows = await api(`/scores?courseId=${state.scoreCourse}`);
  return `
  <div class="page-head"><div><h2>成绩录入</h2><p>录入期末成绩（0–100），提交后由教务审核</p></div></div>
  <div class="toolbar">
    <select id="scoreCourseSel">
      ${mine.map((c) => `<option value="${c.id}" ${c.id === state.scoreCourse ? 'selected' : ''}>${esc(c.course_name)}（${c.selected}人）</option>`).join('')}
    </select>
    <div class="spacer"></div>
    <span class="muted">已审核 ${rows.filter((r) => r.status === 2).length} 条 · 已录入 ${rows.filter((r) => r.score != null).length}/${rows.length}</span>
  </div>
  <div class="tb-wrap"><table class="tb">
    <thead><tr><th>学号</th><th>姓名</th><th>班级</th><th>期末成绩</th><th>绩点</th><th>等级</th><th>状态</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td>${esc(r.stu_no)}</td><td>${esc(r.student_name)}</td><td>${esc(r.class_name)}</td>
      <td><input class="score" type="number" min="0" max="100" value="${r.score == null ? '' : r.score}"
        ${r.status === 2 ? 'disabled' : ''} data-eid="${r.id}"></td>
      <td>${r.grade_point == null ? '—' : Number(r.grade_point).toFixed(1)}</td><td>${levelOf(r.score)}</td>
      <td><span class="tag ${r.status === 2 ? 'g' : r.status === 1 ? 'o' : ''}">${r.status === 2 ? '已审核' : r.status === 1 ? '待审核' : '未录入'}</span></td>
    </tr>`).join('') || '<tr><td colspan="7"><div class="empty">本课程暂无学生选课</div></td></tr>'}</tbody>
  </table>
  <div class="pager"><span>修改成绩后自动保存</span>
    <button class="btn primary" id="submitGrade">提交审核</button></div></div>`;
}
const gpOf = (s) => s == null ? 0 : s >= 90 ? 4.0 : s >= 85 ? 3.5 : s >= 80 ? 3.0 : s >= 75 ? 2.5 : s >= 70 ? 2.0 : s >= 65 ? 1.5 : s >= 60 ? 1.0 : 0;
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.classList && el.classList.contains('score')) {
    const id = el.dataset.eid, val = el.value === '' ? null : Number(el.value);
    if (val !== null && (val < 0 || val > 100)) { toast('成绩需在 0–100 之间'); el.value = ''; return; }
    try {
      await api(`/scores/${id}`, { method: 'PUT', body: JSON.stringify({ score: val }) });
      const tr = el.closest('tr'), tds = tr.querySelectorAll('td');
      tds[4].textContent = val == null ? '—' : gpOf(val).toFixed(1);
      tds[5].textContent = levelOf(val);
      tds[6].innerHTML = '<span class="tag o">待审核</span>';
      toast('成绩已保存');
    } catch (err) { toast(err.message); loadView(); }
  }
});
document.addEventListener('click', async (e) => {
  if (e.target.id === 'submitGrade') {
    try {
      const r = await api('/scores/submit', { method: 'POST', body: JSON.stringify({ courseId: state.scoreCourse }) });
      toast(`已提交 ${r.count} 条成绩，等待教务审核`);
    } catch (err) { toast(err.message); }
  }
});

async function studentScores() {
  const rows = await api('/scores');
  const scored = rows.filter((r) => r.score != null);
  const creditSum = scored.reduce((a, r) => a + r.credit, 0);
  const gpa = creditSum ? scored.reduce((a, r) => a + r.grade_point * r.credit, 0) / creditSum : 0;
  const credits = rows.filter((r) => r.status === 2).reduce((a, r) => a + r.credit, 0);
  return `
  <div class="page-head"><div><h2>我的成绩</h2><p>成绩经教务审核后公布，未公布的课程显示为“待公布”</p></div></div>
  <div class="cards">
    <div class="stat"><div class="k">已修学分</div><div class="v">${credits.toFixed(1)}<small>学分</small></div></div>
    <div class="stat"><div class="k">平均绩点</div><div class="v">${gpa ? gpa.toFixed(2) : '—'}</div></div>
    <div class="stat"><div class="k">已公布</div><div class="v">${rows.filter((r) => r.status === 2).length}<small>门</small></div></div>
    <div class="stat"><div class="k">待公布</div><div class="v">${rows.filter((r) => r.status < 2).length}<small>门</small></div></div>
  </div>
  <div class="tb-wrap"><table class="tb">
    <thead><tr><th>课程</th><th>任课教师</th><th>学分</th><th>成绩</th><th>绩点</th><th>等级</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td>${esc(r.course_name)}</td><td>${esc(r.teacher_name || '—')}</td>
      <td>${r.credit}</td><td>${r.status === 2 ? r.score : '待公布'}</td>
      <td>${r.status === 2 && r.grade_point != null ? Number(r.grade_point).toFixed(1) : '—'}</td>
      <td>${r.status === 2 ? levelOf(r.score) : '—'}</td></tr>`).join('')
      || '<tr><td colspan="6"><div class="empty">还没有选课记录</div></td></tr>'}</tbody>
  </table></div>`;
}

/* ==================== 在线选课（学生） ==================== */
VIEWS.select = async () => {
  const data = await api('/courses/open');
  const mine = await api('/scores');
  const picked = new Map(mine.map((r) => [r.course_id, r.id]));
  const list = data.list.filter((c) => !state.selKw || c.course_name.includes(state.selKw) || c.course_no.includes(state.selKw));
  const cards = list.map((c) => {
    const full = c.selected >= c.capacity;
    const isPicked = picked.has(c.id) || c.picked;
    const rate = c.capacity ? Math.min(100, (c.selected / c.capacity) * 100) : 0;
    const btn = isPicked
      ? `<button class="btn sm danger" onclick="dropCourse(${c.id})">退选</button>`
      : full ? '<button class="btn sm" disabled>已满</button>'
        : `<button class="btn sm primary" onclick="pickCourse(${c.id})">选课</button>`;
    return `<div class="ccard">
      <div class="row1"><span class="nm">${esc(c.course_name)}</span><span class="no">${esc(c.course_no)}</span></div>
      <div class="meta">任课教师：${esc(c.teacher_name || '—')}<br>${c.credit} 学分 / ${c.hours} 学时<br>${esc(c.course_time)}</div>
      <div class="bar"><i style="width:${rate.toFixed(0)}%"></i></div>
      <div class="foot"><span class="cnt">已选 ${c.selected}/${c.capacity}</span>${btn}</div>
    </div>`;
  }).join('');
  return `
  <div class="page-head"><div><h2>在线选课</h2><p>选课通道已开放，同一时段课程不可重复选择，最多可选 ${data.max} 门</p></div>
    <div class="muted">已选 ${mine.length} / ${data.max} 门</div></div>
  <div class="toolbar">
    <input type="text" id="skw" placeholder="按课程名或课程号搜索" value="${esc(state.selKw)}">
    <button class="btn" id="selSearch">搜索</button>
    <button class="btn" id="selReset">重置</button>
  </div>
  <div class="course-grid">${cards || '<div class="empty">没有匹配的课程</div>'}</div>`;
};
async function pickCourse(courseId) {
  try {
    await api('/enrollments', { method: 'POST', body: JSON.stringify({ courseId }) });
    toast('选课成功'); loadView();
  } catch (e) { toast(e.message); }
}
async function dropCourse(courseId) {
  const mine = await api('/scores');
  const row = mine.find((r) => r.course_id === courseId);
  if (!row) return toast('未找到选课记录');
  confirmBox(`确定退选《${row.course_name}》吗？`, async () => {
    try { await api(`/enrollments/${row.id}`, { method: 'DELETE' }); toast('已退选'); loadView(); }
    catch (e) { toast(e.message); }
  });
}

/* ==================== 我的课表 ==================== */
VIEWS.schedule = async () => {
  const rows = await api('/scores');
  const days = ['周一', '周二', '周三', '周四', '周五'];
  const slots = ['1-2节', '3-4节', '5-6节', '7-8节'];
  const grid = {};
  rows.forEach((r) => {
    const m = String(r.course_time || '').match(/(周[一二三四五])\s*(\d-\d节)/);
    if (m) grid[m[1] + '|' + m[2]] = r;
  });
  return `
  <div class="page-head"><div><h2>我的课表</h2><p>本学期已选 ${rows.length} 门课程</p></div></div>
  <div class="tb-wrap"><table class="tb">
    <thead><tr><th style="width:88px">节次</th>${days.map((d) => `<th>${d}</th>`).join('')}</tr></thead>
    <tbody>${slots.map((s) => `<tr><td style="color:#646a73">${s}</td>
      ${days.map((d) => { const c = grid[d + '|' + s];
        return c ? `<td><div style="font-weight:600">${esc(c.course_name)}</div>
          <div style="font-size:12px;color:#8a9099;margin-top:3px">${esc(c.teacher_name || '')}</div></td>`
          : '<td style="color:#c9ced6">—</td>'; }).join('')}</tr>`).join('')}</tbody>
  </table></div>
  <div class="panel" style="margin-top:16px"><h3>课程清单</h3>
    ${rows.length ? `<div class="tb-wrap"><table class="tb"><thead><tr><th>课程</th><th>任课教师</th><th>学分</th><th>上课时间</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${esc(r.course_name)}</td><td>${esc(r.teacher_name || '—')}</td>
      <td>${r.credit}</td><td>${esc(r.course_time)}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="empty">还没有选课</div>'}
  </div>`;
};

/* ==================== 我的课程（教师） ==================== */
VIEWS.mycourses = async () => {
  const mine = await api('/courses/mine');
  if (!mine.length) return '<div class="empty">暂无授课课程</div>';
  const blocks = await Promise.all(mine.map(async (c) => {
    const rows = await api(`/scores?courseId=${c.id}`);
    return `<div class="panel"><h3><span>${esc(c.course_name)}（${esc(c.course_no)}）</span>
      <span class="tip">${c.credit} 学分 · ${esc(c.course_time)} · 已选 ${rows.length}/${c.capacity}</span></h3>
      ${rows.length ? `<div class="tb-wrap"><table class="tb"><thead><tr><th>学号</th><th>姓名</th><th>班级</th><th>成绩</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td>${esc(r.stu_no)}</td><td>${esc(r.student_name)}</td>
        <td>${esc(r.class_name)}</td><td>${r.score == null ? '未录入' : r.score}</td></tr>`).join('')}</tbody></table></div>`
        : '<div class="empty">暂无学生选课</div>'}</div>`;
  }));
  return `<div class="page-head"><div><h2>我的课程</h2><p>查看授课班与学生名单</p></div></div>${blocks.join('')}`;
};

/* ==================== 通知公告 ==================== */
VIEWS.notices = async () => {
  const list = await api('/notices');
  return `
  <div class="page-head"><div><h2>通知公告</h2><p>教务通知由管理员发布，全体用户可查看</p></div>
    ${state.user.role === 'admin' ? '<button class="btn primary" id="addNotice">+ 发布公告</button>' : ''}</div>
  <div class="panel">${list.map((n) => `<div class="notice-item"><div class="dot"></div>
      <div style="flex:1"><div class="t">${esc(n.title)}</div>
        <div class="d">${esc(n.content)}</div>
        <div class="d" style="color:#a2a8b1">${esc(n.author || '')} · ${fmt(n.created_at)}</div></div>
      ${state.user.role === 'admin' ? `<button class="btn sm danger" onclick="delNotice(${n.id})">删除</button>` : ''}
    </div>`).join('') || '<div class="empty">暂无公告</div>'}</div>`;
};
document.addEventListener('click', (e) => {
  if (e.target.id === 'addNotice') {
    modal('发布公告', [['标题', 'title', ''], ['内容', 'content', '']], async (vals) => {
      await api('/notices', { method: 'POST', body: JSON.stringify(vals) });
      toast('公告已发布'); loadView();
    });
  }
});
function delNotice(id) {
  confirmBox('确定删除该公告吗？', async () => {
    await api(`/notices/${id}`, { method: 'DELETE' }); toast('已删除'); loadView();
  });
}

/* ==================== 弹窗 ==================== */
let modalCb = null, confirmCb = null;
function modal(title, fields, cb) {
  const box = document.createElement('div');
  box.className = 'mask'; box.id = 'mask';
  box.innerHTML = `<div class="modal"><h4>${esc(title)}</h4>
    ${fields.map(([label, key, val, opts]) => {
      if (opts) return `<div class="field"><label>${label}</label><select id="f_${key}">
        ${opts.map((o) => { const v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o;
          return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}
        </select></div>`;
      if (key === 'content') return `<div class="field"><label>${label}</label>
        <textarea id="f_${key}" rows="4">${esc(val)}</textarea></div>`;
      return `<div class="field"><label>${label}</label><input id="f_${key}" value="${esc(val)}" autocomplete="off"></div>`;
    }).join('')}
    <div class="acts"><button class="btn" id="mCancel">取消</button>
      <button class="btn primary" id="mOk">确定</button></div></div>`;
  document.body.appendChild(box);
  modalCb = async () => {
    const vals = {};
    fields.forEach(([, key]) => { const el = document.getElementById('f_' + key); vals[key] = el ? el.value.trim() : ''; });
    try { await cb(vals); closeModal(); } catch (e) { toast(e.message); }
  };
  document.getElementById('mCancel').onclick = closeModal;
  document.getElementById('mOk').onclick = () => modalCb && modalCb();
  const first = box.querySelector('input,textarea');
  if (first) first.focus();
}
function closeModal() { const m = document.getElementById('mask'); if (m) m.remove(); modalCb = null; }
function confirmBox(msg, cb) {
  const box = document.createElement('div');
  box.className = 'mask'; box.id = 'mask';
  box.innerHTML = `<div class="modal" style="width:380px"><h4>确认操作</h4>
    <p style="color:#5a6069;font-size:13.5px;line-height:1.8">${esc(msg)}</p>
    <div class="acts"><button class="btn" id="cCancel">取消</button>
    <button class="btn primary" id="cOk">确定</button></div></div>`;
  document.body.appendChild(box);
  document.getElementById('cCancel').onclick = closeModal;
  document.getElementById('cOk').onclick = async () => { closeModal(); try { await cb(); } catch (e) { toast(e.message); } };
}

/* ==================== 启动 ==================== */
render();
