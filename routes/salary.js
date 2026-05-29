/**
 * 薪资管理路由
 * 提供薪资配置管理和月度工资计算 API
 */

const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/salaryController');

// 获取薪资配置
router.get('/config', ctrl.getConfig);

// 更新薪资配置
router.put('/config', ctrl.updateConfig);

// 计算指定月份的工资
router.get('/calculate/:year/:month', ctrl.calculateSalary);

module.exports = router;
