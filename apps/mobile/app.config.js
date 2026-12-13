// Free Apple accounts need a bundle id nobody else has used, so the iPhone install script passes a personal one.
module.exports = ({ config }) => ({
  ...config,
  ios: { ...config.ios, bundleIdentifier: process.env.WAYPOINT_IOS_BUNDLE_ID || config.ios.bundleIdentifier },
});
