/**
 * =============================================================
 * 个人考勤工资管理系统 - 前端逻辑
 * 负责所有页面的数据加载、提交、更新和渲染
 * =============================================================
 */

// 后端 API 的基础路径
const API_BASE = '/api';

/* ================================
 *  通用工具函数
 * ================================ */

/**
 * 显示 Toast 消息提示
 * @param {string} message - 提示文字
 * @param {'success'|'error'} type - 提示类型
 */
function showToast(message, type) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast ' + type;
  // 3 秒后自动隐藏
  setTimeout(() => toast.classList.add('hidden'), 3000);
}

/**
 * 格式化数字，保留两位小数并添加元符号
 * @param {number} val - 数值
 * @returns {string} 格式化后的字符串
 */
function formatMoney(val) {
  return '¥' + (val || 0).toFixed(2);
}

/**
 * 获取当前年月的字符串表示，格式 "2026-05"
 * @returns {string}
 */
function getCurrentYearMonth() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return y + '-' + m;
}

/**
 * 从 "2026-05" 格式中提取年份和月份数字
 * @param {string} ym - 年月字符串
 * @returns {{ year: number, month: number }}
 */
function parseYearMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return { year: y, month: m };
}

/* ================================
 *  API 请求封装
 * ================================ */

/**
 * 通用 API 请求函数
 * @param {string} method - HTTP 方法
 * @param {string} url - 请求路径（相对于 API_BASE）
 * @param {object|null} body - 请求体（可选）
 * @returns {Promise<object>} 解析后的 JSON 响应
 */
async function apiRequest(method, url, body) {
  const options = {
    method,
    headers: { 'Content-Type': 'application/json' }
  };
  if (body) options.body = JSON.stringify(body);

  const res = await fetch(API_BASE + url, options);
  const data = await res.json();

  if (!data.success) {
    throw new Error(data.message || '请求失败');
  }
  return data;
}

/**
 * 获取考勤记录列表
 * @param {number} year - 年份
 * @param {number} month - 月份
 * @returns {Promise<Array>} 记录列表
 */
function fetchAttendance(year, month) {
  return apiRequest('GET', `/attendance?year=${year}&month=${month}`);
}

/**
 * 添加考勤记录
 * @param {object} record - 考勤数据
 * @returns {Promise<object>}
 */
function createAttendance(record) {
  return apiRequest('POST', '/attendance', record);
}

/**
 * 删除考勤记录
 * @param {string} id - 记录 ID
 * @returns {Promise<object>}
 */
function deleteAttendance(id) {
  return apiRequest('DELETE', `/attendance/${id}`);
}

/**
 * 获取考勤月度汇总
 * @param {number} year
 * @param {number} month
 * @returns {Promise<object>}
 */
function fetchAttendanceSummary(year, month) {
  return apiRequest('GET', `/attendance/summary/${year}/${month}`);
}

/**
 * 获取薪资配置
 * @returns {Promise<object>}
 */
function fetchSalaryConfig() {
  return apiRequest('GET', '/salary/config');
}

/**
 * 更新薪资配置
 * @param {object} config - 配置字段
 * @returns {Promise<object>}
 */
function updateSalaryConfig(config) {
  return apiRequest('PUT', '/salary/config', config);
}

/**
 * 计算某月工资
 * @param {number} year
 * @param {number} month
 * @returns {Promise<object>}
 */
function calculateSalary(year, month) {
  return apiRequest('GET', `/salary/calculate/${year}/${month}`);
}

/* ================================
 *  考勤记录管理
 * ================================ */

/** 当前正在查看的年月 */
let currentYearMonth = getCurrentYearMonth();

/**
 * 初始化考勤表单
 * - 设置日期默认值为今天
 * - 班次变化时自动调整默认休息时长
 */
function initAttendanceForm() {
  // 设置日期输入框默认值为今天
  document.getElementById('date').valueAsDate = new Date();

  // 班次切换时，更新默认休息时长
  document.getElementById('shiftType').addEventListener('change', function () {
    const breakInput = document.getElementById('breakDuration');
    if (this.value === 'day') {
      breakInput.value = '1.0';
    } else {
      breakInput.value = '0.5';
    }
  });

  // 表单提交
  document.getElementById('attendanceForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const formData = new FormData(this);
    const record = {
      date: formData.get('date'),
      shiftType: formData.get('shiftType'),
      clockIn: formData.get('clockIn'),
      clockOut: formData.get('clockOut'),
      breakDuration: parseFloat(formData.get('breakDuration')) || 0,
      note: formData.get('note') || ''
    };

    try {
      await createAttendance(record);
      showToast('考勤记录添加成功！', 'success');
      this.reset();
      document.getElementById('date').valueAsDate = new Date();
      // 刷新列表和报表
      loadAttendance();
      loadSalaryReport();
    } catch (err) {
      showToast('添加失败：' + err.message, 'error');
    }
  });
}

/**
 * 加载并渲染当月考勤记录列表
 */
async function loadAttendance() {
  const tbody = document.getElementById('attendanceBody');
  const empty = document.getElementById('emptyAttendance');
  const countBadge = document.getElementById('recordCount');

  try {
    const { year, month } = parseYearMonth(currentYearMonth);
    const res = await fetchAttendance(year, month);
    const records = res.data || [];

    // 更新记录条数
    countBadge.textContent = records.length + ' 条';

    if (records.length === 0) {
      // 空状态：隐藏表格，显示空提示
      tbody.innerHTML = '';
      empty.style.display = 'block';
      return;
    }

    // 有数据：隐藏空提示，渲染表格
    empty.style.display = 'none';
    tbody.innerHTML = records.map(r => buildAttendanceRow(r)).join('');
  } catch (err) {
    showToast('加载考勤记录失败：' + err.message, 'error');
  }
}

/**
 * 生成考勤记录表格行 HTML
 * @param {object} r - 单条考勤记录
 * @returns {string} HTML 字符串
 */
function buildAttendanceRow(r) {
  // 班次中文标签
  const shiftLabel = r.shiftType === 'day' ? '白班' : '夜班';
  const shiftClass = r.shiftType === 'day' ? 'shift-day' : 'shift-night';

  return `
    <tr>
      <td>${r.date}</td>
      <td><span class="shift-badge ${shiftClass}">${shiftLabel}</span></td>
      <td>${r.clockIn}</td>
      <td>${r.clockOut}</td>
      <td>${r.breakDuration}</td>
      <td><strong>${r.totalHours}</strong></td>
      <td>${r.note || '-'}</td>
      <td>
        <div class="action-btns">
          <button class="btn btn-sm btn-outline" onclick="confirmDelete('${r.id}', '${r.date}')">
            <i class="fas fa-trash"></i> 删除
          </button>
        </div>
      </td>
    </tr>
  `;
}

/* ================================
 *  删除确认对话框
 * ================================ */

/** 当前待删除的记录 ID */
let pendingDeleteId = null;

/**
 * 打开删除确认对话框
 * @param {string} id - 记录 ID
 * @param {string} date - 记录日期（用于显示）
 */
function confirmDelete(id, date) {
  pendingDeleteId = id;
  document.getElementById('deleteRecordInfo').textContent = date;
  document.getElementById('deleteModal').classList.remove('hidden');
  document.getElementById('confirmDeleteBtn').onclick = executeDelete;
}

/**
 * 关闭删除确认对话框
 */
function closeDeleteModal() {
  pendingDeleteId = null;
  document.getElementById('deleteModal').classList.add('hidden');
}

/**
 * 执行删除操作
 */
async function executeDelete() {
  if (!pendingDeleteId) return;

  try {
    await deleteAttendance(pendingDeleteId);
    showToast('考勤记录已删除', 'success');
    closeDeleteModal();
    loadAttendance();
    loadSalaryReport();
  } catch (err) {
    showToast('删除失败：' + err.message, 'error');
  }
}

/* ================================
 *  工资报表
 * ================================ */

/**
 * 加载并渲染当月工资报表
 */
async function loadSalaryReport() {
  const empty = document.getElementById('emptySalary');

  try {
    const { year, month } = parseYearMonth(currentYearMonth);
    const res = await calculateSalary(year, month);
    const d = res.data;

    if (!d.attendanceSummary || d.attendanceSummary.workDays === 0) {
      // 无考勤记录时显示空状态
      empty.style.display = 'block';
      document.getElementById('attendanceStats').style.display = 'none';
      document.getElementById('salaryDetails').style.display = 'none';
      document.querySelector('.chart-section').style.display = 'none';
      return;
    }

    // 有数据，显示各区域
    empty.style.display = 'none';
    document.getElementById('attendanceStats').style.display = 'grid';
    document.getElementById('salaryDetails').style.display = 'block';
    document.querySelector('.chart-section').style.display = 'block';

    // 渲染考勤统计
    const a = d.attendanceSummary;
    document.getElementById('statWorkDays').textContent = a.workDays + ' 天';
    document.getElementById('statDayCount').textContent = a.dayShiftCount + ' 天';
    document.getElementById('statNightCount').textContent = a.nightShiftCount + ' 天';
    document.getElementById('statTotalHours').textContent = a.totalHours + 'h';

    // 渲染工资明细
    const s = d.salaryDetails;
    document.getElementById('salBasePay').textContent = formatMoney(s.basePay);
    document.getElementById('salDayOvertime').textContent = formatMoney(s.dayOvertimePay);
    document.getElementById('salNightNormal').textContent = formatMoney(s.nightNormalPay);
    document.getElementById('salNightOvertime').textContent = formatMoney(s.nightOvertimePay);
    document.getElementById('salGrossPay').textContent = formatMoney(s.grossPay);
    document.getElementById('salSocial').textContent = '-' + formatMoney(s.socialInsurance);
    document.getElementById('salHousing').textContent = '-' + formatMoney(s.housingFund);
    document.getElementById('salNetPay').textContent = formatMoney(s.netPay);

    // 渲染工时分布条形图
    const maxH = Math.max(
      a.dayNormalHours || 0,
      a.dayOvertimeHours || 0,
      a.nightNormalHours || 0,
      a.nightOvertimeHours || 0,
      1 // 避免除以零
    );
    renderBar('barDayNormal', a.dayNormalHours, maxH, '#42a5f5');
    renderBar('barDayOvertime', a.dayOvertimeHours, maxH, '#ffa726');
    renderBar('barNightNormal', a.nightNormalHours, maxH, '#ab47bc');
    renderBar('barNightOvertime', a.nightOvertimeHours, maxH, '#ef5350');
  } catch (err) {
    showToast('加载工资报表失败：' + err.message, 'error');
  }
}

/**
 * 渲染单条条形图
 * @param {string} elementId - 容器元素 ID
 * @param {number} value - 当前值
 * @param {number} maxValue - 最大值（用于计算百分比）
 * @param {string} color - 填充颜色
 */
function renderBar(elementId, value, maxValue, color) {
  const wrapper = document.getElementById(elementId);
  if (!wrapper) return;

  const fill = wrapper.querySelector('.bar-fill');
  const valEl = wrapper.querySelector('.bar-value');
  const pct = maxValue > 0 ? (value / maxValue) * 100 : 0;

  fill.style.width = Math.min(pct, 100) + '%';
  fill.style.background = color;
  valEl.textContent = (value || 0).toFixed(1) + 'h';
}

/* ================================
 *  薪资配置管理
 * ================================ */

/**
 * 加载当前薪资配置到表单
 */
async function loadConfig() {
  try {
    const res = await fetchSalaryConfig();
    const cfg = res.data;

    document.getElementById('baseSalary').value = cfg.baseSalary;
    document.getElementById('dayRate').value = cfg.dayRate;
    document.getElementById('nightRate').value = cfg.nightRate;
    document.getElementById('overtimeMultiplier').value = cfg.overtimeMultiplier;
    document.getElementById('standardDayHours').value = cfg.standardDayHours;
    document.getElementById('standardNightHours').value = cfg.standardNightHours;
    document.getElementById('socialInsurance').value = cfg.socialInsurance;
    document.getElementById('housingFund').value = cfg.housingFund;
    document.getElementById('defaultDayBreak').value = cfg.defaultDayBreak;
    document.getElementById('defaultNightBreak').value = cfg.defaultNightBreak;
  } catch (err) {
    showToast('加载薪资配置失败：' + err.message, 'error');
  }
}

/**
 * 初始化薪资配置表单提交
 */
function initConfigForm() {
  document.getElementById('configForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const formData = new FormData(this);
    const config = {};

    // 收集所有数字类型的配置字段
    const fields = [
      'baseSalary', 'dayRate', 'nightRate', 'overtimeMultiplier',
      'standardDayHours', 'standardNightHours',
      'socialInsurance', 'housingFund',
      'defaultDayBreak', 'defaultNightBreak'
    ];
    fields.forEach(f => {
      config[f] = parseFloat(formData.get(f)) || 0;
    });

    try {
      await updateSalaryConfig(config);
      showToast('薪资配置已保存！', 'success');

      // 显示"已保存"徽章 2 秒
      const badge = document.getElementById('configSaved');
      badge.style.display = 'inline-block';
      setTimeout(() => { badge.style.display = 'none'; }, 2000);

      // 重新计算工资报表
      loadSalaryReport();
    } catch (err) {
      showToast('保存配置失败：' + err.message, 'error');
    }
  });
}

/* ================================
 *  页面初始化
 * ================================ */

/**
 * 页面加载完成后的初始化入口
 */
document.addEventListener('DOMContentLoaded', function () {
  // 初始化考勤表单（含提交事件绑定）
  initAttendanceForm();
  // 初始化薪资配置表单
  initConfigForm();

  // 加载当月考勤列表
  loadAttendance();
  // 加载当月的工资报表
  loadSalaryReport();
  // 加载薪资配置到表单
  loadConfig();
});
