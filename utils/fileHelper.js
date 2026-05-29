/**
 * JSON 文件读写工具
 * 所有数据以 JSON 格式存储在本地文件中
 */

const fs = require('fs');
const path = require('path');

/**
 * 从 JSON 文件读取数据
 * @param {string} filePath - 文件路径
 * @returns {any} 解析后的数据
 */
function readJSON(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

/**
 * 写入数据到 JSON 文件
 * @param {string} filePath - 文件路径
 * @param {any} data - 要写入的数据
 */
function writeJSON(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

module.exports = { readJSON, writeJSON };
