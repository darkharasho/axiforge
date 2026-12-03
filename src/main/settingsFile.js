const { ipcMain, dialog } = require("electron");
const fs = require("node:fs/promises");
const { buildSettingsExport, parseSettingsImport } = require("./settingsBackup");

// Settings backup export/import. Same window-getter pattern as axicodeFile.js
// so dialogs parent to the current main window. `onImported` lets the caller
// react to changed settings (e.g. re-check Discord access).
function registerSettingsFileHandlers(getWin, store, { onImported } = {}) {
  function currentWindow() {
    const win = getWin();
    return win && !win.isDestroyed() ? win : undefined;
  }

  ipcMain.handle("settings-file:export", async () => {
    const now = new Date();
    const stamp = now.toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(currentWindow(), {
      title: "Export Settings",
      defaultPath: `axiforge-settings-${stamp}.json`,
      filters: [{ name: "AxiForge Settings", extensions: ["json"] }],
    });
    if (canceled || !filePath) return { cancelled: true };

    try {
      const payload = buildSettingsExport(await store.getAllSettings(), now);
      await fs.writeFile(filePath, JSON.stringify(payload, null, 2), "utf8");
      return { success: true, filePath };
    } catch (err) {
      return { error: err.message };
    }
  });

  ipcMain.handle("settings-file:import", async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(currentWindow(), {
      title: "Import Settings",
      filters: [{ name: "AxiForge Settings", extensions: ["json"] }],
      properties: ["openFile"],
    });
    if (canceled || filePaths.length === 0) return { cancelled: true };

    try {
      const settings = parseSettingsImport(await fs.readFile(filePaths[0], "utf8"));
      await store.mergeSettings(settings);
      onImported?.();
      return { success: true, count: Object.keys(settings).length };
    } catch (err) {
      return { error: err.message };
    }
  });
}

module.exports = { registerSettingsFileHandlers };
