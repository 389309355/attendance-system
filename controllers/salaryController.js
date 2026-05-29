/**
 * 薪资计算控制器
 * 管理薪资配置、月度工资计算、历史查询
 */

const path = require('path');
const { readJSON, writeJSON } = require('../utils/fileHelper');

const CONFIG_FILE = path.join(__dirname, '..', 'data', 'salary-config.json');
const ATTENDANCE_FILE = path.join(__dirname, '..', 'data', 'attendance.json');

/**
 * 读取薪资配置
 * GET /api/salary/config
 */
function getConfig(req, res) {
  try {
    const config = readJSON(CONFIG_FILE);
    res.json({ success: true, data: config });
  } catch (err) {
    res.status(500).json({ success: false, message: '读取配置失败', error: err.message });
  }
}

/**
 * 更新薪资配置
 * PUT /api/salary/config
 *
 * 请求体示例（只传需要修改的字段）：
 * {
 *   "baseSalary": 5500,
 *   "dayRate": 30.00,
 *   "socialInsurance": 600
 * }
 */
function updateConfig(req, res) {
  try {
    const config = readJSON(CONFIG_FILE);
    const allowedFields = [
      'baseSalary', 'dayRate', 'nightRate', 'overtimeMultiplier',
      'socialInsurance', 'housingFund',
      'standardDayHours', 'standardNightHours',
      'defaultDayBreak', 'defaultNightBreak'
    ];

    let changed = false;
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        config[field] = Number(req.body[field]);
        changed = true;
      }
    });

    if (!changed) {
      return res.status(400).json({ success: false, message: '未提供有效的配置字段' });
    }

    writeJSON(CONFIG_FILE, config);
    res.json({ success: true, message: '薪资配置已更新', data: config });
  } catch (err) {
    res.status(500).json({ success: false, message: '更新配置失败', error: err.message });
  }
}

/**
 * 计算指定月份的工资
 * GET /api/salary/calculate/2026/5
 *
 * 计算逻辑：
 *   应发工资 = 底薪 + 白班加班费 + 夜班正常工时工资 + 夜班加班费
 *   实发工资 = 应发工资 - 社保 - 公积金
 *
 *   其中：
 *   - 白班标准工时由底薪覆盖，超出部分算加班
 *   - 夜班全部工时均按夜班时薪计算（含夜班津贴）
 *   - 加班费 = 加班工时 × 对应时薪 × 加班倍率
 */
function calculateSalary(req, res) {
  try {
    const year = parseInt(req.params.year);
    const month = parseInt(req.params.month);
    const prefix = `${year}-${String(month).padStart(2, '0')}`;

    const config = readJSON(CONFIG_FILE);
    const records = readJSON(ATTENDANCE_FILE).filter(r => r.date.startsWith(prefix));

    if (records.length === 0) {
      return res.json({
        success: true,
        message: '当月无考勤记录',
        data: {
          yearMonth: prefix,
          attendanceSummary: null,
          salaryDetails: {
            basePay: config.baseSalary,
            grossPay: 0,
            deductions: 0,
            netPay: 0
          }
        }
      });
    }

    /* ===== 统计工时 ===== */
    let dayShiftCount = 0;
    let nightShiftCount = 0;
    let totalHours = 0;
    let dayNormalHours = 0;
    let dayOvertimeHours = 0;
    let nightNormalHours = 0;
    let nightOvertimeHours = 0;

    records.forEach(r => {
      totalHours += r.totalHours;
      if (r.shiftType === 'day') {
        dayShiftCount++;
        const normal = Math.min(config.standardDayHours, r.totalHours);
        const overtime = r.totalHours - normal;
        dayNormalHours += Math.max(0, normal);
        dayOvertimeHours += Math.max(0, overtime);
      } else {
        nightShiftCount++;
        const normal = Math.min(config.standardNightHours, r.totalHours);
        const overtime = r.totalHours - normal;
        nightNormalHours += Math.max(0, normal);
        nightOvertimeHours += Math.max(0, overtime);
      }
    });

    // 保留两位小数
    const round2 = (v) => Math.round(v * 100) / 100;
    dayNormalHours = round2(dayNormalHours);
    dayOvertimeHours = round2(dayOvertimeHours);
    nightNormalHours = round2(nightNormalHours);
    nightOvertimeHours = round2(nightOvertimeHours);
    totalHours = round2(totalHours);

    /* ===== 计算薪资 ===== */
    const dayOvertimePay = round2(dayOvertimeHours * config.dayRate * config.overtimeMultiplier);
    const nightNormalPay = round2(nightNormalHours * config.nightRate);
    const nightOvertimePay = round2(nightOvertimeHours * config.nightRate * config.overtimeMultiplier);
    const grossPay = round2(config.baseSalary + dayOvertimePay + nightNormalPay + nightOvertimePay);
    const deductions = round2(config.socialInsurance + config.housingFund);
    const netPay = round2(grossPay - deductions);

    res.json({
      success: true,
      data: {
        yearMonth: prefix,
        calculateAt: new Date().toISOString(),
        config: {
          baseSalary: config.baseSalary,
          dayRate: config.dayRate,
          nightRate: config.nightRate,
          overtimeMultiplier: config.overtimeMultiplier,
          socialInsurance: config.socialInsurance,
          housingFund: config.housingFund,
          standardDayHours: config.standardDayHours,
          standardNightHours: config.standardNightHours
        },
        attendanceSummary: {
          workDays: records.length,
          dayShiftCount,
          nightShiftCount,
          totalHours,
          dayNormalHours,
          dayOvertimeHours,
          nightNormalHours,
          nightOvertimeHours
        },
        salaryDetails: {
          basePay: config.baseSalary,
          dayOvertimePay,
          nightNormalPay,
          nightOvertimePay,
          grossPay,
          socialInsurance: config.socialInsurance,
          housingFund: config.housingFund,
          deductions,
          netPay
        }
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: '薪资计算失败', error: err.message });
  }
}

module.exports = { getConfig, updateConfig, calculateSalary };
