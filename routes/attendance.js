/**
 * 考勤记录路由
 * 提供考勤打卡、补卡、查询、删除等 RESTful API
 */

const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/attendanceController');

// 获取考勤记录列表（支持按年月筛选）
router.get('/', ctrl.getRecords);

// 获取单条考勤记录
router.get('/:id', ctrl.getRecordById);

// 添加考勤记录（打卡）
router.post('/', ctrl.createRecord);

// 修改考勤记录（补卡/修正）
router.put('/:id', ctrl.updateRecord);

// 删除考勤记录
router.delete('/:id', ctrl.deleteRecord);

// 获取月度考勤汇总
router.get('/summary/:year/:month', ctrl.getMonthlySummary);

module.exports = router;
