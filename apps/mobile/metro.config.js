const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// The web app in this monorepo may hoist a different React to the root.
// Pin React to the copy installed for the phone app so there is only one at runtime.
const pinned = ['react'];
const local = path.resolve(__dirname, 'node_modules');
const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const root = moduleName.split('/')[0];
  if (pinned.includes(root)) {
    try {
      const file = require.resolve(moduleName, { paths: [local] });
      if (file.startsWith(local)) return { type: 'sourceFile', filePath: file };
    } catch {}
  }
  return (upstream ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
