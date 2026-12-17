'use strict';
/**
 * 数据访问层：node:sqlite（Node 22 内置）
 * 本地运行持久化到 server/data/tms.db，Serverless 环境写入 /tmp。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { DatabaseSync } = require('node:sqlite');

const isServerless = !!process.env.VERCEL;
const DB_FILE = process.env.DB_FILE
  || (isServerless ? '/tmp/tms.db' : path.join(__dirname, 'data', 'tms.db'));

if (!isServerless) fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });

const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

/* ---------------- 建表 ---------------- */
function initSchema() {
  const schema = fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8');
  db.exec(schema);
}

/* ---------------- 密码 ---------------- */
function hashPassword(plain, salt) {
  const s = salt || crypto.randomBytes(8).toString('hex');
  const h = crypto.scryptSync(plain, s, 32).toString('hex');
  return `${s}:${h}`;
}
function verifyPassword(plain, stored) {
  const [s, h] = String(stored).split(':');
  if (!s || !h) return false;
  const calc = crypto.scryptSync(plain, s, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(calc, 'hex'));
}

/* ---------------- 绩点 ---------------- */
function gradePoint(score) {
  if (score == null || score === '') return null;
  const s = Number(score);
  if (s >= 90) return 4.0;
  if (s >= 85) return 3.5;
  if (s >= 80) return 3.0;
  if (s >= 75) return 2.5;
  if (s >= 70) return 2.0;
  if (s >= 65) return 1.5;
  if (s >= 60) return 1.0;
  return 0;
}

/* ---------------- 初始数据 ---------------- */
function seedIfEmpty() {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  if (n > 0) return false;

  const SURNAME = ['王', '李', '张', '刘', '陈', '杨', '赵', '黄', '周', '吴'];
  const GIVEN = ['雨轩', '思远', '嘉怡', '子航', '雨桐', '浩然', '欣怡', '宇航', '诗涵', '明轩',
    '若曦', '子墨', '紫萱', '俊杰', '一诺', '晨曦'];
  const CLASSES = ['软件工程2301', '软件工程2302', '计算机科学2301', '数据科学2301'];
  let rnd = 20261217;
  const rand = () => { rnd = (rnd * 1103515245 + 12345) % 2147483648; return rnd / 2147483648; };

  const insUser = db.prepare(
    'INSERT INTO users (username, password, role, name, status) VALUES (?,?,?,?,1)');
  const insStu = db.prepare(`INSERT INTO students
    (user_id, stu_no, name, gender, class_name, major, college, phone, enroll_year, status)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);
  const insTea = db.prepare(`INSERT INTO teachers
    (user_id, tea_no, name, title, college, phone) VALUES (?,?,?,?,?,?)`);
  const insCourse = db.prepare(`INSERT INTO courses
    (course_no, course_name, credit, hours, teacher_id, capacity, selected_num, term, course_time, status)
    VALUES (?,?,?,?,?,?,0,'2026-2027-1',?,1)`);
  const insEnroll = db.prepare(
    'INSERT INTO enrollments (student_id, course_id, select_time, score, grade_point, status) VALUES (?,?,?,?,?,?)');
  const insNotice = db.prepare(
    'INSERT INTO notices (title, content, author, created_at) VALUES (?,?,?,?)');

  // 管理员
  insUser.run('admin', hashPassword('123456'), 'admin', '张明');

  // 教师
  const teachers = [
    ['T1001', '李国强', '教授', '信息工程学院', '13900001001'],
    ['T1002', '王慧', '副教授', '信息工程学院', '13900001002'],
    ['T1003', '赵明', '讲师', '信息工程学院', '13900001003'],
    ['T1004', '陈静', '副教授', '信息工程学院', '13900001004'],
    ['T1005', '周伟', '教授', '计算机学院', '13900001005'],
  ];
  const teacherIds = teachers.map(([no, name, title, college, phone]) => {
    const uid = insUser.run(no, hashPassword('123456'), 'teacher', name).lastInsertRowid;
    return insTea.run(uid, no, name, title, college, phone).lastInsertRowid;
  });

  // 学生
  const studentIds = [];
  for (let i = 0; i < 48; i++) {
    const name = SURNAME[Math.floor(rand() * SURNAME.length)] + GIVEN[Math.floor(rand() * GIVEN.length)];
    const no = '2023' + String(1001 + i);
    const cls = CLASSES[i % 4];
    const status = (i === 7 || i === 23) ? 0 : 1;
    const uid = insUser.run(no, hashPassword('123456'), 'student', name).lastInsertRowid;
    const sid = insStu.run(uid, no, name, rand() > 0.45 ? '女' : '男', cls, cls.slice(0, 4),
      '信息工程学院', '138' + String(10000000 + Math.floor(rand() * 8999999)), 2023, status).lastInsertRowid;
    studentIds.push({ id: sid, status });
  }

  // 课程
  const courses = [
    ['C0101', '数据结构', 4, 64, 0, 60, '周一 3-4节 教三301'],
    ['C0102', '操作系统', 3.5, 56, 1, 55, '周二 1-2节 教二205'],
    ['C0103', '计算机网络', 3, 48, 2, 70, '周三 5-6节 教三102'],
    ['C0104', '数据库原理', 3.5, 56, 0, 60, '周四 3-4节 教二301'],
    ['C0105', '软件工程', 3, 48, 3, 80, '周五 1-2节 教一204'],
    ['C0106', '人工智能导论', 2.5, 40, 4, 50, '周五 1-2节 教三401'],
    ['C0107', '离散数学', 3, 48, 2, 60, '周二 5-6节 教一101'],
  ];
  const courseIds = courses.map(([no, nm, credit, hours, tidx, cap, time]) =>
    insCourse.run(no, nm, credit, hours, teacherIds[tidx], cap, time).lastInsertRowid);

  // 选课记录
  const DAY = 15;
  studentIds.forEach((stu) => {
    const count = 2 + Math.floor(rand() * 3);
    const pool = [0, 1, 2, 3, 4, 5, 6].sort(() => rand() - 0.5).slice(0, count);
    pool.forEach((ci) => {
      const hasScore = rand() > 0.28;
      const score = hasScore ? 60 + Math.floor(rand() * 40) : null;
      const state = score == null ? 0 : (rand() > 0.12 ? 2 : 1);
      const time = `2026-12-${String(DAY + (rand() > 0.5 ? 1 : 0)).padStart(2, '0')} 0${rand() > 0.5 ? 9 : 8}:${rand() > 0.5 ? '20' : '45'}:00`;
      insEnroll.run(stu.id, courseIds[ci], time, score, gradePoint(score), state);
    });
  });

  // 同步已选人数
  db.exec(`UPDATE courses SET selected_num = (
    SELECT COUNT(*) FROM enrollments e WHERE e.course_id = courses.id)`);

  // 公告
  insNotice.run('2026-2027学年第一学期选课通知',
    '本轮选课时间为12月15日8:00至12月20日22:00，每人最多可选6门，选课结束后不再受理退选申请。',
    '张明', '2026-12-14 16:20:00');
  insNotice.run('期末成绩录入时间安排',
    '请各位任课教师在1月8日前完成成绩录入并提交审核，逾期系统将自动锁定录入入口。',
    '张明', '2026-12-10 09:05:00');
  insNotice.run('关于教学管理系统上线的通知',
    '系统已完成部署，原教务表格停止使用，学生信息与课程数据以系统为准。',
    '张明', '2026-12-01 10:00:00');

  return true;
}

initSchema();
const seeded = seedIfEmpty();
if (seeded) console.log('[db] 初始化示例数据完成:', DB_FILE);

module.exports = { db, hashPassword, verifyPassword, gradePoint, DB_FILE };
