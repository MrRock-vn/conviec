const env = require('../../config/env');
const localStorage = require('./localStorage');
const googleDriveStorage = require('./googleDriveStorage');

function getDriver(providerName = env.storageDriver) {
  return providerName === 'gdrive' ? googleDriveStorage : localStorage;
}

function getActiveProvider() {
  return env.storageDriver;
}

async function saveEncryptedBlob(storageKey, encryptedBuffer) {
  const driver = getDriver(env.storageDriver);
  return driver.saveBlob(storageKey, encryptedBuffer);
}

async function readEncryptedBlob({ storageKey, storageProvider = 'local', storageFileId = null }) {
  const driver = getDriver(storageProvider || 'local');
  return driver.readBlob(storageKey, storageFileId);
}

async function deleteEncryptedBlob({ storageKey, storageProvider = 'local', storageFileId = null }) {
  const driver = getDriver(storageProvider || 'local');
  return driver.deleteBlob(storageKey, storageFileId);
}

async function checkStorageHealth() {
  const driver = getDriver(env.storageDriver);
  return driver.checkHealth();
}

module.exports = {
  getActiveProvider,
  saveEncryptedBlob,
  readEncryptedBlob,
  deleteEncryptedBlob,
  checkStorageHealth,
};
