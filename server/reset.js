'use strict';
const fs = require('fs');
const path = require('path');
const file = process.env.DB_FILE || path.join(__dirname, 'data', 'tms.db');
['', '-wal', '-shm'].forEach(s => { try { fs.unlinkSync(file + s); } catch (e) {} });
console.log('已删除数据库文件，下次启动将重新初始化示例数据:', file);
