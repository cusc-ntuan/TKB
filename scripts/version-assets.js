const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, '..', 'public', 'index.html');
const now = new Date();
const fallbackVersion = [
  String(now.getFullYear()),
  String(now.getMonth() + 1).padStart(2, '0'),
  String(now.getDate()).padStart(2, '0'),
].join('') + `.${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12)
  || process.env.VERCEL_DEPLOYMENT_ID
  || fallbackVersion;

const source = fs.readFileSync(indexPath, 'utf8');
const updated = source.replace(/([?&]v=)[^"&]+/g, `$1${version}`);

if (updated === source) {
  throw new Error('Không tìm thấy asset version trong public/index.html');
}

fs.writeFileSync(indexPath, updated);
console.log(`Asset version: ${version}`);