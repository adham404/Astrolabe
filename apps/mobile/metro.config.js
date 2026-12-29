const path = require("path");

const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// The Expo router web build is only a development aid; three's package exports work everywhere.
config.watchFolders = [path.resolve(__dirname, "../..")];

module.exports = config;
