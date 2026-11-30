const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const { AppError } = require('../middleware/errorHandler');

/**
 * Converts array of objects into standard CSV text
 * and optionally writes to local storage directory.
 */
function convertToCSV(data, fields = null) {
  if (!Array.isArray(data) || data.length === 0) {
    return fields ? fields.join(',') + '\n' : '';
  }

  const keys = fields || Object.keys(data[0]);
  const header = keys.map(k => `"${k}"`).join(',');

  const rows = data.map(row => {
    return keys.map(k => {
      let val = row[k];
      if (val === null || val === undefined) {
        return '""';
      }
      if (val instanceof Date) {
        val = val.toISOString();
      } else if (typeof val === 'object') {
        val = JSON.stringify(val);
      }
      // Escape double quotes
      const stringVal = String(val).replace(/"/g, '""');
      return `"${stringVal}"`;
    }).join(',');
  });

  return [header, ...rows].join('\n');
}

/**
 * Saves CSV content to file system in storage directory with path traversal protection
 */
function saveCSVToFile(filename, csvContent) {
  const dir = path.resolve(env.STORAGE_DIR);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Prevent path traversal: extract pure basename and sanitize illegal characters
  const baseName = path.basename(filename).replace(/[^a-zA-Z0-9_\-\.]/g, '_');
  if (!baseName || baseName === '.' || baseName === '..') {
    throw new AppError('Invalid filename provided', 400, 'INVALID_FILENAME');
  }

  const filePath = path.resolve(dir, baseName);

  // Verification: ensure resolved path is strictly within the intended storage directory
  if (!filePath.startsWith(dir)) {
    throw new AppError('Path traversal attempt detected', 400, 'PATH_TRAVERSAL_DETECTED');
  }

  fs.writeFileSync(filePath, csvContent, 'utf8');
  return filePath;
}

module.exports = {
  convertToCSV,
  saveCSVToFile
};
