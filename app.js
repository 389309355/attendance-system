/**
 * 个人考勤工资管理系统 - 入口文件
 *
 * 启动方式：
 *   npm start        # 生产模式
 *   npm run dev      # 开发模式（文件修改自动重启）
 *
 * 默认监听端口：3000（可通过环境变量 PORT 修改）
 * 所有 API 返回 JSON 格式：{ success: true/false, data: {...}, message: "..." }
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

/* ===== 中间件 ===== */
app.use(cors());
app.use(express.json());

/* ===== 启动时确保数据目录和初始文件存在 ===== */
const DATA_DIR = path.join(__dirname, 'data');
const INIT_FILES = {
  'attendance.json': '[]',
  'salary-config.json': JSON.stringify({
    baseSalary: 5000,
    dayRate: 28.74,
    nightRate: 35.00,
    overtimeMultiplier: 1.5,
    socialInsurance: 500,
    housingFund: 300,
    standardDayHours: 8,
    standardNightHours: 8,
    defaultDayBreak: 1.0,
    defaultNightBreak: 0.5
  }, null, 2)
};

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
Object.entries(INIT_FILES).forEach(([name, content]) => {
  const fp = path.join(DATA_DIR, name);
  if (!fs.existsSync(fp)) {
    fs.writeFileSync(fp, content, 'utf-8');
  }
});

/* ===== 静态文件服务（前端页面） ===== */
app.use(express.static(path.join(__dirname, 'public')));

/* ===== 注册路由 ===== */
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/salary', require('./routes/salary'));

/* ===== 根路径 → 前端页面 ===== */
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

/* ===== 全局错误处理 ===== */
app.use((err, req, res, next) => {
  console.error('[Error]', err.stack || err.message);
  res.status(500).json({ success: false, message: '服务器内部错误', error: err.message });
});

/* ===== 启动服务 ===== */
app.listen(PORT, () => {
  console.log(`┌──────────────────────────────────────────────┐`);
  console.log(`│  个人考勤工资管理系统已启动                    │`);
  console.log(`│  服务地址: http://localhost:${PORT}            │`);
  console.log(`│  接口文档: GET /                              │`);
  console.log(`└──────────────────────────────────────────────┘`);
});
