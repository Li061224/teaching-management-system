'use strict';
/**
 * 高校教学管理系统 - 后端服务
 * Express + RESTful API + 基于 HMAC 签名的 token 鉴权
 */
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { db, hashPassword, verifyPassword, gradePoint } = require('./db');

const app = express();
app.use(express.json());

const SECRET = process.env.TOKEN_SECRET || 'tms-dev-secret-2026';
const SEC_MAX = 6;              // 选课上限
const SELECT_OPEN = true;       // 选课窗口是否开放

/* ==================== 工具 ==================== */
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

function sign(payload) {
  const body = b64(payload);
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${mac}`;
}
function verify(token) {
  if (!token || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const expect = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (mac !== expect) return null;
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (payload.exp && payload.exp < Date.now()) return null;
  return payload;
}
function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const payload = verify(token);
  if (!payload) return res.status(401).json({ code: 401, message: '登录已失效，请重新登录' });
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.uid);
  if (!user) return res.status(401).json({ code: 401, message: '用户不存在' });
  if (!user.status) return res.status(403).json({ code: 403, message: '账号已被冻结' });
  req.user = user;
  next();
}
function role(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ code: 403, message: '无操作权限' });
    }
    next();
  };
}
function log(username, action, detail) {
  db.prepare('INSERT INTO logs (username, action, detail) VALUES (?,?,?)')
    .run(username, action, detail || '');
}
const ok = (res, data) => res.json({ code: 0, data });
const fail = (res, message, status = 400) => res.status(status).json({ code: status, message });
const num = (v) => (v === '' || v == null ? null : Number(v));

/* ==================== 登录 ==================== */
app.post('/api/auth/login', (req, res) => {
  const { username = '', password = '' } = req.body || {};
  if (!username.trim()) return fail(res, '用户名不能为空');
  if (!password) return fail(res, '密码不能为空');

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username.trim());
  if (!user || !verifyPassword(password, user.password)) {
    return fail(res, '用户名或密码错误', 401);
  }
  if (!user.status) return fail(res, '该账号已被冻结，请联系教务管理员', 403);

  db.prepare("UPDATE users SET last_login = datetime('now','localtime') WHERE id = ?").run(user.id);
  log(user.username, 'LOGIN', '登录系统');

  const profile = { id: user.id, name: user.name, role: user.role, username: user.username };
  if (user.role === 'student') {
    const s = db.prepare('SELECT * FROM students WHERE user_id = ?').get(user.id);
    if (s) Object.assign(profile, { studentId: s.id, stuNo: s.stu_no });
  } else if (user.role === 'teacher') {
    const t = db.prepare('SELECT * FROM teachers WHERE user_id = ?').get(user.id);
    if (t) Object.assign(profile, { teacherId: t.id, teaNo: t.tea_no });
  }
  const token = sign({ uid: user.id, role: user.role, exp: Date.now() + 7 * 864e5 });
  ok(res, { token, user: profile });
});

app.get('/api/me', auth, (req, res) => ok(res, { id: req.user.id, name: req.user.name, role: req.user.role }));

/* ==================== 概览统计 ==================== */
app.get('/api/overview', auth, (req, res) => {
  const one = (sql, ...p) => db.prepare(sql).get(...p).v;
  if (req.user.role === 'admin') {
    return ok(res, {
      students: one('SELECT COUNT(*) v FROM students'),
      teachers: one('SELECT COUNT(*) v FROM teachers'),
      courses: one('SELECT COUNT(*) v FROM courses'),
      pending: one('SELECT COUNT(*) v FROM enrollments WHERE status = 1'),
      enrollments: one('SELECT COUNT(*) v FROM enrollments'),
      top: db.prepare(`SELECT c.course_name, c.capacity, c.selected_num AS selected
        FROM courses c ORDER BY CAST(c.selected_num AS REAL)/c.capacity DESC LIMIT 5`).all(),
    });
  }
  if (req.user.role === 'teacher') {
    const t = db.prepare('SELECT * FROM teachers WHERE user_id = ?').get(req.user.id);
    const tid = t ? t.id : -1;
    return ok(res, {
      courses: one('SELECT COUNT(*) v FROM courses WHERE teacher_id = ?', tid),
      enrollments: one(`SELECT COUNT(*) v FROM enrollments e
        JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ?`, tid),
      todo: one(`SELECT COUNT(*) v FROM enrollments e
        JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ? AND e.score IS NULL`, tid),
      submitted: one(`SELECT COUNT(*) v FROM enrollments e
        JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = ? AND e.score IS NOT NULL`, tid),
      list: db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS selected
        FROM courses c WHERE c.teacher_id = ?`).all(tid),
    });
  }
  const s = db.prepare('SELECT * FROM students WHERE user_id = ?').get(req.user.id);
  const sid = s ? s.id : -1;
  const rows = db.prepare(`SELECT e.*, c.credit FROM enrollments e
    JOIN courses c ON c.id = e.course_id WHERE e.student_id = ?`).all(sid);
  const scored = rows.filter(r => r.score != null);
  const credits = rows.filter(r => r.status === 2).reduce((a, r) => a + r.credit, 0);
  const creditSum = scored.reduce((a, r) => a + r.credit, 0);
  const gpa = creditSum ? scored.reduce((a, r) => a + r.grade_point * r.credit, 0) / creditSum : 0;
  ok(res, {
    count: rows.length, credits: Number(credits.toFixed(1)),
    gpa: Number(gpa.toFixed(2)), published: rows.filter(r => r.status === 2).length,
    max: SEC_MAX,
  });
});

/* ==================== 学生管理 ==================== */
app.get('/api/students', auth, role('admin'), (req, res) => {
  const kw = (req.query.keyword || '').trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const size = Math.min(50, Number(req.query.pageSize) || 8);
  const like = `%${kw}%`;
  const where = kw ? 'WHERE stu_no LIKE ? OR name LIKE ? OR class_name LIKE ?' : '';
  const args = kw ? [like, like, like] : [];
  const total = db.prepare(`SELECT COUNT(*) v FROM students ${where}`).get(...args).v;
  const rows = db.prepare(`SELECT * FROM students ${where} ORDER BY stu_no LIMIT ? OFFSET ?`)
    .all(...args, size, (page - 1) * size);
  ok(res, { total, page, pageSize: size, list: rows });
});

app.post('/api/students', auth, role('admin'), (req, res) => {
  const { stu_no, name, gender = '男', class_name = '', major = '', phone = '' } = req.body || {};
  if (!stu_no || !name) return fail(res, '学号和姓名不能为空');
  if (String(stu_no).length < 6) return fail(res, '学号长度不足');
  if (db.prepare('SELECT id FROM students WHERE stu_no = ?').get(stu_no)) return fail(res, '学号已存在');
  if (db.prepare('SELECT id FROM users WHERE username = ?').get(stu_no)) return fail(res, '账号已存在');
  const uid = db.prepare('INSERT INTO users (username,password,role,name,status) VALUES (?,?,?,?,1)')
    .run(stu_no, hashPassword('123456'), 'student', name).lastInsertRowid;
  const id = db.prepare(`INSERT INTO students
    (user_id,stu_no,name,gender,class_name,major,college,phone,enroll_year,status)
    VALUES (?,?,?,?,?,?,'信息工程学院',?,2023,1)`)
    .run(uid, stu_no, name, gender, class_name, major, phone).lastInsertRowid;
  log(req.user.username, 'ADD_STUDENT', `${stu_no} ${name}`);
  ok(res, { id });
});

app.put('/api/students/:id', auth, role('admin'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!row) return fail(res, '学生不存在', 404);
  const b = req.body || {};
  if (b.name === '') return fail(res, '姓名不能为空');
  if (b.stu_no && b.stu_no !== row.stu_no &&
    db.prepare('SELECT id FROM students WHERE stu_no = ? AND id <> ?').get(b.stu_no, id)) {
    return fail(res, '学号已存在');
  }
  db.prepare(`UPDATE students SET stu_no=?,name=?,gender=?,class_name=?,major=?,phone=?,
    status=?,updated_at=datetime('now','localtime') WHERE id=?`)
    .run(b.stu_no ?? row.stu_no, b.name ?? row.name, b.gender ?? row.gender,
      b.class_name ?? row.class_name, b.major ?? row.major, b.phone ?? row.phone,
      b.status == null ? row.status : (b.status === '冻结' || b.status === 0 ? 0 : 1), id);
  log(req.user.username, 'EDIT_STUDENT', `${row.stu_no}`);
  ok(res, { id });
});

app.delete('/api/students/:id', auth, role('admin'), (req, res) => {
  const id = Number(req.params.id);
  const used = db.prepare('SELECT COUNT(*) v FROM enrollments WHERE student_id = ?').get(id).v;
  if (used) return fail(res, `该学生存在 ${used} 条选课记录，不能直接删除`);
  const row = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!row) return fail(res, '学生不存在', 404);
  db.prepare('DELETE FROM students WHERE id = ?').run(id);
  db.prepare('DELETE FROM users WHERE id = ?').run(row.user_id);
  log(req.user.username, 'DEL_STUDENT', row.stu_no);
  ok(res, { id });
});

/* ==================== 教师管理 ==================== */
app.get('/api/teachers', auth, role('admin'), (req, res) => {
  const list = db.prepare(`SELECT t.*, (SELECT COUNT(*) FROM courses c WHERE c.teacher_id = t.id) AS course_count
    FROM teachers t ORDER BY tea_no`).all();
  ok(res, list);
});

app.post('/api/teachers', auth, role('admin'), (req, res) => {
  const { tea_no, name, title = '讲师', college = '信息工程学院', phone = '' } = req.body || {};
  if (!tea_no || !name) return fail(res, '工号和姓名不能为空');
  if (db.prepare('SELECT id FROM teachers WHERE tea_no = ?').get(tea_no)) return fail(res, '工号已存在');
  const uid = db.prepare('INSERT INTO users (username,password,role,name,status) VALUES (?,?,?,?,1)')
    .run(tea_no, hashPassword('123456'), 'teacher', name).lastInsertRowid;
  const id = db.prepare('INSERT INTO teachers (user_id,tea_no,name,title,college,phone) VALUES (?,?,?,?,?,?)')
    .run(uid, tea_no, name, title, college, phone).lastInsertRowid;
  ok(res, { id });
});

app.put('/api/teachers/:id', auth, role('admin'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM teachers WHERE id = ?').get(id);
  if (!row) return fail(res, '教师不存在', 404);
  const b = req.body || {};
  db.prepare('UPDATE teachers SET tea_no=?,name=?,title=?,college=?,phone=? WHERE id=?')
    .run(b.tea_no ?? row.tea_no, b.name ?? row.name, b.title ?? row.title,
      b.college ?? row.college, b.phone ?? row.phone, id);
  ok(res, { id });
});

app.delete('/api/teachers/:id', auth, role('admin'), (req, res) => {
  const id = Number(req.params.id);
  const n = db.prepare('SELECT COUNT(*) v FROM courses WHERE teacher_id = ?').get(id).v;
  if (n) return fail(res, `该教师还有 ${n} 门授课课程，不能删除`);
  const row = db.prepare('SELECT * FROM teachers WHERE id = ?').get(id);
  db.prepare('DELETE FROM teachers WHERE id = ?').run(id);
  if (row) db.prepare('DELETE FROM users WHERE id = ?').run(row.user_id);
  ok(res, { id });
});

/* ==================== 课程管理 ==================== */
function courseRows(where = '', ...args) {
  return db.prepare(`SELECT c.*, t.name AS teacher_name,
      (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS selected
    FROM courses c LEFT JOIN teachers t ON t.id = c.teacher_id ${where} ORDER BY c.course_no`)
    .all(...args);
}

app.get('/api/courses', auth, (req, res) => ok(res, courseRows()));

app.get('/api/courses/mine', auth, role('teacher'), (req, res) => {
  const t = db.prepare('SELECT * FROM teachers WHERE user_id = ?').get(req.user.id);
  ok(res, courseRows('WHERE c.teacher_id = ?', t ? t.id : -1));
});

// 学生可选课程（含是否已选）
app.get('/api/courses/open', auth, role('student'), (req, res) => {
  const s = db.prepare('SELECT * FROM students WHERE user_id = ?').get(req.user.id);
  const sid = s ? s.id : -1;
  const list = courseRows('WHERE c.status = 1').map(c => ({
    ...c,
    picked: !!db.prepare('SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?').get(sid, c.id),
  }));
  ok(res, { list, max: SEC_MAX, opening: SELECT_OPEN });
});

app.post('/api/courses', auth, role('admin'), (req, res) => {
  const b = req.body || {};
  if (!b.course_no || !b.course_name) return fail(res, '课程号和课程名不能为空');
  if (db.prepare('SELECT id FROM courses WHERE course_no = ?').get(b.course_no)) return fail(res, '课程号已存在');
  const id = db.prepare(`INSERT INTO courses
    (course_no,course_name,credit,hours,teacher_id,capacity,selected_num,term,course_time,status)
    VALUES (?,?,?,?,?,?,0,'2026-2027-1',?,?)`)
    .run(b.course_no, b.course_name, num(b.credit) ?? 3, num(b.hours) ?? 48,
      num(b.teacher_id), num(b.capacity) ?? 60, b.course_time || '', num(b.status) ?? 1).lastInsertRowid;
  ok(res, { id });
});

app.put('/api/courses/:id', auth, role('admin'), (req, res) => {
  const id = Number(req.params.id);
  const c = db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
  if (!c) return fail(res, '课程不存在', 404);
  const b = req.body || {};
  db.prepare(`UPDATE courses SET course_no=?,course_name=?,credit=?,hours=?,teacher_id=?,
    capacity=?,course_time=?,status=? WHERE id=?`)
    .run(b.course_no ?? c.course_no, b.course_name ?? c.course_name,
      num(b.credit) ?? c.credit, num(b.hours) ?? c.hours,
      num(b.teacher_id) ?? c.teacher_id, num(b.capacity) ?? c.capacity,
      b.course_time ?? c.course_time, num(b.status) ?? c.status, id);
  ok(res, { id });
});

app.delete('/api/courses/:id', auth, role('admin'), (req, res) => {
  const id = Number(req.params.id);
  const n = db.prepare('SELECT COUNT(*) v FROM enrollments WHERE course_id = ?').get(id).v;
  if (n) return fail(res, `该课程已有 ${n} 条选课记录，不能删除`);
  db.prepare('DELETE FROM courses WHERE id = ?').run(id);
  ok(res, { id });
});

/* ==================== 选课 ==================== */
app.get('/api/enrollments', auth, role('admin'), (req, res) => {
  const cid = num(req.query.courseId);
  const list = db.prepare(`SELECT e.*, s.stu_no, s.name AS student_name, s.class_name,
      c.course_name, c.credit
    FROM enrollments e
    JOIN students s ON s.id = e.student_id
    JOIN courses c ON c.id = e.course_id
    ${cid ? 'WHERE e.course_id = ?' : ''}
    ORDER BY e.id DESC`).all(...(cid ? [cid] : []));
  ok(res, list);
});

// 学生选课：事务内做时间 / 容量 / 重复校验
app.post('/api/enrollments', auth, role('student'), (req, res) => {
  const courseId = num(req.body?.courseId);
  const s = db.prepare('SELECT * FROM students WHERE user_id = ?').get(req.user.id);
  if (!s) return fail(res, '学生信息不存在', 404);
  if (!SELECT_OPEN) return fail(res, '不在选课时间内');

  const mine = db.prepare('SELECT COUNT(*) v FROM enrollments WHERE student_id = ?').get(s.id).v;
  if (mine >= SEC_MAX) return fail(res, `最多只能选 ${SEC_MAX} 门课程`);

  const c = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId);
  if (!c) return fail(res, '课程不存在', 404);
  if (c.status !== 1) return fail(res, '该课程未开放选课');
  if (c.selected_num >= c.capacity) return fail(res, '名额已满');
  if (db.prepare('SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?').get(s.id, courseId)) {
    return fail(res, '不可重复选课');
  }
  // 上课时间冲突校验（同一星期同一节次）
  const slotOf = (t) => {
    const m = String(t || '').match(/(周[一二三四五六日])\s*(\d+)\s*-\s*(\d+)\s*节/);
    return m ? m[1] + '-' + m[2] : null;
  };
  const slot = slotOf(c.course_time);
  if (slot) {
    const clash = db.prepare(`SELECT c.course_name, c.course_time FROM enrollments e
      JOIN courses c ON c.id = e.course_id WHERE e.student_id = ?`).all(s.id)
      .find(r => slotOf(r.course_time) === slot);
    if (clash) return fail(res, `与已选课程《${clash.course_name}》上课时间冲突`);
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare("INSERT INTO enrollments (student_id,course_id,select_time,status) VALUES (?,?,datetime('now','localtime'),0)")
      .run(s.id, courseId);
    db.prepare('UPDATE courses SET selected_num = selected_num + 1 WHERE id = ?').run(courseId);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    return fail(res, '选课失败：' + e.message, 500);
  }
  log(req.user.username, 'SELECT_COURSE', `${c.course_name}`);
  ok(res, { courseId });
});

app.delete('/api/enrollments/:id', auth, role('student'), (req, res) => {
  const id = Number(req.params.id);
  const s = db.prepare('SELECT * FROM students WHERE user_id = ?').get(req.user.id);
  const e = db.prepare('SELECT * FROM enrollments WHERE id = ? AND student_id = ?').get(id, s ? s.id : -1);
  if (!e) return fail(res, '选课记录不存在', 404);
  if (e.status === 2) return fail(res, '成绩已发布，不能退选');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM enrollments WHERE id = ?').run(id);
    db.prepare('UPDATE courses SET selected_num = MAX(selected_num - 1, 0) WHERE id = ?').run(e.course_id);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); return fail(res, err.message, 500); }
  ok(res, { id });
});

/* ==================== 成绩 ==================== */
app.get('/api/scores', auth, (req, res) => {
  const cid = num(req.query.courseId);
  let where = [];
  let args = [];
  if (req.user.role === 'teacher') {
    const t = db.prepare('SELECT * FROM teachers WHERE user_id = ?').get(req.user.id);
    where.push('c.teacher_id = ?'); args.push(t ? t.id : -1);
  }
  if (req.user.role === 'student') {
    const s = db.prepare('SELECT * FROM students WHERE user_id = ?').get(req.user.id);
    where.push('e.student_id = ?'); args.push(s ? s.id : -1);
  }
  if (cid) { where.push('e.course_id = ?'); args.push(cid); }
  const list = db.prepare(`SELECT e.id, e.course_id, e.student_id, e.score, e.grade_point, e.status,
      s.stu_no, s.name AS student_name, s.class_name, c.course_name, c.credit, c.course_time,
      t.name AS teacher_name
    FROM enrollments e
    JOIN students s ON s.id = e.student_id
    JOIN courses c ON c.id = e.course_id
    LEFT JOIN teachers t ON t.id = c.teacher_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY c.course_no, s.stu_no`).all(...args);
  ok(res, list);
});

// 教师录入成绩
app.put('/api/scores/:id', auth, role('teacher'), (req, res) => {
  const id = Number(req.params.id);
  const score = req.body?.score;
  const t = db.prepare('SELECT * FROM teachers WHERE user_id = ?').get(req.user.id);
  const row = db.prepare(`SELECT e.*, c.teacher_id FROM enrollments e
    JOIN courses c ON c.id = e.course_id WHERE e.id = ?`).get(id);
  if (!row) return fail(res, '选课记录不存在', 404);
  if (!t || row.teacher_id !== t.id) return fail(res, '只能录入本人所授课程的成绩', 403);
  if (row.status === 2) return fail(res, '成绩已审核，不能修改');
  if (score !== null && score !== '' && (Number(score) < 0 || Number(score) > 100)) {
    return fail(res, '成绩须在 0～100 之间');
  }
  const s = score === null || score === '' ? null : Number(score);
  db.prepare('UPDATE enrollments SET score = ?, grade_point = ?, status = ? WHERE id = ?')
    .run(s, gradePoint(s), s == null ? 0 : 1, id);
  ok(res, { id, grade_point: gradePoint(s) });
});

// 教师提交审核
app.post('/api/scores/submit', auth, role('teacher'), (req, res) => {
  const cid = num(req.body?.courseId);
  const t = db.prepare('SELECT * FROM teachers WHERE user_id = ?').get(req.user.id);
  const c = db.prepare('SELECT * FROM courses WHERE id = ? AND teacher_id = ?').get(cid, t ? t.id : -1);
  if (!c) return fail(res, '课程不存在或不属于本人', 403);
  const n = db.prepare('SELECT COUNT(*) v FROM enrollments WHERE course_id = ? AND status = 1').get(cid).v;
  if (!n) return fail(res, '还没有录入成绩，无法提交');
  log(req.user.username, 'SUBMIT_GRADE', c.course_name);
  ok(res, { count: n });
});

// 管理员审核
app.post('/api/scores/audit/:id', auth, role('admin'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM enrollments WHERE id = ?').get(id);
  if (!row) return fail(res, '记录不存在', 404);
  if (row.status !== 1) return fail(res, '该记录不在待审核状态');
  db.prepare('UPDATE enrollments SET status = 2 WHERE id = ?').run(id);
  log(req.user.username, 'AUDIT_GRADE', `enrollment#${id}`);
  ok(res, { id });
});

/* ==================== 公告 ==================== */
app.get('/api/notices', auth, (req, res) => {
  ok(res, db.prepare('SELECT * FROM notices ORDER BY id DESC').all());
});
app.post('/api/notices', auth, role('admin'), (req, res) => {
  const { title, content = '' } = req.body || {};
  if (!title) return fail(res, '标题不能为空');
  const id = db.prepare("INSERT INTO notices (title,content,author,created_at) VALUES (?,?,?,datetime('now','localtime'))")
    .run(title, content, req.user.name).lastInsertRowid;
  ok(res, { id });
});
app.delete('/api/notices/:id', auth, role('admin'), (req, res) => {
  db.prepare('DELETE FROM notices WHERE id = ?').run(Number(req.params.id));
  ok(res, { id: Number(req.params.id) });
});

/* ==================== 静态资源 ==================== */
app.use(express.static(path.join(__dirname, '..', 'public')));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

module.exports = app;
