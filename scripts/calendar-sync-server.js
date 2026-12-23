/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { startLocalBridge } = require('../src/core/local-bridge');
const { loadConfig } = require('../src/core/config-loader');

startLocalBridge(loadConfig());
