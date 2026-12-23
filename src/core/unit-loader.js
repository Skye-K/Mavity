/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Discover and bundle units from `src/units/`.
 *
 * Each unit is a subdirectory containing at least `index.js`.
 * Optional sibling `.js` files (e.g. `selectors.js`) are automatically bundled
 * into a lightweight in-browser CommonJS module map so `index.js` can do
 * `require('./selectors.js')` without any build tool.
 * Optional `styles.css` is automatically loaded as CSS text.
 */
class UnitLoader {
  constructor(unitsDir, config = {}) {
    this.unitsDir = unitsDir;
    this.config = config;
  }

  /**
   * List all unit directory names present in `src/units/`.
   */
  discoverUnitNames() {
    if (!fs.existsSync(this.unitsDir)) return [];
    const entries = fs.readdirSync(this.unitsDir, { withFileTypes: true });
    return entries
      .filter((ent) => {
        if (!ent.isDirectory() || ent.name.startsWith('_')) return false;
        const entryFile = path.join(this.unitsDir, ent.name, 'index.js');
        return fs.existsSync(entryFile);
      })
      .map((ent) => ent.name)
      .sort();
  }

  /**
   * Determine which units should be enabled based on config.
   */
  resolveEnabledUnitNames() {
    const discovered = this.discoverUnitNames();
    const enabledList = this.config.enabledUnits;
    const unitConfigs = this.config.units || {};

    if (!Array.isArray(enabledList) || enabledList.includes('*')) {
      return discovered.filter((name) => {
        const cfg = unitConfigs[name];
        return !(cfg && cfg.enabled === false);
      });
    }

    return discovered.filter((name) => {
      if (!enabledList.includes(name)) return false;
      const cfg = unitConfigs[name];
      return !(cfg && cfg.enabled === false);
    });
  }

  /**
   * Load a single unit's source files into a serializable bundle object.
   */
  loadUnit(unitName) {
    const unitDir = path.join(this.unitsDir, unitName);
    const indexPath = path.join(unitDir, 'index.js');
    if (!fs.existsSync(indexPath)) {
      throw new Error(`Unit "${unitName}" is missing index.js at ${indexPath}`);
    }

    const modules = {};
    const files = fs.readdirSync(unitDir, { withFileTypes: true });
    for (const file of files) {
      if (file.isFile() && file.name.endsWith('.js')) {
        const key = `./${file.name}`;
        modules[key] = fs.readFileSync(path.join(unitDir, file.name), 'utf8');
      }
    }

    const cssPath = path.join(unitDir, 'styles.css');
    const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';

    const unitConfig = (this.config.units && this.config.units[unitName]) || {};

    return {
      name: unitName,
      modules,
      css,
      config: unitConfig
    };
  }

  /**
   * Load all enabled units.
   */
  loadEnabledUnits() {
    const names = this.resolveEnabledUnitNames();
    return names.map((name) => this.loadUnit(name));
  }

  /**
   * Load all discovered units (both enabled and disabled) with their enabled flag.
   */
  loadAllUnits() {
    const discovered = this.discoverUnitNames();
    const enabledSet = new Set(this.resolveEnabledUnitNames());
    return discovered.map((name) => ({
      ...this.loadUnit(name),
      enabled: enabledSet.has(name)
    }));
  }
}

module.exports = { UnitLoader };
