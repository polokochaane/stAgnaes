const fs = require("fs");
const path = require("path");

const ASSETS_BOOKS_DIR = path.join(__dirname, "assets", "books");
const STAGED_BOOKS_DIR = path.join(__dirname, "storage", "staged_books");

fs.mkdirSync(STAGED_BOOKS_DIR, { recursive: true });

function inferAssetFileName(resource) {
  if (resource.asset_filename && resource.asset_filename.trim()) {
    return path.basename(resource.asset_filename.trim());
  }
  const combined = `${resource.name || ""} ${resource.notes || ""}`.toLowerCase();
  if (combined.includes("chem") || (combined.includes("shinglee") && !combined.includes("math"))) {
    return "chemistry_shinglee_topical.pdf";
  }
  if (combined.includes("math")) {
    return "mathematics_shinglee_topical.pdf";
  }
  if (combined.includes("account") || combined.includes("frank wood")) {
    return "business_accounting_frank_wood_v1.pdf";
  }
  if (combined.includes("phys")) {
    return "physics_textbook.pdf";
  }
  return null;
}

function stageBookForBorrow(resource, userNumber, logId) {
  const assetName = inferAssetFileName(resource);
  if (!assetName) return null;

  const sourcePath = path.join(ASSETS_BOOKS_DIR, assetName);
  if (!fs.existsSync(sourcePath)) return null;

  const safeUser = String(userNumber || "user").replace(/[^a-zA-Z0-9_-]/g, "_");
  const stagedKey = `loan_${logId}_${safeUser}_${assetName}`;
  const destPath = path.join(STAGED_BOOKS_DIR, stagedKey);

  fs.copyFileSync(sourcePath, destPath);
  return stagedKey;
}

function getStagedFilePath(stagedKey) {
  if (!stagedKey) return null;
  const cleanKey = path.basename(stagedKey);
  const fullPath = path.join(STAGED_BOOKS_DIR, cleanKey);
  if (!fullPath.startsWith(STAGED_BOOKS_DIR)) return null;
  return fs.existsSync(fullPath) ? fullPath : null;
}

function deleteStagedBook(stagedKey) {
  if (!stagedKey) return false;
  const cleanKey = path.basename(stagedKey);
  const fullPath = path.join(STAGED_BOOKS_DIR, cleanKey);
  if (!fullPath.startsWith(STAGED_BOOKS_DIR)) return false;
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
    return true;
  }
  return false;
}

function deleteAllStagedForResourceUser(resourceId, userNumber, logs) {
  let deleted = 0;
  for (const row of logs) {
    if (
      Number(row.resource_id) === Number(resourceId) &&
      String(row.user_number).toLowerCase() === String(userNumber).toLowerCase() &&
      row.staged_file_key
    ) {
      if (deleteStagedBook(row.staged_file_key)) {
        deleted += 1;
      }
    }
  }
  return deleted;
}

module.exports = {
  inferAssetFileName,
  stageBookForBorrow,
  getStagedFilePath,
  deleteStagedBook,
  deleteAllStagedForResourceUser
};