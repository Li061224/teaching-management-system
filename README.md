# 高校教学管理系统（Teaching Management System）

《软件工程》课程设计配套的可运行系统：**Express + SQLite 后端 REST API + 原生 JS 单页前端**，含管理员 / 教师 / 学生三种角色的完整业务闭环。

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Li061224/teaching-management-system)

> 点上面的按钮即可一键部署到自己的 Vercel 账号，拿到公网演示地址。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | 原生 HTML / CSS / JavaScript（无构建、无框架，hash 路由 SPA） |
| 后端 | Node.js 22 + Express 4，JWT 风格 HMAC Token 鉴权，scrypt 密码哈希 |
| 数据库 | SQLite（Node 内置 `node:sqlite`），7 张表 + 索引 + 外键 |
| 部署 | 本地直跑 / Vercel Serverless（`api/index.js` + `vercel.json`） |

## 快速运行

```bash
# 1. 安装依赖（只有 express 一个）
npm install

# 2. 启动（首次自动建表并写入示例数据）
npm start
```

浏览器打开 <http://localhost:3000>。

> 需要 Node.js ≥ 22.5（`node:sqlite` 依赖）。`npm run reset` 可清空并重建演示数据。

## 演示账号

| 角色 | 用户名 | 密码 | 说明 |
| --- | --- | --- | --- |
| 管理员 | `admin` | `123456` | 张明，系统全部管理权限 |
| 教师 | `T1001`（至 `T1005`） | `123456` | 李国强等，授课与成绩录入 |
| 学生 | `20231001`（至 `20231048`） | `123456` | 赵晨曦等，选课与查成绩 |

登录页底部有一键填充按钮，无需手动输入。

## 功能清单

**管理员**
- 工作台：学生/教师/课程/待审核成绩统计，课程选课率排行，最新公告
- 学生管理：分页、按学号/姓名/班级搜索、新增、编辑、删除（有选课记录时拒绝删除）
- 教师管理：增删改查，自动统计授课门数
- 课程管理：课程号/学分/学时/任课教师/容量/上课时间/开课状态
- 选课情况：按课程筛选全部选课记录
- 成绩管理：审核教师提交的成绩，审核通过后学生可见
- 通知公告：发布 / 删除

**教师**
- 工作台：我的课程、选课人次、待录入/已录入成绩
- 我的课程：授课班学生名单
- 成绩录入：按课程录入 0–100 分，自动换算绩点与等级，一键提交审核（已审核的只读）
- 通知公告

**学生**
- 工作台：已选门数、已获学分、平均绩点、课表速览
- 在线选课：课程卡片、选课率进度条，校验**名额已满 / 重复选课 / 时间冲突 / 超过 6 门上限**
- 我的课表：周次 × 节次网格 + 课程清单
- 我的成绩：审核通过后公布，未审核显示“待公布”
- 通知公告

## 目录结构

```
teaching-system/
├── api/index.js          # Vercel Serverless 入口
├── server/
│   ├── app.js            # Express 应用与全部 REST 路由
│   ├── db.js             # 数据库连接、建表、密码哈希、绩点换算、示例数据
│   ├── index.js          # 本地启动（端口 3000）
│   └── reset.js          # 重置数据库
├── public/               # 前端（index.html / styles.css / app.js）
├── sql/schema.sql        # 建表 DDL（可单独阅读/迁移 MySQL）
├── vercel.json
└── package.json
```

## REST API

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | 公开 | 登录，返回 token |
| GET | `/api/me` | 登录 | 当前用户信息 |
| GET | `/api/overview` | 登录 | 分角色工作台统计 |
| GET/POST | `/api/students` | 管理员 | 学生列表（分页/搜索）、新增 |
| PUT/DELETE | `/api/students/:id` | 管理员 | 修改、删除 |
| GET/POST | `/api/teachers` | 管理员 | 教师列表、新增 |
| PUT/DELETE | `/api/teachers/:id` | 管理员 | 修改、删除 |
| GET | `/api/courses` | 登录 | 课程列表（含已选人数与教师名） |
| GET | `/api/courses/mine` | 教师 | 我的授课课程 |
| GET | `/api/courses/open` | 学生 | 可选课程（含是否已选） |
| POST/PUT/DELETE | `/api/courses[/:id]` | 管理员 | 课程维护 |
| GET | `/api/enrollments` | 管理员 | 选课记录 |
| POST | `/api/enrollments` | 学生 | 选课（容量/重复/冲突/上限校验，事务内写） |
| DELETE | `/api/enrollments/:id` | 学生 | 退选（成绩已发布不可退） |
| GET | `/api/scores` | 登录 | 学生看自己、教师看自己课程、管理员看全部 |
| PUT | `/api/scores/:id` | 教师 | 录入/修改成绩（自动算绩点等级） |
| POST | `/api/scores/submit` | 教师 | 提交本课程成绩进入审核 |
| POST | `/api/scores/audit/:id` | 管理员 | 审核通过 |
| GET/POST/DELETE | `/api/notices[/:id]` | 登录/管理员 | 公告查询、发布、删除 |

统一响应格式：成功 `{"code":0,"data":...}`，失败 `{"code":4xx,"message":"..."}`。

## 数据库

`users`（账号与角色）、`students`、`teachers`、`courses`、`enrollments`（选课 + 成绩 + 审核状态）、`notices`、`logs`（操作日志）。字段定义见 `sql/schema.sql`。

绩点换算：90→4.0，85→3.5，80→3.0，75→2.5，70→2.0，65→1.5，60→1.0，其余 0。

## 部署到 Vercel

```bash
npm i -g vercel
vercel login
vercel --prod
```

`vercel.json` 已将 `/api/*` 重写到 `api/index.js` 函数，静态资源走 `public/`。
Serverless 环境下 SQLite 文件写入 `/tmp`（由 `DB_FILE` 环境变量控制），冷启动会重新播种示例数据——演示足够，正式使用请替换为云数据库。

## 可选环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PORT` | 3000 | 本地监听端口 |
| `TOKEN_SECRET` | `tms-dev-secret-2026` | Token 签名密钥，正式环境务必修改 |
| `DB_FILE` | `server/data/tms.db` | SQLite 文件路径 |
