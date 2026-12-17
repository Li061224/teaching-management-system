'use strict';
const app = require('./app');
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`高校教学管理系统已启动: http://localhost:${PORT}`);
  console.log('演示账号：admin / T1001 / 20231001，密码均为 123456');
});
