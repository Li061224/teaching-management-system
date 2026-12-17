-- =====================================================================
-- 高校教学管理系统 数据库结构（SQLite 方言，与 MySQL 版本字段一一对应）
-- =====================================================================

-- 用户表：统一登录账号，role 区分角色
CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  username    VARCHAR(20)  NOT NULL UNIQUE,
  password    VARCHAR(120) NOT NULL,          -- scrypt 哈希，格式 salt:hash
  role        VARCHAR(10)  NOT NULL,          -- admin / teacher / student
  name        VARCHAR(20)  NOT NULL,
  status      INTEGER      NOT NULL DEFAULT 1,-- 1 正常，0 冻结
  last_login  DATETIME,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 学生信息表
CREATE TABLE IF NOT EXISTS students (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER REFERENCES users(id),
  stu_no      VARCHAR(20) NOT NULL UNIQUE,
  name        VARCHAR(20) NOT NULL,
  gender      VARCHAR(2),
  class_name  VARCHAR(30),
  major       VARCHAR(30),
  college     VARCHAR(30),
  phone       VARCHAR(11),
  enroll_year INTEGER,
  status      INTEGER NOT NULL DEFAULT 1,      -- 1 正常，0 冻结
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 教师信息表
CREATE TABLE IF NOT EXISTS teachers (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER REFERENCES users(id),
  tea_no      VARCHAR(20) NOT NULL UNIQUE,
  name        VARCHAR(20) NOT NULL,
  title       VARCHAR(20),
  college     VARCHAR(30),
  phone       VARCHAR(11),
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 课程表
CREATE TABLE IF NOT EXISTS courses (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  course_no    VARCHAR(20) NOT NULL UNIQUE,
  course_name  VARCHAR(50) NOT NULL,
  credit       DECIMAL(3,1) NOT NULL DEFAULT 3,
  hours        INTEGER NOT NULL DEFAULT 48,
  teacher_id   INTEGER REFERENCES teachers(id),
  capacity     INTEGER NOT NULL DEFAULT 60,
  selected_num INTEGER NOT NULL DEFAULT 0,
  term         VARCHAR(20) DEFAULT '2026-2027-1',
  course_time  VARCHAR(40),
  status       INTEGER NOT NULL DEFAULT 1,     -- 0 未发布，1 选课中，2 已结束
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_courses_teacher ON courses(teacher_id);

-- 选课成绩表：选课与成绩共用
CREATE TABLE IF NOT EXISTS enrollments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  course_id   INTEGER NOT NULL REFERENCES courses(id)  ON DELETE CASCADE,
  select_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  score       DECIMAL(5,1),
  grade_point DECIMAL(2,1),
  status      INTEGER NOT NULL DEFAULT 0,      -- 0 已选，1 待审核，2 已审核
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (student_id, course_id)
);
CREATE INDEX IF NOT EXISTS idx_enroll_student ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enroll_course  ON enrollments(course_id);

-- 通知公告表
CREATE TABLE IF NOT EXISTS notices (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      VARCHAR(100) NOT NULL,
  content    TEXT,
  author     VARCHAR(20),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 操作日志表
CREATE TABLE IF NOT EXISTS logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  username   VARCHAR(20),
  action     VARCHAR(50),
  detail     VARCHAR(200),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
