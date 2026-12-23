'use strict';

const { startLocalBridge } = require('../src/core/local-bridge');
const { loadConfig } = require('../src/core/config-loader');

startLocalBridge(loadConfig());
