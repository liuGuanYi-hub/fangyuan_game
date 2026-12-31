/* 蛊真人：春秋重来 2.0 — 本地存档（独立命名空间，不读写旧版 gzr_best_score） */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  var SAVE_KEY = 'fyg2_save_v1';
  var ARCHIVE_KEY = 'fyg2_archive_v1';
  var SETTINGS_KEY = 'fyg2_settings_v1';

  function read(key) {
    try {
      var raw = root.localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }
  function write(key, value) {
    try { root.localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }

  FY2.Save = {
    SAVE_KEY: SAVE_KEY,
    ARCHIVE_KEY: ARCHIVE_KEY,
    SETTINGS_KEY: SETTINGS_KEY,

    saveGame: function (obj) {
      obj.version = 1;
      return write(SAVE_KEY, obj);
    },
    loadGame: function () {
      var v = read(SAVE_KEY);
      if (!v || v.version !== 1 || !v.run || !v.checkpoint) return null;
      return v;
    },
    clearGame: function () {
      try { root.localStorage.removeItem(SAVE_KEY); } catch (e) {}
    },

    loadArchive: function () {
      var v = read(ARCHIVE_KEY);
      if (!v || v.version !== 1 || !Array.isArray(v.entries)) return { version: 1, entries: [] };
      return v;
    },
    addArchive: function (entry) {
      var arc = this.loadArchive();
      arc.entries.unshift(entry);
      if (arc.entries.length > 50) arc.entries.length = 50;
      write(ARCHIVE_KEY, arc);
      return arc;
    },

    loadSettings: function () {
      var v = read(SETTINGS_KEY);
      if (!v || v.version !== 1) return { version: 1, muted: false };
      return { version: 1, muted: !!v.muted };
    },
    saveSettings: function (s) {
      s.version = 1;
      return write(SETTINGS_KEY, s);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
