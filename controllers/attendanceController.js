/**
 * 考勤记录控制器
 * 处理考勤的增删改查、工时计算、月度汇总
 */

const crypto = require('crypto');
const path = require('path');
const { readJSON, writeJSON } = require('../utils/fileHelper');

const DATA_FILE = path.join(__dirname, '..', 'data', 'attendance.json');

/* ========== 时间计算工具 ========== */

/**
 * 将 "HH:mm" 格式的时间转换为小时数（小数）
 * @param {string} timeStr - 如 "08:30"
 * @returns {number} 小时数，如 8.5
 */
function parseTimeToHours(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return h + m / 60;
}

/**
 * 计算实际工时
 * 支持跨夜班次（如 22:00-06:00）
 * @param {string} clockIn - 上班时间 "HH:mm"
 * @param {string} clockOut - 下班时间 "HH:mm"
 * @param {number} breakDuration - 休息时长（小时）
 * @returns {number} 实际工时（小时）
 */
function calculateDuration(clockIn, clockOut, breakDuration) {
  let start = parseTimeToHours(clockIn);
  let end = parseTimeToHours(clockOut);
  // 跨夜处理：如果下班时间 <= 上班时间，加24小时
  if (end <= start) end += 24;
  const total = end - start - breakDuration;
  return Math.round(Math.max(0, total) * 100) / 100;
}

/**
 * 计算一条考勤记录的工时详情
 */
function calculateWorkHours(record) {
  const totalHours = calculateDuration(record.clockIn, record.clockOut, record.breakDuration);

  // 从薪资配置读取标准工时（临时从配置获取，仅用于计算）
  // 这里仅做纯计算，不依赖外部配置，调用方传入标准工时
  return { totalHours };
}

/* ========== 控制器方法 ========== */

/**
 * 获取考勤记录列表
 * 支持按年月筛选：?year=2026&month=5
 */
function getRecords(req, res) {
  try {
    let records = readJSON(DATA_FILE);
    const { year, month } = req.query;

    if (year && month) {
      const prefix = `${year}-${String(Number(month)).padStart(2, '0')}`;
      records = records.filter(r => r.date.startsWith(prefix));
    }

    // 按日期倒序排列（最新的在前）
    records.sort((a, b) => b.date.localeCompare(a.date) || b.clockIn.localeCompare(a.clockIn));

    res.json({ success: true, data: records, total: records.length });
  } catch (err) {
    res.status(500).json({ success: false, message: '读取考勤记录失败', error: err.message });
  }
}

/**
 * 获取单条考勤记录
 */
function getRecordById(req, res) {
  try {
    const records = readJSON(DATA_FILE);
    const record = records.find(r => r.id === req.params.id);
    if (!record) {
      return res.status(404).json({ success: false, message: '记录不存在' });
    }
    res.json({ success: true, data: record });
  } catch (err) {
    res.status(500).json({ success: false, message: '查询失败', error: err.message });
  }
}

/**
 * 添加考勤记录（打卡）
 * 自动计算工时
 *
 * 请求体示例（白班）：
 * {
 *   "date": "2026-05-27",
 *   "shiftType": "day",
 *   "clockIn": "08:30",
 *   "clockOut": "18:00",
 *   "breakDuration": 1.0,
 *   "note": "正常上班"
 * }
 *
 * 请求体示例（夜班）：
 * {
 *   "date": "2026-05-27",
 *   "shiftType": "night",
 *   "clockIn": "22:00",
 *   "clockOut": "06:00",
 *   "breakDuration": 0.5,
 *   "note": "夜班"
 * }
 */
function createRecord(req, res) {
  try {
    const { date, shiftType, clockIn, clockOut, breakDuration, note } = req.body;

    // 参数校验
    if (!date || !shiftType || !clockIn || !clockOut) {
      return res.status(400).json({
        success: false,
        message: '缺少必填字段：date, shiftType, clockIn, clockOut'
      });
    }
    if (!['day', 'night'].includes(shiftType)) {
      return res.status(400).json({ success: false, message: 'shiftType 必须为 day 或 night' });
    }

    const finalBreak = breakDuration !== undefined ? Number(breakDuration) : (shiftType === 'day' ? 1.0 : 0.5);
    const totalHours = calculateDuration(clockIn, clockOut, finalBreak);

    const newRecord = {
      id: crypto.randomUUID(),
      date,
      shiftType,
      clockIn,
      clockOut,
      breakDuration: finalBreak,
      totalHours,
      normalHours: null,    // 由薪资计算时根据当月配置动态分配
      overtimeHours: null,  // 同上
      note: note || '',
      status: 'normal',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const records = readJSON(DATA_FILE);
    records.push(newRecord);
    writeJSON(DATA_FILE, records);

    res.status(201).json({ success: true, message: '考勤记录添加成功', data: newRecord });
  } catch (err) {
    res.status(500).json({ success: false, message: '添加失败', error: err.message });
  }
}

/**
 * 修改考勤记录（补卡/修正）
 * 自动重新计算工时
 */
function updateRecord(req, res) {
  try {
    const records = readJSON(DATA_FILE);
    const idx = records.findIndex(r => r.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: '记录不存在' });
    }

    const { date, shiftType, clockIn, clockOut, breakDuration, note } = req.body;

    const record = records[idx];
    if (date !== undefined) record.date = date;
    if (shiftType !== undefined) {
      if (!['day', 'night'].includes(shiftType)) {
        return res.status(400).json({ success: false, message: 'shiftType 必须为 day 或 night' });
      }
      record.shiftType = shiftType;
    }
    if (clockIn !== undefined) record.clockIn = clockIn;
    if (clockOut !== undefined) record.clockOut = clockOut;
    if (breakDuration !== undefined) record.breakDuration = Number(breakDuration);
    if (note !== undefined) record.note = note;

    // 重新计算工时
    record.totalHours = calculateDuration(record.clockIn, record.clockOut, record.breakDuration);
    record.normalHours = null;
    record.overtimeHours = null;
    record.status = 'corrected';
    record.updatedAt = new Date().toISOString();

    records[idx] = record;
    writeJSON(DATA_FILE, records);

    res.json({ success: true, message: '考勤记录已更新', data: record });
  } catch (err) {
    res.status(500).json({ success: false, message: '更新失败', error: err.message });
  }
}

/**
 * 删除考勤记录
 */
function deleteRecord(req, res) {
  try {
    const records = readJSON(DATA_FILE);
    const idx = records.findIndex(r => r.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: '记录不存在' });
    }
    const deleted = records.splice(idx, 1)[0];
    writeJSON(DATA_FILE, records);
    res.json({ success: true, message: '考勤记录已删除', data: deleted });
  } catch (err) {
    res.status(500).json({ success: false, message: '删除失败', error: err.message });
  }
}

/**
 * 获取月度考勤汇总
 * GET /api/attendance/summary/2026/5
 */
function getMonthlySummary(req, res) {
  try {
    const year = parseInt(req.params.year);
    const month = parseInt(req.params.month);
    const prefix = `${year}-${String(month).padStart(2, '0')}`;

    const records = readJSON(DATA_FILE).filter(r => r.date.startsWith(prefix));

    // 从薪资配置读取标准工时
    const configPath = path.join(__dirname, '..', 'data', 'salary-config.json');
    const config = readJSON(configPath);

    let totalHours = 0;
    let dayShiftCount = 0;
    let nightShiftCount = 0;
    let dayNormalHours = 0;
    let dayOvertimeHours = 0;
    let nightNormalHours = 0;
    let nightOvertimeHours = 0;

    records.forEach(r => {
      totalHours += r.totalHours;
      if (r.shiftType === 'day') {
        dayShiftCount++;
        const normal = Math.min(config.standardDayHours, r.totalHours);
        const overtime = Math.round((r.totalHours - normal) * 100) / 100;
        dayNormalHours += Math.max(0, normal);
        dayOvertimeHours += Math.max(0, overtime);
      } else {
        nightShiftCount++;
        const normal = Math.min(config.standardNightHours, r.totalHours);
        const overtime = Math.round((r.totalHours - normal) * 100) / 100;
        nightNormalHours += Math.max(0, normal);
        nightOvertimeHours += Math.max(0, overtime);
      }
    });

    // 四舍五入保留两位小数
    dayNormalHours = Math.round(dayNormalHours * 100) / 100;
    dayOvertimeHours = Math.round(dayOvertimeHours * 100) / 100;
    nightNormalHours = Math.round(nightNormalHours * 100) / 100;
    nightOvertimeHours = Math.round(nightOvertimeHours * 100) / 100;
    totalHours = Math.round(totalHours * 100) / 100;

    res.json({
      success: true,
      data: {
        yearMonth: `${year}-${String(month).padStart(2, '0')}`,
        workDays: records.length,
        dayShiftCount,
        nightShiftCount,
        totalHours,
        dayNormalHours,
        dayOvertimeHours,
        nightNormalHours,
        nightOvertimeHours,
        records
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: '统计失败', error: err.message });
  }
}

module.exports = {
  getRecords,
  getRecordById,
  createRecord,
  updateRecord,
  deleteRecord,
  getMonthlySummary
};
